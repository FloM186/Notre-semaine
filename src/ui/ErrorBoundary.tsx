import { Component, type ReactNode } from 'react';
import { logError } from '../data/errorlog';

/** Plutôt qu'un écran blanc : un message, un bouton pour recharger, et l'erreur notée au journal. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    logError(error, 'affichage');
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="welcome" role="alert">
        <h1>Oups, un souci</h1>
        <p className="lead">L’appli a rencontré une erreur. Vos données ne sont pas perdues : elles sont enregistrées au fur et à mesure.</p>
        <button className="btn btn-primary btn-block" onClick={() => location.reload()}>
          Recharger l’appli
        </button>
        <p className="hint">Détail (noté dans le journal d’erreurs) : {this.state.error.message}</p>
      </main>
    );
  }
}
