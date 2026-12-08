import { pipeline } from '@huggingface/transformers'
import type { LocalMotorDetection } from './localMotorDetector'

const modelId = 'Xenova/owlvit-base-patch32'
const labels = [
  { prompt: 'a brushed DC electric motor', kind: 'motor_cc', name: 'Motor CC com escovas' },
  { prompt: 'an AC induction motor', kind: 'motor_inducao', name: 'Motor de indução' },
  { prompt: 'a stepper motor', kind: 'motor_passo', name: 'Motor de passo' },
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
  postMessage: (message: unknown) => void
}

let detectorPromise: Promise<ObjectDetector> | null = null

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

function getDetector(): Promise<ObjectDetector> {
  detectorPromise ??= createDetector().catch((error: unknown) => {
    detectorPromise = null
    throw error
  })
  return detectorPromise
}

async function detect(frame: ImageBitmap): Promise<LocalMotorDetection | null> {
  const canvas = new OffscreenCanvas(frame.width, frame.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Não foi possível preparar o quadro para detecção.')
  context.drawImage(frame, 0, 0)

  const detector = await getDetector()
  const detections = await detector(canvas, labels.map((item) => item.prompt), { top_k: 8, threshold: 0.08 })
  const best = detections
    .filter((item) => item.score >= 0.12 && item.box.xmax > item.box.xmin && item.box.ymax > item.box.ymin)
    .sort((a, b) => b.score - a.score)[0]
  const match = labels.find((item) => item.prompt === best?.label)
  if (!best || !match) return null

  const x1 = Math.max(0, Math.min(1, best.box.xmin / canvas.width))
  const y1 = Math.max(0, Math.min(1, best.box.ymin / canvas.height))
  const x2 = Math.max(x1, Math.min(1, best.box.xmax / canvas.width))
  const y2 = Math.max(y1, Math.min(1, best.box.ymax / canvas.height))
  if (x2 - x1 < 0.04 || y2 - y1 < 0.04) return null

  return {
    motorClass: match.kind,
    label: match.name,
    score: best.score,
    bounds: { x: x1, y: y1, width: x2 - x1, height: y2 - y1 },
  }
}

workerScope.addEventListener('message', (event) => {
  const { id, frame } = (event as MessageEvent<WorkerMessage>).data
  void detect(frame)
    .then((result) => workerScope.postMessage({ id, result }))
    .catch((error: unknown) => workerScope.postMessage({
      id,
      error: error instanceof Error ? error.message : 'Falha no detector local.',
    }))
    .finally(() => frame.close())
})
