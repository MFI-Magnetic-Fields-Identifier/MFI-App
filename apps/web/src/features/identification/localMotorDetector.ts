export type MotorBounds = { x: number; y: number; width: number; height: number }
export type LocalMotorDetection = {
  motorClass: 'motor_cc' | 'motor_inducao' | 'motor_passo' | 'motor_desconhecido'
  label: string
  score: number
  bounds: MotorBounds
  mask?: { data: Uint8Array; width: number; height: number }
  frameId: number
}

type PendingRequest = {
  resolve: (detection: LocalMotorDetection | null) => void
  reject: (error: Error) => void
}
type MaskUpdate = (frameId: number, mask?: LocalMotorDetection['mask'], error?: string, motorClass?: LocalMotorDetection['motorClass']) => void

let detectorWorker: Worker | null = null
let nextRequestId = 0
const pending = new Map<number, PendingRequest>()
const maskUpdates = new Map<number, MaskUpdate>()

function getWorker(): Worker {
  if (detectorWorker) return detectorWorker
  detectorWorker = new Worker(new URL('./motorDetector.worker.ts', import.meta.url), { type: 'module' })
  detectorWorker.addEventListener('message', (event: MessageEvent) => {
    const { id, result, error, mask, maskError, maskSkipped, motorClass } = event.data as {
      id: number
      result?: LocalMotorDetection | null
      error?: string
      mask?: LocalMotorDetection['mask']
      maskError?: string
      maskSkipped?: boolean
      motorClass?: LocalMotorDetection['motorClass']
    }
    if (mask || maskError || maskSkipped) {
      if (maskSkipped) {
        maskUpdates.delete(id)
        return
      }
      maskUpdates.get(id)?.(id, mask, maskError, motorClass)
      maskUpdates.delete(id)
      return
    }
    const request = pending.get(id)
    if (!request) return
    pending.delete(id)
    if (error) {
      maskUpdates.delete(id)
      request.reject(new Error(error))
    } else {
      if (!result) maskUpdates.delete(id)
      request.resolve(result ? { ...result, frameId: id } : null)
    }
  })
  detectorWorker.addEventListener('error', () => {
    for (const request of pending.values()) request.reject(new Error('O worker da IA foi interrompido.'))
    pending.clear()
    maskUpdates.clear()
    detectorWorker?.terminate()
    detectorWorker = null
  })
  return detectorWorker
}

export async function detectMotorInFrame(canvas: HTMLCanvasElement, onMaskUpdate?: MaskUpdate): Promise<LocalMotorDetection | null> {
  const frame = await createImageBitmap(canvas)
  const id = ++nextRequestId
  const worker = getWorker()
  const result = new Promise<LocalMotorDetection | null>((resolve, reject) => {
    pending.set(id, { resolve, reject })
  })
  if (onMaskUpdate) maskUpdates.set(id, onMaskUpdate)
  worker.postMessage({ id, frame }, [frame])
  return result
}

export const localDetectorModelName = 'OWL-ViT + GrabCut/OpenCV (no navegador)'
