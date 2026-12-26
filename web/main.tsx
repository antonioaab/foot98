import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './estilo.css'

/** Um erro de tela vira um recado, nunca uma pagina em branco. */
class Protecao extends Component<{ children: ReactNode }, { quebrou: boolean }> {
  state = { quebrou: false }
  static getDerivedStateFromError() { return { quebrou: true } }
  render() {
    if (!this.state.quebrou) return this.props.children
    return (
      <main className="entrada">
        <h1 className="logo">Foot 98</h1>
        <p className="recado erro" role="alert">A tela travou. O que você já tinha guardado está salvo no servidor.</p>
        <button className="principal" onClick={() => location.reload()}>Recarregar</button>
      </main>
    )
  }
}

createRoot(document.getElementById('app')!).render(<StrictMode><Protecao><App /></Protecao></StrictMode>)
