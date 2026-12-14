import type { User } from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { useState } from 'react';
import { createFamily, joinFamily, normalizeCode } from '../data/actions';
import { auth, useEmulators } from '../firebase';
import { GoogleIcon } from '../ui/Icons';

const logo = `${import.meta.env.BASE_URL}icons/favicon.svg`;

export function Splash({ text = 'Chargement…' }: { text?: string }) {
  return (
    <div className="splash" role="status">
      {text}
    </div>
  );
}

export function SetupMissing() {
  return (
    <main className="welcome">
      <img className="logo" src={logo} alt="" />
      <h1>Configuration manquante</h1>
      <p className="lead">
        L’appli ne connaît pas encore votre projet Firebase. Sur GitHub, ajoutez les variables <code>VITE_FIREBASE_…</code> du dépôt (Settings,
        Secrets and variables, Actions, onglet Variables), puis relancez le déploiement dans l’onglet Actions. En local, renseignez{' '}
        <code>.env.local</code>. Le fichier README détaille chaque étape.
      </p>
    </main>
  );
}

export function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const google = async () => {
    setError('');
    setBusy(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
        return;
      }
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(`Connexion impossible (${code || 'erreur inconnue'}).`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="welcome">
      <img className="logo" src={logo} alt="" />
      <h1>Notre semaine</h1>
      <p className="lead">Les recettes de la famille, le menu de la semaine, une liste de courses partagée et des petits défis sport.</p>
      <button className="btn btn-primary btn-block" onClick={google} disabled={busy}>
        <span style={{ background: '#fff', borderRadius: 6, display: 'inline-flex', padding: 3 }}>
          <GoogleIcon />
        </span>
        Se connecter avec Google
      </button>
      {error && (
        <p role="alert" style={{ color: 'var(--danger)', fontWeight: 700, margin: 0 }}>
          {error}
        </p>
      )}
      {useEmulators && <EmulatorLogin />}
    </main>
  );
}

/** Connexion de test, uniquement avec les émulateurs locaux. */
function EmulatorLogin() {
  const [email, setEmail] = useState('papa@test.fr');
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const password = 'motdepasse';
        try {
          await signInWithEmailAndPassword(auth, email, password);
        } catch {
          await createUserWithEmailAndPassword(auth, email, password);
        }
      }}
    >
      <label className="field">
        Compte de test (émulateur)
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <button className="btn" type="submit">
        Connexion de test
      </button>
    </form>
  );
}

export function Onboarding({ user, notice }: { user: User; notice?: string }) {
  const firstName = (user.displayName ?? '').split(' ')[0] || (user.email ?? '').split('@')[0];
  const initialCode = new URLSearchParams(location.search).get('rejoindre') ?? '';
  const [mode, setMode] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');
  const [myName, setMyName] = useState(firstName);
  const [familyName, setFamilyName] = useState('Notre famille');
  const [samples, setSamples] = useState(true);
  const [code, setCode] = useState(normalizeCode(initialCode));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!myName.trim()) {
      setError('Indiquez votre prénom.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'create') await createFamily(user, familyName.trim() || 'Notre famille', myName.trim(), samples);
      else await joinFamily(user, code, myName.trim());
      if (initialCode) history.replaceState(null, '', location.pathname);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <main className="welcome">
      <h1>Bienvenue{firstName ? ` ${firstName}` : ''} !</h1>
      {notice && <p className="lead">{notice}</p>}
      <div className="chips" role="group" aria-label="Que voulez-vous faire ?">
        <button className="chip" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          Créer notre famille
        </button>
        <button className="chip" aria-pressed={mode === 'join'} onClick={() => setMode('join')}>
          Rejoindre avec un code
        </button>
      </div>

      <form className="card stack" onSubmit={submit}>
        <label className="field">
          Votre prénom
          <input className="input" value={myName} onChange={(e) => setMyName(e.target.value)} autoComplete="given-name" />
        </label>

        {mode === 'create' ? (
          <>
            <label className="field">
              Nom de la famille
              <input className="input" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
            </label>
            <label className="row" style={{ fontWeight: 700, minHeight: 44 }}>
              <input type="checkbox" checked={samples} onChange={(e) => setSamples(e.target.checked)} style={{ width: 22, height: 22 }} />
              Ajouter 6 recettes d’exemple
            </label>
          </>
        ) : (
          <label className="field">
            Code reçu (6 caractères)
            <input
              className="input"
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 6))}
              autoCapitalize="characters"
              autoComplete="off"
              style={{ letterSpacing: '0.2em', fontSize: 22, fontWeight: 800, textAlign: 'center' }}
            />
          </label>
        )}

        {error && (
          <p role="alert" style={{ color: 'var(--danger)', fontWeight: 700, margin: 0 }}>
            {error}
          </p>
        )}
        <button className="btn btn-primary" type="submit" disabled={busy || (mode === 'join' && code.length !== 6)}>
          {busy ? 'Un instant…' : mode === 'create' ? 'Créer la famille' : 'Rejoindre la famille'}
        </button>
      </form>

      <button className="btn" onClick={() => signOut(auth)}>
        Changer de compte
      </button>
    </main>
  );
}
