import { pipeline } from '@huggingface/transformers'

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
  image: HTMLCanvasElement,
  candidateLabels: string[],
  options: { top_k: number; threshold: number },
) => Promise<DetectionOutput[]>

export type MotorBounds = { x: number; y: number; width: number; height: number }
export type LocalMotorDetection = {
  motorClass: 'motor_cc' | 'motor_inducao' | 'motor_passo'
  label: string
  score: number
  bounds: MotorBounds
}

let detectorPromise: Promise<ObjectDetector> | null = null

function getDetector(): Promise<ObjectDetector> {
  if (!detectorPromise) {
    detectorPromise = import('@huggingface/transformers')
      .then(({ pipeline }) => pipeline('zero-shot-object-detection', modelId, { dtype: 'q8' }))
      .then((detector) => detector as unknown as ObjectDetector)
      .catch((error: unknown) => {
        detectorPromise = null
        throw error
      })
  }
  return detectorPromise
}

export async function detectMotorInFrame(canvas: HTMLCanvasElement): Promise<LocalMotorDetection | null> {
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

export const localDetectorModelName = 'OWL-ViT zero-shot (no navegador)'
