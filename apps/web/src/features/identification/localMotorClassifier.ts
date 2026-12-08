const modelId = 'onnx-community/TinyCLIP-ViT-39M-16-Text-19M-YFCC15M-ONNX'

const labels = [
  { prompt: 'a brushed DC electric motor', kind: 'motor_cc', name: 'Motor CC com escovas' },
  { prompt: 'an AC induction electric motor', kind: 'motor_inducao', name: 'Motor de indução' },
  { prompt: 'a stepper electric motor', kind: 'motor_passo', name: 'Motor de passo' },
  { prompt: 'an object that is not an electric motor', kind: 'other', name: 'Não é um motor elétrico' },
] as const

type ZeroShotResult = { label: string; score: number }
type ZeroShotClassifier = (
  image: HTMLCanvasElement,
  candidateLabels: string[],
) => Promise<ZeroShotResult[]>

export type LocalMotorPrediction = {
  motorClass: 'motor_cc' | 'motor_inducao' | 'motor_passo' | null
  label: string
  score: number
}

let classifierPromise: Promise<ZeroShotClassifier> | null = null

function getClassifier(): Promise<ZeroShotClassifier> {
  if (!classifierPromise) {
    classifierPromise = import('@huggingface/transformers')
      .then(({ pipeline }) => pipeline('zero-shot-image-classification', modelId, { dtype: 'q8' }))
      .then((classifier) => classifier as unknown as ZeroShotClassifier)
      .catch((error: unknown) => {
        classifierPromise = null
        throw error
      })
  }
  return classifierPromise
}

export async function identifyMotorInFrame(canvas: HTMLCanvasElement): Promise<LocalMotorPrediction> {
  const classifier = await getClassifier()
  const results = await classifier(canvas, labels.map((item) => item.prompt))
  const best = results[0]
  const match = labels.find((item) => item.prompt === best?.label)

  if (!best || !match || match.kind === 'other' || best.score < 0.32) {
    return {
      motorClass: null,
      label: 'Motor não reconhecido com segurança',
      score: best?.score ?? 0,
    }
  }

  return {
    motorClass: match.kind,
    label: match.name,
    score: best.score,
  }
}

export const localClassifierModelName = 'TinyCLIP zero-shot (no navegador)'
