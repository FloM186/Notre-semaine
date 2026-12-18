import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { onWriteError } from './actions';

/**
 * Journal d'erreurs de la famille (families/{id}/erreurs), lisible dans les Réglages :
 * une erreur sur un autre téléphone devient visible, sans service extérieur.
 * Au plus 10 entrées par ouverture de l'appli, sans doublon, pour ne pas entamer le quota gratuit.
 */
const MAX_PER_SESSION = 10;
const sent = new Set<string>();
let context: { fid: string; who: string } | null = null;
const waiting: Array<{ msg: string; where: string }> = [];

// Bruits connus du navigateur, sans conséquence.
const IGNORED = [/ResizeObserver loop/i, /Non-Error promise rejection captured/i, /Load failed/i];

function device(): string {
  const ua = navigator.userAgent;
  const model = ua.match(/Android [\d.]+; ([^;)]+)/)?.[1]?.trim();
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : 'Navigateur';
  const installed = matchMedia('(display-mode: standalone)').matches ? ', appli installée' : '';
  return `${model ?? (/(Android)/.test(ua) ? 'Android' : 'Ordinateur')} · ${browser}${installed}`;
}

function write(msg: string, where: string) {
  if (!context) {
    if (waiting.length < 5) waiting.push({ msg, where });
    return;
  }
  addDoc(collection(db, 'families', context.fid, 'erreurs'), {
    at: serverTimestamp(),
    msg: msg.slice(0, 500),
    where: where.slice(0, 120),
    who: context.who,
    device: device(),
    version: __APP_VERSION__,
  }).catch(() => {});
}

export function logError(error: unknown, where = ''): void {
  const msg = error instanceof Error ? `${error.name === 'Error' ? '' : `${error.name} : `}${error.message}` : String(error);
  if (!msg || IGNORED.some((re) => re.test(msg))) return;
  const key = `${where}|${msg}`;
  if (sent.has(key) || sent.size >= MAX_PER_SESSION) return;
  sent.add(key);
  console.error(where, error);
  write(msg, where);
}

/** Famille et prénom connus : les erreurs survenues avant sont envoyées. */
export function setLogContext(fid: string, who: string) {
  context = { fid, who };
  waiting.splice(0).forEach((e) => write(e.msg, e.where));
}

let installed = false;

/** Erreurs non rattrapées, promesses rejetées et écritures refusées par le serveur. */
export function installErrorLog() {
  if (installed) return;
  installed = true;
  window.addEventListener('error', (e) => logError(e.error ?? e.message, `page ${location.hash || location.pathname}`));
  window.addEventListener('unhandledrejection', (e) => logError(e.reason, 'promesse'));
  onWriteError((message) => logError(message, 'écriture refusée'));
}
