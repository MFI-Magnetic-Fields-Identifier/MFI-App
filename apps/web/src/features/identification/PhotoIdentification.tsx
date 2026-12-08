import { useEffect, useRef, useState } from 'react'
import { getMotorDetails, predictPhoto, type MotorDetails, type Prediction, type PredictionStatus } from './predict'
import { FieldSimulation } from './FieldSimulation'

type ScanState =
  | { state: 'idle' | 'pending' }
  | { state: 'error'; message: string }
  | { state: 'result'; prediction: Prediction; motor: MotorDetails | null; motorError: string | null }

const statusLabels: Record<PredictionStatus, string> = {
  accepted: 'Tipo de motor identificado',
  needs_confirmation: 'Identificação provável; confira o candidato',
  unknown: 'Identificação inconclusiva',
}
const scoreFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

export function PhotoIdentification() {
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [scan, setScan] = useState<ScanState>({ state: 'idle' })
  const [cameraOpen, setCameraOpen] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const captureInProgressRef = useRef(false)
  const pending = scan.state === 'pending'

  useEffect(() => {
    if (!photo) {
      setPhotoUrl(null)
      return
    }
    const url = URL.createObjectURL(photo)
    setPhotoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  async function startCamera() {
    setCameraError(null)
    setPhoto(null)
    setScan({ state: 'idle' })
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
      setCameraOpen(true)
      if (videoRef.current) videoRef.current.srcObject = stream
    } catch (error) {
      setCameraError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Permita o acesso à câmera nas configurações do navegador.'
        : 'Não foi possível iniciar a câmera neste dispositivo.')
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraOpen(false)
  }

  async function analyzePhoto(capturedPhoto: File) {
    setScan({ state: 'pending' })
    try {
      const prediction = await predictPhoto(capturedPhoto)
      const candidate = prediction.status === 'unknown' ? null : prediction.candidates[0]
      let motor: MotorDetails | null = null
      let motorError: string | null = null
      if (candidate) {
        try {
          motor = await getMotorDetails(candidate.model_id)
        } catch (error) {
          motorError = error instanceof Error ? error.message : 'Não foi possível consultar o catálogo.'
        }
      }
      setScan({ state: 'result', prediction, motor, motorError })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível analisar a foto.'
      setScan({ state: 'error', message })
    }
  }

  async function captureAndAnalyze() {
    if (captureInProgressRef.current) return
    const video = videoRef.current
    if (!video || video.videoWidth === 0) {
      setCameraError('A câmera ainda está carregando. Tente novamente em instantes.')
      return
    }
    captureInProgressRef.current = true
    setCapturing(true)
    try {
      const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      const context = canvas.getContext('2d')
      if (!context) {
        setCameraError('Não foi possível preparar a imagem capturada.')
        return
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
      if (!blob) {
        setCameraError('Não foi possível capturar a imagem.')
        return
      }

      const capturedPhoto = new File([blob], `motor-${Date.now()}.jpg`, { type: 'image/jpeg' })
      setPhoto(capturedPhoto)
      setCameraError(null)
      stopCamera()
      await analyzePhoto(capturedPhoto)
    } finally {
      captureInProgressRef.current = false
      setCapturing(false)
    }
  }

  function beginNewCapture() {
    if (pending) return
    void startCamera()
  }

  return (
    <section className="identification" aria-labelledby="identification-heading">
      <h2 id="identification-heading">Câmera do motor</h2>
      <p className="camera-intro">Enquadre o motor no retículo. A captura será analisada e a simulação aparecerá sobre a própria foto.</p>

      <div className={`camera-stage${cameraOpen ? ' camera-active' : ''}`}>
        <video ref={videoRef} autoPlay playsInline muted aria-label="Prévia da câmera" />
        {photoUrl && <img className="captured-photo" src={photoUrl} alt="Foto capturada do motor" />}
        {cameraOpen && <div className="camera-reticle" aria-hidden="true"><span>Centralize o motor</span></div>}
        {!cameraOpen && !photoUrl && <p className="camera-placeholder">A prévia da câmera aparecerá aqui</p>}
        {scan.state === 'result' && (
          <FieldSimulation
            motorClass={scan.prediction.candidates[0].model_id}
            uncertain={scan.prediction.status === 'unknown'}
          />
        )}
      </div>

      <div className="camera-controls">
        {!cameraOpen && !photo && <button type="button" onClick={startCamera}>Abrir câmera</button>}
        {cameraOpen && <>
          <button type="button" disabled={pending || capturing} onClick={captureAndAnalyze}>
            {capturing ? 'Capturando…' : 'Capturar e analisar'}
          </button>
          <button type="button" className="secondary-button" onClick={stopCamera}>Fechar câmera</button>
        </>}
        {photo && !cameraOpen && <button type="button" disabled={pending} onClick={beginNewCapture}>
          {scan.state === 'error' ? 'Tentar outra captura' : 'Nova captura'}
        </button>}
      </div>

      {cameraError && <p className="upload-feedback upload-error" role="alert">{cameraError}</p>}
      <div aria-live="polite" aria-atomic="true">
        {pending && <p className="upload-feedback">Analisando… No plano grátis, a API pode levar mais de 50 segundos para iniciar após ficar inativa.</p>}
        {scan.state === 'error' && <p className="upload-feedback upload-error" role="alert">{scan.message}</p>}
        {scan.state === 'result' && (
          <div className="scan-result">
            <p className="prediction-status">{statusLabels[scan.prediction.status]}</p>
            <ol className="candidates" aria-label="Candidatos sugeridos">
              {scan.prediction.candidates.map((candidate) => (
                <li key={candidate.model_id}>
                  <span>{candidate.model_id}</span>
                  <strong>{scoreFormat.format(candidate.score)}</strong>
                </li>
              ))}
            </ol>
            <p className="score-note">Pontuações do classificador, sem calibração probabilística.</p>
            {scan.motor && (
              <section className="identified-motor" aria-label="Dados do candidato no catálogo">
                <p className="prediction-status">Candidato no catálogo</p>
                <h3>{scan.motor.manufacturer} · {scan.motor.commercial_model}</h3>
                <p className="motor-line">{scan.motor.product_line} · ID {scan.motor.model_id}</p>
                {Object.entries(scan.motor.technical_specs).length > 0 && (
                  <dl className="motor-specs">
                    {Object.entries(scan.motor.technical_specs).map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                )}
                <p className="score-note">Fonte: {scan.motor.source_reference}</p>
              </section>
            )}
            {scan.motorError && <p className="upload-feedback upload-error">{scan.motorError}</p>}
          </div>
        )}
      </div>
    </section>
  )
}
