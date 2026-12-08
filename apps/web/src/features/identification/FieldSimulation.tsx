import { useEffect, useRef } from 'react'
import type { MotorBounds } from './localMotorDetector'

type MotorMask = { data: Uint8Array; width: number; height: number }
type FieldSimulationProps = {
  motorClass: string
  bounds: MotorBounds
  mask?: MotorMask
  uncertain: boolean
}
type EdgePoint = { x: number; y: number; nx: number; ny: number }

const colors: Record<string, { glow: string; particle: string; speed: number }> = {
  motor_cc: { glow: '143, 35, 255', particle: '235, 204, 255', speed: 0.00034 },
  motor_inducao: { glow: '143, 35, 255', particle: '235, 204, 255', speed: 0.00048 },
  motor_passo: { glow: '143, 35, 255', particle: '235, 204, 255', speed: 0.00025 },
}

export function FieldSimulation({ motorClass, bounds, mask, uncertain }: FieldSimulationProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boundsRef = useRef(bounds)
  const uncertainRef = useRef(uncertain)
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const edgePointsRef = useRef<EdgePoint[]>([])
  boundsRef.current = bounds
  uncertainRef.current = uncertain

  useEffect(() => {
    if (!mask) {
      maskCanvasRef.current = null
      edgePointsRef.current = []
      return
    }
    const maskCanvas = document.createElement('canvas')
    maskCanvas.width = mask.width
    maskCanvas.height = mask.height
    const maskContext = maskCanvas.getContext('2d')
    if (!maskContext) return

    const [red, green, blue] = (colors[motorClass]?.glow ?? '143, 35, 255').split(',').map(Number)
    const imageData = maskContext.createImageData(mask.width, mask.height)
    let totalX = 0
    let totalY = 0
    let pixelCount = 0
    for (let y = 0; y < mask.height; y += 1) {
      for (let x = 0; x < mask.width; x += 1) {
        const pixel = y * mask.width + x
        const offset = pixel * 4
        const alpha = mask.data[pixel]
        imageData.data[offset] = red
        imageData.data[offset + 1] = green
        imageData.data[offset + 2] = blue
        imageData.data[offset + 3] = alpha
        if (alpha) {
          totalX += x
          totalY += y
          pixelCount += 1
        }
      }
    }
    if (pixelCount < 24 || pixelCount > mask.width * mask.height * 0.92) {
      maskCanvasRef.current = null
      edgePointsRef.current = []
      return
    }
    maskContext.putImageData(imageData, 0, 0)
    maskCanvasRef.current = maskCanvas

    const centerX = pixelCount ? totalX / pixelCount : mask.width / 2
    const centerY = pixelCount ? totalY / pixelCount : mask.height / 2
    const boundary: Array<{ x: number; y: number }> = []
    for (let y = 1; y < mask.height - 1; y += 1) {
      for (let x = 1; x < mask.width - 1; x += 1) {
        const pixel = y * mask.width + x
        if (!mask.data[pixel]) continue
        if (mask.data[pixel - 1] && mask.data[pixel + 1] && mask.data[pixel - mask.width] && mask.data[pixel + mask.width]) continue
        boundary.push({ x, y })
      }
    }
    const sampleStep = Math.max(1, Math.ceil(boundary.length / 420))
    edgePointsRef.current = boundary.filter((_, index) => index % sampleStep === 0).map(({ x, y }) => {
      const nx = x - centerX
      const ny = y - centerY
      const length = Math.hypot(nx, ny) || 1
      return { x: x / mask.width, y: y / mask.height, nx: nx / length, ny: ny / length }
    })
  }, [mask, motorClass])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
      const palette = colors[motorClass] ?? { glow: '143, 35, 255', particle: '235, 204, 255', speed: 0.0004 }
    let animationFrame = 0
    const startTime = performance.now()
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const actualWidth = Math.max(1, Math.round(width * pixelRatio))
      const actualHeight = Math.max(1, Math.round(height * pixelRatio))
      if (canvas.width !== actualWidth || canvas.height !== actualHeight) {
        canvas.width = actualWidth
        canvas.height = actualHeight
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    }
    const draw = (now: number) => {
      resize()
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      context.clearRect(0, 0, width, height)
      const opacity = uncertainRef.current ? 0.5 : 0.82
      const maskCanvas = maskCanvasRef.current

      if (maskCanvas) {
        // Blur the segmented silhouette, then subtract the solid mask. This
        // leaves a soft corona outside the actual motor edge.
        context.save()
        context.filter = 'blur(26px)'
        context.globalAlpha = 0.68 * opacity
        context.drawImage(maskCanvas, 0, 0, width, height)
        context.filter = 'blur(10px)'
        context.globalAlpha = 0.88 * opacity
        context.drawImage(maskCanvas, 0, 0, width, height)
        context.filter = 'blur(5px)'
        context.globalAlpha = 1
        context.drawImage(maskCanvas, 0, 0, width, height)
        context.filter = 'none'
        context.globalCompositeOperation = 'destination-out'
        context.globalAlpha = 1
        context.drawImage(maskCanvas, 0, 0, width, height)
        context.globalCompositeOperation = 'source-over'
        context.restore()
      } else {
        // Show a visible field immediately while SlimSAM prepares the precise
        // silhouette mask, or if the mask is unavailable on this device.
        const bounds = boundsRef.current
        const centerX = (bounds.x + bounds.width / 2) * width
        const centerY = (bounds.y + bounds.height / 2) * height
        const radiusX = Math.max(22, bounds.width * width * 0.76)
        const radiusY = Math.max(22, bounds.height * height * 0.78)
        context.save()
        context.translate(centerX, centerY)
        context.scale(radiusX, radiusY)
        const halo = context.createRadialGradient(0, 0, 0.92, 0, 0, 1.3)
        halo.addColorStop(0, `rgba(${palette.glow}, 0)`)
        halo.addColorStop(0.55, `rgba(${palette.glow}, ${0.08 * opacity})`)
        halo.addColorStop(0.86, `rgba(${palette.glow}, ${0.24 * opacity})`)
        halo.addColorStop(1, `rgba(${palette.glow}, 0)`)
        context.fillStyle = halo
        context.beginPath()
        context.arc(0, 0, 1.3, 0, Math.PI * 2)
        context.fill()
        context.restore()
      }

      // Small luminous particles move outward from sampled points on the
      // segmented contour, so the field wraps the object's real silhouette.
      const points = edgePointsRef.current
      const elapsed = now - startTime
      const bounds = boundsRef.current
      const particleCount = points.length ? Math.min(64, points.length) : 48
      context.shadowColor = `rgba(${palette.glow}, ${opacity})`
      context.shadowBlur = 16
      for (let index = 0; index < particleCount; index += 1) {
        const phase = elapsed * palette.speed + index * 0.63
        const flicker = 0.38 + (Math.sin(elapsed * 0.003 + index) + 1) * 0.3
        let x: number
        let y: number
        if (points.length) {
          const pointIndex = (index * 37 + Math.floor(elapsed * palette.speed * 12)) % points.length
          const point = points[pointIndex]
          const distance = 5 + (index % 5) * 4 + Math.sin(phase * 2) * 2.5
          x = point.x * width + point.nx * distance
          y = point.y * height + point.ny * distance
        } else {
          const bounds = boundsRef.current
          const centerX = (bounds.x + bounds.width / 2) * width
          const centerY = (bounds.y + bounds.height / 2) * height
          const angle = index * Math.PI * 2 / particleCount + elapsed * palette.speed
          x = centerX + Math.cos(angle) * bounds.width * width * 0.78
          y = centerY + Math.sin(angle) * bounds.height * height * 0.8
        }
        context.beginPath()
        context.fillStyle = `rgba(${palette.particle}, ${flicker * opacity})`
        context.arc(x, y, 1.3 + flicker * 1.2, 0, Math.PI * 2)
        context.fill()
      }
      context.shadowBlur = 0
      animationFrame = window.requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    animationFrame = window.requestAnimationFrame(draw)
    return () => {
      window.cancelAnimationFrame(animationFrame)
      observer.disconnect()
    }
  }, [motorClass])

  return <canvas ref={canvasRef} className="field-effect" role="img" aria-label="Efeito conceitual do campo magnético acompanhando o contorno do motor" />
}
