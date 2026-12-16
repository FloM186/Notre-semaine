import { GROCERIES } from './groceries';
import { normalizeName, parseIngredient } from './ingredients';

/** Ce que la famille ajoute à la main : combien de fois, et quand pour la dernière fois. */
export interface HistoryEntry {
  name: string;
  n: number;
  last?: number;
}

export interface Suggestion {
  name: string;
  /** Déjà ajouté par la famille (historique ou recettes). */
  known: boolean;
}

const CORPUS = Object.values(GROCERIES)
  .flat()
  .map((name) => ({ name, norm: normalizeName(name) }));

/** « 2 L lait » → « lait » : on cherche sur le nom, pas sur la quantité. */
function nameOf(query: string): string {
  const t = query.trim();
  if (/^\d|^[½¼¾]/.test(t)) return parseIngredient(t)?.name ?? t;
  return t;
}

/** 0 : le nom commence par la saisie ; 1 : un de ses mots commence par la saisie ; -1 : aucun rapport. */
function score(norm: string, q: string): number {
  if (norm.startsWith(q)) return 0;
  if (` ${norm}`.includes(` ${q}`)) return 1;
  return -1;
}

/**
 * Suggestions pendant la saisie : produits déjà achetés par la famille d'abord,
 * puis produits courants. Ceux déjà sur la liste (non cochés) sont écartés.
 */
export function suggestItems(
  query: string,
  { history = {}, extra = [], exclude = new Set<string>(), limit = 6 }: { history?: Record<string, HistoryEntry>; extra?: string[]; exclude?: Set<string>; limit?: number },
): Suggestion[] {
  const q = normalizeName(nameOf(query));
  if (!q) return [];
  const seen = new Map<string, { name: string; known: boolean; n: number; s: number }>();
  const consider = (name: string, known: boolean, n: number) => {
    const norm = normalizeName(name);
    if (!norm || exclude.has(norm)) return;
    const s = score(norm, q);
    if (s < 0) return;
    const prev = seen.get(norm);
    if (!prev || (known && !prev.known) || n > prev.n) seen.set(norm, { name: prev?.known && !known ? prev.name : name, known: known || Boolean(prev?.known), n: Math.max(n, prev?.n ?? 0), s });
  };
  Object.values(history).forEach((h) => consider(h.name, true, h.n ?? 1));
  extra.forEach((name) => consider(name, true, 0));
  CORPUS.forEach((c) => consider(c.name, false, 0));
  return [...seen.values()]
    .sort((a, b) => a.s - b.s || Number(b.known) - Number(a.known) || b.n - a.n || a.name.length - b.name.length || a.name.localeCompare(b.name, 'fr'))
    .slice(0, limit)
    .map(({ name, known }) => ({ name, known }));
}

/** Articles les plus souvent ajoutés, pour les rajouter d'un geste quand le champ est vide. */
export function frequentItems(history: Record<string, HistoryEntry>, exclude: Set<string>, limit = 8): Suggestion[] {
  return Object.entries(history)
    .filter(([norm]) => !exclude.has(norm))
    .sort(([, a], [, b]) => (b.n ?? 0) - (a.n ?? 0) || (b.last ?? 0) - (a.last ?? 0))
    .slice(0, limit)
    .map(([, h]) => ({ name: h.name, known: true }));
}
