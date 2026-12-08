type FieldSimulationProps = {
  motorClass: string
  uncertain: boolean
}

const simulations: Record<string, { title: string; mode: string }> = {
  motor_cc: { title: 'Motor CC', mode: 'dc' },
  motor_inducao: { title: 'Motor de indução', mode: 'induction' },
  motor_passo: { title: 'Motor de passo', mode: 'stepper' },
}

const fallback = { title: 'Motor', mode: 'generic' }

function resolveSimulation(modelId: string) {
  const exact = simulations[modelId]
  if (exact) return exact

  const normalized = modelId.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (normalized.includes('passo') || normalized.includes('stepper')) return simulations.motor_passo
  if (normalized.includes('inducao') || normalized.includes('induction')) return simulations.motor_inducao
  if (normalized.includes('motorcc') || normalized.includes('brusheddc')) return simulations.motor_cc
  return fallback
}

export function FieldSimulation({ motorClass, uncertain }: FieldSimulationProps) {
  const simulation = resolveSimulation(motorClass)

  return (
    <div className={`field-overlay field-overlay--${simulation.mode}`} aria-label="Simulação conceitual sobre a foto do motor">
      <svg className="field-overlay-lines" viewBox="0 0 520 320" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="field-glow" x1="0" x2="1">
            <stop offset="0%" stopColor="#5cb3ff" />
            <stop offset="50%" stopColor="#8af2d1" />
            <stop offset="100%" stopColor="#c58cff" />
          </linearGradient>
          <filter id="field-soft-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <g className="field-lines" fill="none" stroke="url(#field-glow)" strokeLinecap="round" filter="url(#field-soft-glow)">
          {simulation.mode === 'dc' && (
            <>
              <path className="field-line field-line--dc-outer" d="M105 160 C105 70 185 44 260 44 C335 44 415 70 415 160 C415 250 335 276 260 276 C185 276 105 250 105 160Z" />
              <path className="field-line field-line--dc-inner" d="M145 160 C145 102 199 82 260 82 C321 82 375 102 375 160 C375 218 321 238 260 238 C199 238 145 218 145 160Z" />
              <path className="field-line field-line--dc-axis" d="M115 160 H405" />
              <path className="field-line field-line--dc-arrow" d="M388 151 L405 160 L388 169" />
            </>
          )}
          {simulation.mode === 'induction' && (
            <>
              <ellipse className="field-line field-line--induction-ring" cx="260" cy="160" rx="154" ry="105" />
              <ellipse className="field-line field-line--induction-ring field-line--induction-ring-inner" cx="260" cy="160" rx="105" ry="70" />
              <g className="field-rotor">
                <path className="field-line field-line--phase" d="M260 160 V58 M260 160 L348 211 M260 160 L172 211" />
                <path className="field-line field-line--vector" d="M260 58 L252 75 M260 58 L268 75" />
              </g>
              <circle className="field-rotor-center" cx="260" cy="160" r="9" />
            </>
          )}
          {simulation.mode === 'stepper' && (
            <>
              <path className="field-line field-step field-step--top" d="M215 58 C226 100 239 117 260 126 C281 117 294 100 305 58" />
              <path className="field-line field-step field-step--right" d="M362 115 C320 126 303 139 294 160 C303 181 320 194 362 205" />
              <path className="field-line field-step field-step--bottom" d="M305 262 C294 220 281 203 260 194 C239 203 226 220 215 262" />
              <path className="field-line field-step field-step--left" d="M158 205 C200 194 217 181 226 160 C217 139 200 126 158 115" />
              <circle className="field-stepper-core" cx="260" cy="160" r="36" />
              <path className="field-stepper-core-mark" d="M260 160 L260 137" />
            </>
          )}
          {simulation.mode === 'generic' && (
            <>
              <ellipse className="field-line field-line--induction-ring" cx="260" cy="160" rx="154" ry="105" />
              <path className="field-line field-line--dc-axis" d="M120 160 H400" />
            </>
          )}
        </g>
      </svg>
      <div className="field-overlay-label">
        <span className="field-overlay-title">{simulation.title} · padrão ilustrativo</span>
        <span className="field-overlay-badge">{uncertain ? 'CANDIDATO INCERTO' : 'CONCEITUAL · SEM ESCALA'}</span>
        <span className="field-overlay-class">Classe reconhecida: {motorClass}</span>
      </div>
      <span className="visually-hidden">
        Linhas conceituais sobre a foto. A câmera não mede o campo magnético nem calcula teslas.
      </span>
    </div>
  )
}
