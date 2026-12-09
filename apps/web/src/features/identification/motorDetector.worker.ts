import { AutoProcessor, RawImage, SamModel, pipeline } from '@huggingface/transformers'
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
type MaskTensor = { dims: number[]; data: ArrayLike<number> }
type SamInputs = { original_sizes: [number, number][]; reshaped_input_sizes: [number, number][]; [key: string]: unknown }
type SamProcessor = ((image: RawImage, options: { input_points: number[][][]; input_labels: number[][] }) => Promise<SamInputs>) & {
  post_process_masks: (masks: MaskTensor, originalSizes: [number, number][], reshapedSizes: [number, number][], options: { binarize: boolean }) => Promise<MaskTensor[]>
}
type SamRunner = (inputs: SamInputs) => Promise<{ pred_masks: MaskTensor; iou_scores: MaskTensor }>
type Segmenter = { processor: SamProcessor; model: SamRunner }
type WorkerMessage = { id: number; frame: ImageBitmap }

const workerScope = self as unknown as {
  addEventListener: (type: string, listener: (event: Event) => void) => void
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

let detectorPromise: Promise<ObjectDetector> | null = null
let segmenterPromise: Promise<Segmenter> | null = null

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

async function createSegmenter(): Promise<Segmenter> {
  const modelId = 'Xenova/slimsam-77-uniform'
  const processor = await AutoProcessor.from_pretrained(modelId) as unknown as SamProcessor
  // SlimSAM's browser WebGPU path can load and then fail during mask decoding.
  // Use its quantized WASM path so the contour result is reliable.
  const model = await SamModel.from_pretrained(modelId, { dtype: 'q8' }) as unknown as SamRunner
  return { processor, model }
}

function getSegmenter(): Promise<Segmenter> {
  segmenterPromise ??= createSegmenter().catch((error: unknown) => {
    segmenterPromise = null
    throw error
  })
  return segmenterPromise
}

async function segmentMotor(canvas: OffscreenCanvas, box: DetectionOutput['box']): Promise<{ data: Uint8Array; width: number; height: number }> {
  const { processor, model } = await getSegmenter()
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
  // SAM's memory use grows with the source crop. Camera frames can still be
  // large enough to exhaust mobile memory, so downsample before materializing
  // the model input while retaining the full-frame output coordinates below.
  const inputScale = Math.min(1, 448 / Math.max(cropWidth, cropHeight))
  const inputWidth = Math.max(1, Math.round(cropWidth * inputScale))
  const inputHeight = Math.max(1, Math.round(cropHeight * inputScale))
  const cropCanvas = new OffscreenCanvas(inputWidth, inputHeight)
  const cropContext = cropCanvas.getContext('2d')
  if (!cropContext) throw new Error('Não foi possível preparar o recorte do motor.')
  cropContext.drawImage(canvas, cropX, cropY, cropWidth, cropHeight, 0, 0, inputWidth, inputHeight)

  const image = RawImage.fromCanvas(cropCanvas)
  const centerX = ((box.xmin + box.xmax) / 2 - cropX) * inputScale
  const centerY = ((box.ymin + box.ymax) / 2 - cropY) * inputScale
  const bodyY = ((box.ymin + boxHeight * 0.56) - cropY) * inputScale
  const points = [
    [centerX, centerY],
    [(box.xmin + boxWidth * 0.28 - cropX) * inputScale, bodyY],
    [(box.xmin + boxWidth * 0.72 - cropX) * inputScale, bodyY],
    [Math.max(1, inputWidth * 0.04), Math.max(1, inputHeight * 0.04)],
    [inputWidth - Math.max(1, inputWidth * 0.04), Math.max(1, inputHeight * 0.04)],
    [inputWidth - Math.max(1, inputWidth * 0.04), inputHeight - Math.max(1, inputHeight * 0.04)],
    [Math.max(1, inputWidth * 0.04), inputHeight - Math.max(1, inputHeight * 0.04)],
  ]
  const inputs = await processor(image, { input_points: [points], input_labels: [[1, 1, 1, 0, 0, 0, 0]] })
  const output = await model(inputs)
  const masks = await processor.post_process_masks(output.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes, { binarize: true })
  const mask = masks[0]
  const [batch, candidates, sourceHeight, sourceWidth] = mask.dims
  const scoreData = output.iou_scores.data
  const scoreOffset = scoreData.length >= candidates ? scoreData.length - candidates : 0
  let selected = 0
  for (let i = 1; i < candidates; i += 1) {
    if (scoreData[scoreOffset + i] > scoreData[scoreOffset + selected]) selected = i
  }
  const targetWidth = Math.min(320, canvas.width)
  const scale = targetWidth / canvas.width
  const targetHeight = Math.max(1, Math.round(canvas.height * scale))
  const targetCropX = Math.round(cropX * scale)
  const targetCropY = Math.round(cropY * scale)
  const targetCropWidth = Math.max(1, Math.round(cropWidth * scale))
  const targetCropHeight = Math.max(1, Math.round(cropHeight * scale))
  const data = new Uint8Array(targetWidth * targetHeight)
  const channelSize = sourceWidth * sourceHeight
  const channelOffset = (batch - 1) * candidates * channelSize + selected * channelSize
  for (let y = 0; y < targetCropHeight; y += 1) {
    const targetY = targetCropY + y
    if (targetY >= targetHeight) continue
    const sourceY = Math.min(sourceHeight - 1, Math.floor(y * sourceHeight / targetCropHeight))
    for (let x = 0; x < targetCropWidth; x += 1) {
      const targetX = targetCropX + x
      if (targetX >= targetWidth) continue
      const sourceX = Math.min(sourceWidth - 1, Math.floor(x * sourceWidth / targetCropWidth))
      data[targetY * targetWidth + targetX] = mask.data[channelOffset + sourceY * sourceWidth + sourceX] > 0 ? 255 : 0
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
