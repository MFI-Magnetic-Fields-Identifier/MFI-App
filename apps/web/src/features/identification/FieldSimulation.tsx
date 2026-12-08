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

export function FieldSimulation({ motorClass, uncertain }: FieldSimulationProps) {
  const simulation = simulations[motorClass] ?? fallback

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
          <ellipse className="field-line field-line--outer" cx="260" cy="160" rx="168" ry="118" />
          <ellipse className="field-line field-line--middle" cx="260" cy="160" rx="139" ry="94" />
          <ellipse className="field-line field-line--inner" cx="260" cy="160" rx="108" ry="70" />
          <path className="field-line field-line--axis" d="M76 160 H444" />
        </g>
      </svg>
      <div className="field-overlay-label">
        <span className="field-overlay-title">{simulation.title} · simulação</span>
        <span className="field-overlay-badge">{uncertain ? 'CANDIDATO INCERTO' : 'CONCEITUAL · SEM ESCALA'}</span>
      </div>
      <span className="visually-hidden">
        Linhas conceituais sobre a foto. A câmera não mede o campo magnético nem calcula teslas.
      </span>
    </div>
  )
}
