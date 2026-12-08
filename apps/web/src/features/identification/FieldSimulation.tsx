import type { CSSProperties } from 'react'
import type { MotorBounds } from './localMotorDetector'

type FieldSimulationProps = {
  motorClass: string
  bounds: MotorBounds
  videoRatio: number
  uncertain: boolean
}

const titles: Record<string, { title: string; mode: string }> = {
  motor_cc: { title: 'Motor CC', mode: 'dc' },
  motor_inducao: { title: 'Motor de indução', mode: 'induction' },
  motor_passo: { title: 'Motor de passo', mode: 'stepper' },
}

export function FieldSimulation({ motorClass, bounds, videoRatio, uncertain }: FieldSimulationProps) {
  const simulation = titles[motorClass] ?? { title: 'Motor elétrico', mode: 'generic' }
  // Keep the field margin uniform in screen pixels, even for portrait motors.
  const padY = bounds.height * 0.22
  const padX = padY / videoRatio
  const left = Math.max(0, bounds.x - padX)
  const top = Math.max(0, bounds.y - padY)
  const right = Math.min(1, bounds.x + bounds.width + padX)
  const bottom = Math.min(1, bounds.y + bounds.height + padY)
  const overlayStyle = {
    left: `${left * 100}%`,
    top: `${top * 100}%`,
    width: `${(right - left) * 100}%`,
    height: `${(bottom - top) * 100}%`,
  } satisfies CSSProperties

  return (
    <div className={`field-overlay field-overlay--${simulation.mode}`} style={overlayStyle} aria-label={`Campo conceitual acompanhado sobre ${simulation.title}`}>
      <svg className="field-overlay-lines" viewBox="0 0 520 320" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <radialGradient id="field-aura">
            <stop offset="0%" stopColor="#9cfff0" stopOpacity="0.2" />
            <stop offset="55%" stopColor="#72caff" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#72caff" stopOpacity="0" />
          </radialGradient>
          <filter id="field-soft-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <ellipse className="field-aura" cx="260" cy="160" rx="226" ry="148" fill="url(#field-aura)" />
        <g className="field-lines" fill="none" strokeLinecap="round" filter="url(#field-soft-glow)">
          {simulation.mode === 'dc' && (
            <>
              <path className="field-line field-line--dc-outer" d="M75 160 C92 91 145 48 222 57 C300 22 400 64 438 143 C464 199 410 263 327 256 C238 292 133 265 92 213 C79 197 72 179 75 160Z" />
              <path className="field-line field-line--dc-inner" d="M116 160 C132 111 171 84 224 88 C290 62 363 91 391 147 C407 181 371 217 316 211 C252 238 178 220 142 193 C125 181 116 170 116 160Z" />
              <path className="field-line field-line--dc-axis" d="M112 160 C190 147 332 172 411 151" />
              <path className="field-line field-line--dc-arrow" d="M394 143 L412 151 L396 163" />
              <circle className="field-particle field-particle--one" r="4"><animateMotion dur="2.8s" repeatCount="indefinite" path="M116 160 C132 111 171 84 224 88 C290 62 363 91 391 147" /></circle>
              <circle className="field-particle field-particle--two" r="3"><animateMotion dur="3.6s" repeatCount="indefinite" path="M75 160 C92 91 145 48 222 57 C300 22 400 64 438 143" /></circle>
            </>
          )}
          {simulation.mode === 'induction' && (
            <>
              <path className="field-line field-line--induction-loop" d="M76 160 C88 89 160 41 260 50 C361 41 432 89 444 160 C432 231 361 279 260 270 C160 279 88 231 76 160Z" />
              <path className="field-line field-line--induction-loop field-line--induction-inner" d="M125 160 C139 114 185 86 260 91 C336 86 381 114 395 160 C381 206 336 234 260 229 C185 234 139 206 125 160Z" />
              <g className="field-rotor">
                <path className="field-line field-line--phase" d="M260 160 C290 124 329 109 374 104 M260 160 C307 177 339 200 360 235 M260 160 C225 194 187 211 143 216" />
                <path className="field-line field-line--vector" d="M369 94 L378 104 L364 108" />
              </g>
              <circle className="field-rotor-center" cx="260" cy="160" r="8" />
            </>
          )}
          {simulation.mode === 'stepper' && (
            <>
              <path className="field-line field-step field-step--top" d="M204 38 C215 83 235 111 260 121 C285 111 305 83 316 38 C295 75 281 88 260 91 C239 88 225 75 204 38Z" />
              <path className="field-line field-step field-step--right" d="M482 104 C437 115 409 135 399 160 C409 185 437 205 482 216 C445 195 432 181 429 160 C432 139 445 125 482 104Z" />
              <path className="field-line field-step field-step--bottom" d="M316 282 C305 237 285 209 260 199 C235 209 215 237 204 282 C225 245 239 232 260 229 C281 232 295 245 316 282Z" />
              <path className="field-line field-step field-step--left" d="M38 216 C83 205 111 185 121 160 C111 135 83 115 38 104 C75 125 88 139 91 160 C88 181 75 195 38 216Z" />
              <path className="field-line field-stepper-rotor" d="M260 160 L260 126 M260 160 L288 176 M260 160 L232 176" />
              <circle className="field-stepper-core" cx="260" cy="160" r="32" />
            </>
          )}
          {simulation.mode === 'generic' && (
            <>
              <path className="field-line field-line--induction-loop" d="M76 160 C88 89 160 41 260 50 C361 41 432 89 444 160 C432 231 361 279 260 270 C160 279 88 231 76 160Z" />
              <path className="field-line field-line--induction-loop field-line--induction-inner" d="M125 160 C139 114 185 86 260 91 C336 86 381 114 395 160 C381 206 336 234 260 229 C185 234 139 206 125 160Z" />
            </>
          )}
        </g>
      </svg>
      <span className="visually-hidden">
        Ilustração conceitual do campo associada à detecção de {simulation.title}{uncertain ? ' provável' : ''}.
      </span>
    </div>
  )
}
