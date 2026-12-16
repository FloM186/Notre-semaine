/**
 * Connexion à Dropbox directement depuis le téléphone (OAuth « PKCE », sans serveur ni secret).
 * Le jeton reste sur l'appareil qui a connecté Dropbox ; l'appli n'écrit que dans le dossier choisi.
 */

const APP_KEY: string = import.meta.env.VITE_DROPBOX_APP_KEY ?? '';
const AUTH_URL = 'https://www.dropbox.com/oauth2/authorize';
const TOKEN_URL = 'https://api.dropboxapi.com/oauth2/token';
const API_URL = 'https://api.dropboxapi.com/2';
const CONTENT_URL = 'https://content.dropboxapi.com/2';
const STORE_KEY = 'dropbox';
const PKCE_KEY = 'dropbox-pkce';

export const DEFAULT_FOLDER = '/Notre semaine';
export const dropboxAvailable = Boolean(APP_KEY);

export interface DropboxState {
  refreshToken: string;
  accessToken?: string;
  expiresAt?: number;
  accountId?: string;
  folder: string;
  auto: boolean;
  lastRun?: number;
}

export class DropboxAuthError extends Error {}

/* ------------------------------------------------------------------ */
/* Stockage local                                                      */
/* ------------------------------------------------------------------ */

const listeners = new Set<() => void>();

export function onDropboxChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getDropbox(): DropboxState | null {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function updateDropbox(patch: Partial<DropboxState>) {
  const current = getDropbox();
  if (!current) return;
  localStorage.setItem(STORE_KEY, JSON.stringify({ ...current, ...patch }));
  listeners.forEach((l) => l());
}

export function normalizeFolder(raw: string): string {
  const parts = raw
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p && p !== '.' && p !== '..');
  return parts.length ? `/${parts.join('/')}` : DEFAULT_FOLDER;
}

/* ------------------------------------------------------------------ */
/* Connexion                                                           */
/* ------------------------------------------------------------------ */

export function redirectUri(): string {
  return `${location.origin}${import.meta.env.BASE_URL}`;
}

function base64url(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(bytes = 48): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Ouvre la page d'autorisation Dropbox. Le retour se fait sur l'appli (completeDropboxAuth). */
export async function startDropboxAuth(folder: string) {
  const verifier = randomString(48);
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const state = `dbx-${randomString(12)}`;
  localStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, folder: normalizeFolder(folder) }));
  const params = new URLSearchParams({
    client_id: APP_KEY,
    response_type: 'code',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    token_access_type: 'offline',
    redirect_uri: redirectUri(),
    state,
  });
  location.assign(`${AUTH_URL}?${params}`);
}

/** À appeler au démarrage : termine la connexion si l'on revient de Dropbox. */
export async function completeDropboxAuth(): Promise<'connected' | 'error' | null> {
  const params = new URLSearchParams(location.search);
  const state = params.get('state');
  if (!state?.startsWith('dbx-')) return null;
  history.replaceState(null, '', location.pathname);
  const pkce = JSON.parse(localStorage.getItem(PKCE_KEY) ?? 'null') as { verifier: string; state: string; folder: string } | null;
  localStorage.removeItem(PKCE_KEY);
  const code = params.get('code');
  if (!pkce || pkce.state !== state || !code) return 'error';
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: APP_KEY,
        code_verifier: pkce.verifier,
        redirect_uri: redirectUri(),
      }),
    });
    if (!res.ok) return 'error';
    const t = await res.json();
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        refreshToken: t.refresh_token,
        accessToken: t.access_token,
        expiresAt: Date.now() + (Number(t.expires_in) - 60) * 1000,
        accountId: t.account_id,
        folder: pkce.folder,
        auto: true,
      } satisfies DropboxState),
    );
    listeners.forEach((l) => l());
    return 'connected';
  } catch {
    return 'error';
  }
}

export async function disconnectDropbox() {
  const s = getDropbox();
  localStorage.removeItem(STORE_KEY);
  listeners.forEach((l) => l());
  if (s?.accessToken) {
    fetch(`${API_URL}/auth/token/revoke`, { method: 'POST', headers: { Authorization: `Bearer ${s.accessToken}` } }).catch(() => {});
  }
}

async function accessToken(): Promise<string> {
  const s = getDropbox();
  if (!s) throw new DropboxAuthError('Dropbox n’est pas connecté sur cet appareil.');
  if (s.accessToken && s.expiresAt && s.expiresAt > Date.now()) return s.accessToken;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: APP_KEY }),
  });
  if (res.status === 400 || res.status === 401) {
    await disconnectDropbox();
    throw new DropboxAuthError('La connexion Dropbox a expiré : reconnectez-la dans Famille.');
  }
  if (!res.ok) throw new Error(`Dropbox injoignable (${res.status}).`);
  const t = await res.json();
  updateDropbox({ accessToken: t.access_token, expiresAt: Date.now() + (Number(t.expires_in) - 60) * 1000 });
  return t.access_token;
}

/* ------------------------------------------------------------------ */
/* Fichiers                                                            */
/* ------------------------------------------------------------------ */

/** L'argument JSON passe dans un en-tête HTTP : les accents doivent être échappés en \uXXXX. */
export function headerSafeJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export async function uploadFile(path: string, content: string | Uint8Array) {
  const token = await accessToken();
  const res = await fetch(`${CONTENT_URL}/files/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': headerSafeJson({ path, mode: 'overwrite', autorename: false, mute: true }),
    },
    body: (typeof content === 'string' ? new TextEncoder().encode(content) : content) as BodyInit,
  });
  if (res.status === 401) throw new DropboxAuthError('Accès Dropbox refusé : reconnectez Dropbox dans Famille.');
  if (!res.ok) throw new Error(`Dropbox a refusé « ${path} » (${res.status}).`);
}

export async function deleteFile(path: string) {
  const token = await accessToken();
  const res = await fetch(`${API_URL}/files/delete_v2`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
  // 409 = fichier déjà absent : rien à faire.
  if (!res.ok && res.status !== 409) throw new Error(`Dropbox : suppression de « ${path} » impossible (${res.status}).`);
}

/** Télécharge un dossier entier en un seul .zip (lecture : permission files.content.read). */
export async function downloadFolderZip(path: string): Promise<Uint8Array> {
  const token = await accessToken();
  const res = await fetch(`${CONTENT_URL}/files/download_zip`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Dropbox-API-Arg': headerSafeJson({ path }) },
  });
  if (res.status === 409) throw new Error(`Dossier Dropbox introuvable : ${path}`);
  if (res.status === 401) {
    const body = await res.text().catch(() => '');
    if (body.includes('missing_scope')) {
      throw new DropboxAuthError(
        'Lecture Dropbox non autorisée : cochez files.content.read dans l’onglet Permissions de l’appli Dropbox, puis déconnectez et reconnectez Dropbox ici.',
      );
    }
    throw new DropboxAuthError('Accès Dropbox refusé : reconnectez Dropbox dans Famille.');
  }
  if (!res.ok) throw new Error(`Dropbox : lecture impossible (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}
