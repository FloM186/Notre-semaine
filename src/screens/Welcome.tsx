import type { User } from 'firebase/auth';
import { GoogleAuthProvider, signInWithCredential, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { createFamily, joinFamily, normalizeCode } from '../data/actions';
import { markChangelogSeen } from './Notices';
import { auth, emulatorHost, projectId, useEmulators } from '../firebase';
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

/**
 * Ajoute une adresse à la liste d'accès de l'émulateur, en passant outre les règles
 * (jeton « owner », reconnu uniquement par l'émulateur local).
 */
async function allowOnEmulator(email: string) {
  const base = `http://${emulatorHost}:8080/v1/projects/${projectId}/databases/(default)/documents`;
  await fetch(`${base}:commit`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          transform: {
            document: `projects/${projectId}/databases/(default)/documents/config/acces`,
            fieldTransforms: [{ fieldPath: 'emails', appendMissingElements: { values: [{ stringValue: email.toLowerCase() }] } }],
          },
        },
      ],
    }),
  });
}

/** Connexion de test, uniquement avec les émulateurs locaux : un compte « Google » à l'adresse vérifiée. */
function EmulatorLogin() {
  const [email, setEmail] = useState('papa@test.fr');
  const [allow, setAllow] = useState(true);
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (allow) await allowOnEmulator(email);
        const token = JSON.stringify({ sub: email.toLowerCase(), email, email_verified: true });
        await signInWithCredential(auth, GoogleAuthProvider.credential(token));
      }}
    >
      <label className="field">
        Compte de test (émulateur)
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="switch-row">
        <input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} />
        Ajouter à la liste d’accès
      </label>
      <button className="btn" type="submit">
        Connexion de test
      </button>
    </form>
  );
}

/** Le compte connecté n'est pas dans la liste des adresses autorisées. */
export function AccessDenied({ user }: { user: User }) {
  return (
    <main className="welcome">
      <img className="logo" src={logo} alt="" />
      <h1>Accès réservé</h1>
      <p className="lead">
        Le compte <strong>{user.email}</strong> n’est pas autorisé à utiliser cette appli. Demandez à un membre de la famille de l’ajouter dans
        Réglages, carte « Accès à l’appli », puis réessayez.
      </p>
      <button className="btn btn-primary btn-block" onClick={() => location.reload()}>
        Réessayer
      </button>
      <button className="btn btn-block" onClick={() => signOut(auth)}>
        Changer de compte
      </button>
      <details className="access-help">
        <summary>C’est vous qui avez installé l’appli ?</summary>
        <p>Dans la console Firebase, Firestore, onglet Données, vérifiez :</p>
        <ul>
          <li>
            collection <code>config</code>, document <code>acces</code> (sans accent) ;
          </li>
          <li>
            un champ <code>emails</code> de type <strong>array</strong> (pas string) ;
          </li>
          <li>
            dedans, <code>{(user.email ?? '').toLowerCase()}</code> écrit tout en minuscules, sans espace ni guillemets.
          </li>
        </ul>
        <p>Puis « Réessayer ». Inutile de republier les règles.</p>
      </details>
    </main>
  );
}

export function Onboarding({ user, notice }: { user: User; notice?: string }) {
  // Nouvelle arrivée : pas de « Quoi de neuf » sur ce qui existait déjà.
  useEffect(markChangelogSeen, []);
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
    // Juste après l'arrivée dans la famille, on ouvre sur les recettes (avant la création :
    // l'écran principal s'affiche dès que la famille existe).
    try {
      sessionStorage.setItem('onglet', 'recettes');
    } catch {
      /* stockage indisponible */
    }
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
