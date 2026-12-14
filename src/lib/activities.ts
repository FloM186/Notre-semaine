import type { ActivityKind, AgendaItem, Frequency } from './types';

export interface ActivityDef {
  kind: ActivityKind;
  label: string;
  /** Fond des pastilles dans l'agenda. */
  soft: string;
  /** Couleur pleine (points, barres). */
  strong: string;
  /** La personne est obligatoire (objectifs de sport). */
  needsMember: boolean;
}

export const ACTIVITIES: ActivityDef[] = [
  { kind: 'sport', label: 'Sport', soft: '#cfe3f7', strong: '#3b7fc4', needsMember: true },
  { kind: 'stretch', label: 'Étirements', soft: '#e4daf3', strong: '#8360c3', needsMember: true },
  { kind: 'date', label: 'Date', soft: '#f8d7e0', strong: '#c2416b', needsMember: false },
  { kind: 'walk', label: 'Balade', soft: '#d6eddc', strong: '#2e7d5b', needsMember: false },
  { kind: 'family', label: 'Activité famille', soft: '#fbe3c4', strong: '#b4651a', needsMember: false },
  { kind: 'batch', label: 'Batch cooking', soft: '#f3e8b8', strong: '#8a6d0b', needsMember: false },
  { kind: 'task', label: 'Tâche', soft: '#ecebe6', strong: '#6b726e', needsMember: false },
];

const BY_KIND = new Map(ACTIVITIES.map((a) => [a.kind, a]));

export function activityDef(kind: string): ActivityDef | undefined {
  return BY_KIND.get(kind as ActivityKind);
}

/** Libellé court d'un élément d'agenda hors repas : « Sport · Papa », « Balade », « Dentiste · Maman ». */
export function activityLabel(item: Pick<AgendaItem, 'kind' | 'text'>, who?: string): string {
  const base = item.kind === 'task' ? item.text || 'Tâche' : activityDef(item.kind)?.label ?? 'Activité';
  return who ? `${base} · ${who}` : base;
}

export const FREQUENCIES: Array<{ id: Frequency; label: string; plural: string }> = [
  { id: 'favori', label: 'Favori', plural: 'Favoris' },
  { id: 'regulier', label: 'Régulier', plural: 'Réguliers' },
  { id: 'occasionnel', label: 'Occasionnel', plural: 'Occasionnels' },
];

export function frequencyOf(r: { frequency?: Frequency }): Frequency {
  return r.frequency ?? 'regulier';
}

export function frequencyLabel(f: Frequency): string {
  return FREQUENCIES.find((x) => x.id === f)?.label ?? 'Régulier';
}

/** Ordre d'affichage : position choisie à la main, puis nom. */
export function compareRecipes(a: { order?: number; name: string }, b: { order?: number; name: string }): number {
  const oa = a.order ?? Number.MAX_SAFE_INTEGER;
  const ob = b.order ?? Number.MAX_SAFE_INTEGER;
  return oa - ob || a.name.localeCompare(b.name, 'fr');
}
