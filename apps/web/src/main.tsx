import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PhotoIdentification } from './features/identification/PhotoIdentification'
import './style.css'

function App() {
  return (
    <>
      <header className="topbar">
        <div className="shell brand">
          <span className="brand-mark" aria-hidden="true">MFI</span>
          <span>Magnetic Fields Identifier</span>
        </div>
      </header>

      <main className="shell workspace">
        <h1>Identifique um motor</h1>
        <p className="intro">Use a câmera para capturar o motor e ver uma simulação conceitual sobre a foto.</p>
        <PhotoIdentification />
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
