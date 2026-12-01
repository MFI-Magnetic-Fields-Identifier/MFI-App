type FieldSimulationProps = {
  motorClass: string
  uncertain: boolean
}

const simulations: Record<string, { title: string; description: string; mode: string }> = {
  motor_cc: {
    title: 'Motor CC',
    description: 'Animação didática do fluxo magnético em um motor de corrente contínua.',
    mode: 'dc',
  },
  motor_inducao: {
    title: 'Motor de indução',
    description: 'Animação didática de um campo rotativo em um motor de indução.',
    mode: 'induction',
  },
  motor_passo: {
    title: 'Motor de passo',
    description: 'Animação didática da alternância do campo entre os polos.',
    mode: 'stepper',
  },
}

const fallback = {
  title: 'Motor',
  description: 'Animação conceitual de um campo magnético ao redor do motor.',
  mode: 'generic',
}

export function FieldSimulation({ motorClass, uncertain }: FieldSimulationProps) {
  const simulation = simulations[motorClass] ?? fallback

  return (
    <section className={`field-simulation field-simulation--${simulation.mode}`} aria-label="Simulação conceitual do campo magnético">
      <div className="field-simulation-heading">
        <div>
          <p className="prediction-status">Simulação visual</p>
          <h3>{simulation.title}</h3>
        </div>
        <span className="field-simulation-badge">
          {uncertain ? 'CANDIDATO INCERTO' : 'CONCEITUAL'}
        </span>
      </div>

      <figure className="field-simulation-figure">
        <svg viewBox="0 0 520 230" role="img" aria-labelledby="field-simulation-title field-simulation-description">
          <title id="field-simulation-title">{simulation.description}</title>
          <desc id="field-simulation-description">
            Linhas animadas para fins didáticos. Não representam uma medição nem estão em escala.
          </desc>
          <defs>
            <linearGradient id="field-glow" x1="0" x2="1">
              <stop offset="0%" stopColor="#6cb5ff" />
              <stop offset="50%" stopColor="#87f0d1" />
              <stop offset="100%" stopColor="#c58cff" />
            </linearGradient>
            <filter id="soft-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          <g className="field-lines" fill="none" stroke="url(#field-glow)" strokeLinecap="round" filter="url(#soft-glow)">
            <path className="field-line field-line--outer" d="M106 115 C106 34 177 22 260 22 C343 22 414 34 414 115 C414 196 343 208 260 208 C177 208 106 196 106 115Z" />
            <path className="field-line field-line--middle" d="M139 115 C139 52 195 42 260 42 C325 42 381 52 381 115 C381 178 325 188 260 188 C195 188 139 178 139 115Z" />
            <path className="field-line field-line--inner" d="M170 115 C170 70 211 62 260 62 C309 62 350 70 350 115 C350 160 309 168 260 168 C211 168 170 160 170 115Z" />
            <path className="field-line field-line--axis" d="M95 115 H425" />
          </g>

          <g className="field-motor-art">
            <rect x="164" y="78" width="192" height="74" rx="17" />
            <path className="motor-ribs" d="M190 82v66m20-70v74m20-74v74m20-74v74m20-74v74m20-74v74m20-70v66" />
            <path className="motor-shaft" d="M356 101h46v28h-46" />
            <circle className="motor-end" cx="169" cy="115" r="22" />
            <path className="motor-mark" d="M252 102l-12 15h14l-8 15 27-22h-15l8-8z" />
          </g>

          <g className="field-poles" aria-hidden="true">
            <text x="117" y="118">N</text>
            <text x="389" y="118">S</text>
          </g>
        </svg>
        <figcaption>Linhas animadas para fins didáticos · sem escala</figcaption>
      </figure>

      <p className="field-simulation-note">
        {uncertain && 'A classificação ficou inconclusiva; a animação usa apenas o candidato mais provável. '}
        A câmera identifica a classe do motor; esta animação ilustra um princípio de funcionamento. Ela não mede o campo real nem calcula um valor em teslas.
      </p>
    </section>
  )
}
