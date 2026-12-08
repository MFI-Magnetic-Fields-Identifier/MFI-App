export type MotorBounds = { x: number; y: number; width: number; height: number }
export type LocalMotorDetection = {
  motorClass: 'motor_cc' | 'motor_inducao' | 'motor_passo' | 'motor_desconhecido'
  label: string
  score: number
  bounds: MotorBounds
  mask: { data: Uint8Array; width: number; height: number }
}

type PendingRequest = {
  resolve: (detection: LocalMotorDetection | null) => void
  reject: (error: Error) => void
}

let detectorWorker: Worker | null = null
let nextRequestId = 0
const pending = new Map<number, PendingRequest>()

function getWorker(): Worker {
  if (detectorWorker) return detectorWorker
  detectorWorker = new Worker(new URL('./motorDetector.worker.ts', import.meta.url), { type: 'module' })
  detectorWorker.addEventListener('message', (event: MessageEvent) => {
    const { id, result, error } = event.data as {
      id: number
      result?: LocalMotorDetection | null
      error?: string
    }
    const request = pending.get(id)
    if (!request) return
    pending.delete(id)
    if (error) request.reject(new Error(error))
    else request.resolve(result ?? null)
  })
  detectorWorker.addEventListener('error', () => {
    for (const request of pending.values()) request.reject(new Error('O worker da IA foi interrompido.'))
    pending.clear()
    detectorWorker?.terminate()
    detectorWorker = null
  })
  return detectorWorker
}

export async function detectMotorInFrame(canvas: HTMLCanvasElement): Promise<LocalMotorDetection | null> {
  const frame = await createImageBitmap(canvas)
  const id = ++nextRequestId
  const worker = getWorker()
  const result = new Promise<LocalMotorDetection | null>((resolve, reject) => {
    pending.set(id, { resolve, reject })
  })
  worker.postMessage({ id, frame }, [frame])
  return result
}

export const localDetectorModelName = 'OWL-ViT + SlimSAM (no navegador)'
