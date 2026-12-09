import { pipeline } from '@huggingface/transformers'
import type { LocalMotorDetection, MotorBounds } from './localMotorDetector'

const modelId = 'Xenova/owlvit-base-patch32'
const labels = [
  { prompt: 'a WEG W22 three-phase industrial electric motor with cooling fins and an external fan', kind: 'motor_inducao', name: 'Motor de indução trifásico' },
  { prompt: 'an industrial three-phase AC induction motor with a ribbed metal housing, cooling fan and shaft', kind: 'motor_inducao', name: 'Motor de indução trifásico' },
  { prompt: 'a small brushed DC motor with visible brushes or a copper commutator', kind: 'motor_cc', name: 'Motor CC com escovas' },
  { prompt: 'a stepper motor with a compact square housing, four mounting screws and a shaft', kind: 'motor_passo', name: 'Motor de passo' },
] as const

type DetectionOutput = {
  label: string
  score: number
  box: { xmin: number; ymin: number; xmax: number; ymax: number }
}
type ObjectDetector = (
  image: OffscreenCanvas,
  candidateLabels: string[],
  options: { top_k: number; threshold: number },
) => Promise<DetectionOutput[]>
type WorkerMessage = { id: number; frame: ImageBitmap }

const workerScope = self as unknown as {
  addEventListener: (type: string, listener: (event: Event) => void) => void
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

let detectorPromise: Promise<ObjectDetector> | null = null
let openCvPromise: Promise<OpenCvApi> | null = null

type CvMat = { data: Uint8Array; delete: () => void }
type OpenCvApi = {
  Mat: new (...args: unknown[]) => CvMat
  matFromImageData: (imageData: ImageData) => CvMat
  cvtColor: (source: CvMat, destination: CvMat, code: number) => void
  grabCut: (image: CvMat, mask: CvMat, rect: unknown, bg: CvMat, fg: CvMat, iterations: number, mode: number) => void
  Rect: new (x: number, y: number, width: number, height: number) => unknown
  CV_8UC1: number
  COLOR_RGBA2RGB: number
  GC_INIT_WITH_RECT: number
  GC_FGD: number
  GC_PR_FGD: number
}

async function createDetector(): Promise<ObjectDetector> {
  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      return await pipeline('zero-shot-object-detection', modelId, { device: 'webgpu', dtype: 'q8' }) as unknown as ObjectDetector
    } catch {
      // Some WebGPU implementations cannot run this quantized detector; use WASM instead.
    }
  }
  return await pipeline('zero-shot-object-detection', modelId, { dtype: 'q8' }) as unknown as ObjectDetector
}

async function getOpenCv(): Promise<OpenCvApi> {
  openCvPromise ??= import('@techstark/opencv-js').then(async (module) => {
    const runtime = module.default as unknown as OpenCvApi & { onRuntimeInitialized?: () => void; calledRun?: boolean }
    if (runtime.Mat) return runtime
    if (runtime instanceof Promise) return await runtime as unknown as OpenCvApi
    await new Promise<void>((resolve) => {
      runtime.onRuntimeInitialized = resolve
      if (runtime.calledRun) resolve()
    })
    return runtime
  }).catch((error: unknown) => {
    openCvPromise = null
    throw error
  })
  return openCvPromise
}

async function segmentMotor(canvas: OffscreenCanvas, box: DetectionOutput['box']): Promise<{ data: Uint8Array; width: number; height: number }> {
  const cv = await getOpenCv()
  const boxWidth = box.xmax - box.xmin
  const boxHeight = box.ymax - box.ymin
  const paddingX = boxWidth * 0.16
  const paddingY = boxHeight * 0.16
  const cropX = Math.max(0, Math.floor(box.xmin - paddingX))
  const cropY = Math.max(0, Math.floor(box.ymin - paddingY))
  const cropRight = Math.min(canvas.width, Math.ceil(box.xmax + paddingX))
  const cropBottom = Math.min(canvas.height, Math.ceil(box.ymax + paddingY))
  const cropWidth = Math.max(1, cropRight - cropX)
  const cropHeight = Math.max(1, cropBottom - cropY)
  // Classical GrabCut uses only the cropped pixels and no second neural model,
  // keeping the segmentation stage small enough for mobile browsers.
  const inputScale = Math.min(1, 320 / Math.max(cropWidth, cropHeight))
  const inputWidth = Math.max(1, Math.round(cropWidth * inputScale))
  const inputHeight = Math.max(1, Math.round(cropHeight * inputScale))
  const cropCanvas = new OffscreenCanvas(inputWidth, inputHeight)
  const cropContext = cropCanvas.getContext('2d', { willReadFrequently: true })
  if (!cropContext) throw new Error('Não foi possível preparar o recorte do motor.')
  cropContext.drawImage(canvas, cropX, cropY, cropWidth, cropHeight, 0, 0, inputWidth, inputHeight)

  const pixels = cropContext.getImageData(0, 0, inputWidth, inputHeight)
  const rgba = cv.matFromImageData(pixels)
  const rgb = new cv.Mat()
  const labels = new cv.Mat(inputHeight, inputWidth, cv.CV_8UC1)
  const backgroundModel = new cv.Mat()
  const foregroundModel = new cv.Mat()
  let resultData: Uint8Array
  try {
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB)
    const rectangle = new cv.Rect(
      Math.max(1, Math.round((box.xmin - cropX) * inputScale)),
      Math.max(1, Math.round((box.ymin - cropY) * inputScale)),
      Math.max(1, Math.min(inputWidth - 2, Math.round(boxWidth * inputScale))),
      Math.max(1, Math.min(inputHeight - 2, Math.round(boxHeight * inputScale))),
    )
    cv.grabCut(rgb, labels, rectangle, backgroundModel, foregroundModel, 2, cv.GC_INIT_WITH_RECT)
    resultData = new Uint8Array(labels.data.length)
    for (let i = 0; i < labels.data.length; i += 1) {
      resultData[i] = labels.data[i] === cv.GC_FGD || labels.data[i] === cv.GC_PR_FGD ? 255 : 0
    }
  } finally {
    rgba.delete()
    rgb.delete()
    labels.delete()
    backgroundModel.delete()
    foregroundModel.delete()
  }
  const targetWidth = Math.min(320, canvas.width)
  const scale = targetWidth / canvas.width
  const targetHeight = Math.max(1, Math.round(canvas.height * scale))
  const targetCropX = Math.round(cropX * scale)
  const targetCropY = Math.round(cropY * scale)
  const targetCropWidth = Math.max(1, Math.round(cropWidth * scale))
  const targetCropHeight = Math.max(1, Math.round(cropHeight * scale))
  const data = new Uint8Array(targetWidth * targetHeight)
  for (let y = 0; y < targetCropHeight; y += 1) {
    const targetY = targetCropY + y
    if (targetY >= targetHeight) continue
    const sourceY = Math.min(inputHeight - 1, Math.floor(y * inputHeight / targetCropHeight))
    for (let x = 0; x < targetCropWidth; x += 1) {
      const targetX = targetCropX + x
      if (targetX >= targetWidth) continue
      const sourceX = Math.min(inputWidth - 1, Math.floor(x * inputWidth / targetCropWidth))
      data[targetY * targetWidth + targetX] = resultData[sourceY * inputWidth + sourceX]
    }
  }
  return { data, width: targetWidth, height: targetHeight }
}

function getDetector(): Promise<ObjectDetector> {
  detectorPromise ??= createDetector().catch((error: unknown) => {
    detectorPromise = null
    throw error
  })
  return detectorPromise
}

async function detect(frame: ImageBitmap): Promise<{ result: LocalMotorDetection | null; canvas?: OffscreenCanvas; box?: DetectionOutput['box'] }> {
  const canvas = new OffscreenCanvas(frame.width, frame.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Não foi possível preparar o quadro para detecção.')
  context.drawImage(frame, 0, 0)

  const detector = await getDetector()
  const detections = await detector(canvas, labels.map((item) => item.prompt), { top_k: labels.length, threshold: 0.08 })
  const best = detections
    .filter((item) => item.score >= 0.12 && item.box.xmax > item.box.xmin && item.box.ymax > item.box.ymin)
    .sort((a, b) => b.score - a.score)[0]
  const match = labels.find((item) => item.prompt === best?.label)
  if (!best || !match) return { result: null }

  const x1 = Math.max(0, Math.min(1, best.box.xmin / canvas.width))
  const y1 = Math.max(0, Math.min(1, best.box.ymin / canvas.height))
  const x2 = Math.max(x1, Math.min(1, best.box.xmax / canvas.width))
  const y2 = Math.max(y1, Math.min(1, best.box.ymax / canvas.height))
  if (x2 - x1 < 0.04 || y2 - y1 < 0.04) return { result: null }

  return {
    canvas,
    box: best.box,
    result: {
      motorClass: match.kind,
      label: `${match.name} (provável)`,
      score: best.score,
      bounds: { x: x1, y: y1, width: x2 - x1, height: y2 - y1 },
      frameId: 0,
    },
  }
}

let queuedFrame: WorkerMessage | null = null
let processingFrames = false
let lastMask: { bounds: MotorBounds; motorClass: LocalMotorDetection['motorClass'] } | null = null
let lastMaskAttempt: { bounds: MotorBounds; motorClass: LocalMotorDetection['motorClass']; time: number } | null = null

function hasMoved(current: MotorBounds, previous: MotorBounds): boolean {
  return Math.max(
    Math.abs(current.x - previous.x),
    Math.abs(current.y - previous.y),
    Math.abs(current.width - previous.width),
    Math.abs(current.height - previous.height),
  ) > 0.04
}

async function processFrame({ id, frame }: WorkerMessage): Promise<void> {
  try {
    const { result, canvas, box } = await detect(frame)
    workerScope.postMessage({ id, result })
    if (result && canvas && box) {
      const now = performance.now()
      const changedFromMask = !lastMask
        || result.motorClass !== lastMask.motorClass
        || hasMoved(result.bounds, lastMask.bounds)
      const changedFromAttempt = !lastMaskAttempt
        || result.motorClass !== lastMaskAttempt.motorClass
        || hasMoved(result.bounds, lastMaskAttempt.bounds)
      const retryTimedOut = lastMaskAttempt !== null && now - lastMaskAttempt.time >= 5000
      const needsMask = lastMask
        ? changedFromMask && (changedFromAttempt || retryTimedOut)
        : !lastMaskAttempt || changedFromAttempt || retryTimedOut
      if (!needsMask) {
        workerScope.postMessage({ id, maskSkipped: true })
        return
      }
      lastMaskAttempt = { bounds: result.bounds, motorClass: result.motorClass, time: now }
      try {
        const mask = await segmentMotor(canvas, box)
        lastMask = { bounds: result.bounds, motorClass: result.motorClass }
        workerScope.postMessage({ id, mask, motorClass: result.motorClass }, [mask.data.buffer])
      } catch (error) {
        workerScope.postMessage({
          id,
          maskError: error instanceof Error ? error.message : 'Não foi possível segmentar o contorno do motor.',
        })
      }
    }
  } catch (error) {
    workerScope.postMessage({
      id,
      error: error instanceof Error ? error.message : 'Falha no detector local.',
    })
  } finally {
    frame.close()
  }
}

async function drainFrameQueue(): Promise<void> {
  if (processingFrames) return
  processingFrames = true
  try {
    while (queuedFrame) {
      const next = queuedFrame
      queuedFrame = null
      await processFrame(next)
    }
  } finally {
    processingFrames = false
    if (queuedFrame) void drainFrameQueue()
  }
}

workerScope.addEventListener('message', (event) => {
  const next = (event as MessageEvent<WorkerMessage>).data
  if (queuedFrame) {
    workerScope.postMessage({ id: queuedFrame.id, result: null })
    queuedFrame.frame.close()
  }
  queuedFrame = next
  void drainFrameQueue()
})
