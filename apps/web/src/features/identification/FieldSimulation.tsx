import { useEffect, useRef } from 'react'
import type { MotorBounds } from './localMotorDetector'

type FieldSimulationProps = {
  motorClass: string
  bounds: MotorBounds
  uncertain: boolean
}

const colors: Record<string, { glow: string; particle: string; speed: number }> = {
  motor_cc: { glow: '76, 190, 255', particle: '190, 240, 255', speed: 0.00034 },
  motor_inducao: { glow: '60, 238, 194', particle: '190, 255, 232', speed: 0.00048 },
  motor_passo: { glow: '255, 174, 93', particle: '255, 235, 180', speed: 0.00025 },
}

export function FieldSimulation({ motorClass, bounds, uncertain }: FieldSimulationProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boundsRef = useRef(bounds)
  const uncertainRef = useRef(uncertain)
  boundsRef.current = bounds
  uncertainRef.current = uncertain

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const palette = colors[motorClass] ?? { glow: '128, 170, 255', particle: '221, 233, 255', speed: 0.0004 }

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

      const currentBounds = boundsRef.current
      const centerX = (currentBounds.x + currentBounds.width / 2) * width
      const centerY = (currentBounds.y + currentBounds.height / 2) * height
      const motorWidth = currentBounds.width * width
      const motorHeight = currentBounds.height * height
      const elapsed = now - startTime
      const opacity = uncertainRef.current ? 0.48 : 0.78

      // A soft magnetic corona spreads out from the detected motor instead of
      // drawing a diagram on top of it.
      context.save()
      context.translate(centerX, centerY)
      context.scale(Math.max(motorWidth, 28), Math.max(motorHeight, 28))
      const corona = context.createRadialGradient(0, 0, 0.48, 0, 0, 2.25)
      corona.addColorStop(0, `rgba(${palette.glow}, 0)`)
      corona.addColorStop(0.48, `rgba(${palette.glow}, ${0.035 * opacity})`)
      corona.addColorStop(0.78, `rgba(${palette.glow}, ${0.13 * opacity})`)
      corona.addColorStop(1, `rgba(${palette.glow}, 0)`)
      context.fillStyle = corona
      context.beginPath()
      context.arc(0, 0, 2.25, 0, Math.PI * 2)
      context.fill()
      context.restore()

      // Glowing particles orbit the motor at several distances, giving the
      // field movement and depth without a box or fixed set of SVG lines.
      const layers = [
        { count: 22, x: 0.68, y: 0.9, radius: 1.5 },
        { count: 30, x: 1.08, y: 1.35, radius: 1.9 },
        { count: 38, x: 1.52, y: 1.9, radius: 2.2 },
      ]
      layers.forEach((layer, layerIndex) => {
        for (let index = 0; index < layer.count; index += 1) {
          const seed = index * 2.399 + layerIndex * 0.71
          const direction = layerIndex % 2 === 0 ? 1 : -1
          const angle = seed + elapsed * palette.speed * direction
          const ripple = 1 + Math.sin(angle * 3 + elapsed * 0.001 + layerIndex) * 0.055
          const x = centerX + Math.cos(angle) * motorWidth * layer.x * ripple
          const y = centerY + Math.sin(angle) * motorHeight * layer.y * ripple
          const flicker = 0.42 + (Math.sin(elapsed * 0.003 + seed) + 1) * 0.29
          const radius = layer.radius * (0.72 + flicker * 0.55)

          context.beginPath()
          context.fillStyle = `rgba(${palette.particle}, ${flicker * opacity})`
          context.shadowColor = `rgba(${palette.glow}, ${opacity})`
          context.shadowBlur = radius * 5
          context.arc(x, y, radius, 0, Math.PI * 2)
          context.fill()
        }
      })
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

  return (
    <canvas
      ref={canvasRef}
      className="field-effect"
      role="img"
      aria-label="Efeito conceitual do campo magnético ao redor do motor identificado"
    />
  )
}
