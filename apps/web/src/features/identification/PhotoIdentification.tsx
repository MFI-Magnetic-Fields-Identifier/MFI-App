import { useEffect, useRef, useState } from 'react'
import { FieldSimulation } from './FieldSimulation'
import { identifyMotorInFrame, localClassifierModelName, type LocalMotorPrediction } from './localMotorClassifier'

type LiveStatus = 'idle' | 'loading-model' | 'analyzing' | 'identified' | 'unknown' | 'error'
const scoreFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const frameIntervalMs = 1_500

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
  const [prediction, setPrediction] = useState<LocalMotorPrediction | null>(null)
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
        const result = await identifyMotorInFrame(makeVideoCanvas(video))
        if (cancelled) return
        modelLoaded = true
        setPrediction(result)
        setLiveStatus(result.motorClass ? 'identified' : 'unknown')
      } catch (error) {
        if (!cancelled) {
          setLiveStatus('error')
          setLiveError(error instanceof Error ? error.message : 'Não foi possível carregar ou executar a IA local.')
        }
      } finally {
        if (!cancelled) timer = window.setTimeout(analyzeNextFrame, frameIntervalMs)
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
    setPrediction(null)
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
    setPrediction(null)
    setLiveError(null)
  }

  const statusText: Record<LiveStatus, string> = {
    idle: 'Câmera desligada',
    'loading-model': 'Carregando modelo de IA no navegador…',
    analyzing: 'IA analisando a imagem ao vivo…',
    identified: 'Motor identificado ao vivo',
    unknown: 'Nenhum motor reconhecido com segurança',
    error: 'Erro ao executar a IA local',
  }

  return (
    <section className="identification" aria-labelledby="identification-heading">
      <h2 id="identification-heading">Identificação e campo ao vivo</h2>
      <p className="camera-intro">A análise roda no navegador, sem enviar imagens para a API do projeto. Aponte a câmera e mantenha o motor no centro do retículo.</p>

      <div className={`camera-stage${cameraOpen ? ' camera-active' : ''}`}>
        <video ref={videoRef} autoPlay playsInline muted aria-label="Vídeo ao vivo da câmera" />
        {cameraOpen && <div className="camera-reticle" aria-hidden="true"><span>Mantenha o motor centralizado</span></div>}
        {!cameraOpen && <p className="camera-placeholder">A câmera ao vivo aparecerá aqui</p>}
        {cameraOpen && prediction?.motorClass && (
          <FieldSimulation
            motorClass={prediction.motorClass}
            uncertain={prediction.score < 0.42}
          />
        )}
      </div>

      <div className="camera-controls">
        {!cameraOpen
          ? <button type="button" onClick={startCamera}>Iniciar câmera e análise ao vivo</button>
          : <button type="button" className="secondary-button" onClick={stopCamera}>Parar câmera</button>}
        {cameraOpen && <span className="live-indicator"><span />{statusText[liveStatus]}</span>}
      </div>

      {cameraError && <p className="upload-feedback upload-error" role="alert">{cameraError}</p>}
      {liveError && <p className="upload-feedback upload-error" role="alert">{liveError}</p>}
      {cameraOpen && liveStatus === 'loading-model' && (
        <p className="upload-feedback">O modelo é baixado uma vez e fica em cache no navegador. A primeira inicialização pode demorar.</p>
      )}
      {prediction?.motorClass && (
        <div className="scan-result" aria-live="polite" aria-atomic="true">
          <p className="prediction-status">{prediction.label}</p>
          <p className="score-note">Compatibilidade zero-shot: {scoreFormat.format(prediction.score)} · não é uma probabilidade calibrada.</p>
          <p className="score-note">Modelo: {localClassifierModelName}</p>
        </div>
      )}
      {prediction && !prediction.motorClass && <p className="prediction-status">{prediction.label}</p>}
    </section>
  )
}
