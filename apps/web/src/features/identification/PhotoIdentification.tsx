import { useEffect, useRef, useState } from 'react'
import { FieldSimulation } from './FieldSimulation'
import { detectMotorInFrame, localDetectorModelName, type LocalMotorDetection } from './localMotorDetector'

type LiveStatus = 'idle' | 'loading-model' | 'analyzing' | 'identified' | 'unknown' | 'error'
const scoreFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

function makeVideoCanvas(video: HTMLVideoElement): HTMLCanvasElement {
  const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Não foi possível ler o quadro da câmera.')
  context.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function PhotoIdentification() {
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('idle')
  const [liveError, setLiveError] = useState<string | null>(null)
  const [segmentationError, setSegmentationError] = useState<string | null>(null)
  const [detection, setDetection] = useState<LocalMotorDetection | null>(null)
  const [videoRatio, setVideoRatio] = useState(4 / 3)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  useEffect(() => {
    if (!cameraOpen) return
    let cancelled = false
    let timer = 0
    let modelLoaded = false
    let previousDetection: LocalMotorDetection | null = null
    let missedFrames = 0

    async function analyzeNextFrame() {
      const video = videoRef.current
      if (cancelled) return
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        timer = window.setTimeout(analyzeNextFrame, 300)
        return
      }

      setLiveStatus(modelLoaded ? 'analyzing' : 'loading-model')
      setLiveError(null)
      try {
        const result = await detectMotorInFrame(makeVideoCanvas(video), (_frameId, mask, error, motorClass) => {
          if (cancelled) return
          if (error) setSegmentationError(error)
          if (mask && motorClass) {
            // Segmentation finishes after detector inference. Its frame id is
            // therefore usually older than the current detection frame; keep
            // the mask for the same tracked class instead of silently dropping it.
            if (previousDetection?.motorClass === motorClass) previousDetection = { ...previousDetection, mask }
            setDetection((current) => current?.motorClass === motorClass ? { ...current, mask } : current)
            setSegmentationError(null)
          }
        })
        if (cancelled) return
        modelLoaded = true
        if (result) {
          missedFrames = 0
          const stabilized = previousDetection?.motorClass === result.motorClass
            ? {
                ...result,
                mask: previousDetection.mask ?? result.mask,
                bounds: {
                  x: previousDetection.bounds.x * 0.2 + result.bounds.x * 0.8,
                  y: previousDetection.bounds.y * 0.2 + result.bounds.y * 0.8,
                  width: previousDetection.bounds.width * 0.2 + result.bounds.width * 0.8,
                  height: previousDetection.bounds.height * 0.2 + result.bounds.height * 0.8,
                },
              }
            : result
          previousDetection = stabilized
          setDetection(stabilized)
          setLiveStatus('identified')
        } else {
          missedFrames += 1
          if (missedFrames > 1) {
            previousDetection = null
            setDetection(null)
          }
          setLiveStatus('unknown')
        }
      } catch (error) {
        if (!cancelled) {
          setLiveStatus('error')
          setLiveError(error instanceof Error ? error.message : 'Não foi possível carregar ou executar a IA local.')
        }
      } finally {
        // Leave the device breathing room between full detector inferences.
        if (!cancelled) timer = window.setTimeout(analyzeNextFrame, 300)
      }
    }

    void analyzeNextFrame()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [cameraOpen])

  async function startCamera() {
    setCameraError(null)
    setLiveError(null)
    setSegmentationError(null)
    setDetection(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('A câmera requer HTTPS (ou localhost) e suporte do navegador.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.onloadedmetadata = () => {
          if (videoRef.current?.videoHeight) {
            setVideoRatio(videoRef.current.videoWidth / videoRef.current.videoHeight)
          }
        }
        await videoRef.current.play()
      }
      setLiveStatus('loading-model')
      setCameraOpen(true)
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setCameraError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Permita o acesso à câmera nas configurações do navegador.'
        : 'Não foi possível iniciar a câmera neste dispositivo.')
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraOpen(false)
    setLiveStatus('idle')
    setDetection(null)
    setLiveError(null)
    setSegmentationError(null)
  }

  const statusText: Record<LiveStatus, string> = {
    idle: 'Câmera desligada',
    'loading-model': 'Carregando modelo de IA no navegador…',
    analyzing: 'Procurando o motor no vídeo…',
    identified: 'Motor localizado e acompanhado',
    unknown: 'Aponte a câmera para um motor',
    error: 'Erro ao executar a IA local',
  }

  return (
    <section className="identification" aria-labelledby="identification-heading">
      <h2 id="identification-heading">Identificação e campo ao vivo</h2>
      <p className="camera-intro">A IA acompanha o contorno do motor no vídeo ao vivo. A inferência roda em segundo plano no navegador; as imagens não são enviadas à API.</p>

      <div className={`camera-stage${cameraOpen ? ' camera-active' : ''}`} style={{ aspectRatio: String(videoRatio) }}>
        <video ref={videoRef} autoPlay playsInline muted aria-label="Vídeo ao vivo da câmera" />
        {!cameraOpen && <p className="camera-placeholder">A câmera ao vivo aparecerá aqui</p>}
        {cameraOpen && detection && (
          <FieldSimulation
            motorClass={detection.motorClass}
            mask={detection.mask}
            uncertain={detection.score < 0.45}
          />
        )}
      </div>

      <div className="camera-controls">
        {!cameraOpen
          ? <button type="button" onClick={startCamera}>Iniciar câmera e análise ao vivo</button>
          : <button type="button" className="secondary-button" onClick={stopCamera}>Parar câmera</button>}
        {cameraOpen && <span className="live-indicator"><span />{detection ? detection.mask ? 'Motor localizado e contorno acompanhado' : segmentationError ? 'Contorno indisponível' : 'Motor localizado; segmentando o contorno…' : statusText[liveStatus]}</span>}
      </div>

      {cameraError && <p className="upload-feedback upload-error" role="alert">{cameraError}</p>}
      {liveError && <p className="upload-feedback upload-error" role="alert">{liveError}</p>}
      {segmentationError && <p className="upload-feedback upload-error" role="alert">Falha ao seguir a silhueta: {segmentationError}</p>}
      {cameraOpen && liveStatus === 'loading-model' && (
        <p className="upload-feedback">O modelo é baixado uma vez e fica em cache no navegador. A primeira inicialização pode demorar.</p>
      )}
      {detection && (
        <div className="scan-result" aria-live="polite" aria-atomic="true">
          <p className="prediction-status">{detection.label}</p>
          <p className="score-note">Correspondência visual: {scoreFormat.format(detection.score)} · pontuação zero-shot, não calibrada.</p>
          <p className="score-note">Detector: {localDetectorModelName}</p>
        </div>
      )}
    </section>
  )
}
