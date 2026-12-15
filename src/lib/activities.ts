import type { ActivityKind, ActivityType, AgendaItem, Frequency, Recipe } from './types';

export interface ActivityDef {
  kind: ActivityKind;
  label: string;
  /** Fond des pastilles dans l'agenda. */
  soft: string;
  /** Couleur pleine (points, barres). */
  strong: string;
  /** La personne est obligatoire (objectifs de sport). */
  needsMember: boolean;
  /** Identifiant d'un type personnalisé. */
  activityId?: string;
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

/** Couleurs proposées pour les activités créées par la famille. */
export const CUSTOM_COLORS: Array<{ soft: string; strong: string }> = [
  { soft: '#d3ecef', strong: '#1d7f8c' },
  { soft: '#fde0d6', strong: '#c25332' },
  { soft: '#e8e2f8', strong: '#6a54c4' },
  { soft: '#e2efcf', strong: '#5a8a1c' },
  { soft: '#f9dcec', strong: '#b03c7d' },
  { soft: '#f1e6d6', strong: '#8c6237' },
];

const BY_KIND = new Map(ACTIVITIES.map((a) => [a.kind, a]));

export type ActivityTypes = Record<string, ActivityType> | undefined;

export function customDef(t: ActivityType): ActivityDef {
  const c = CUSTOM_COLORS[t.color % CUSTOM_COLORS.length] ?? CUSTOM_COLORS[0];
  return { kind: 'custom', label: t.label, soft: c.soft, strong: c.strong, needsMember: false, activityId: t.id };
}

/** Toutes les activités proposées dans un créneau : celles de base, puis celles de la famille. */
export function allActivities(types: ActivityTypes): ActivityDef[] {
  const custom = Object.values(types ?? {})
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
    .map(customDef);
  return [...ACTIVITIES, ...custom];
}

/** Définition d'un élément d'agenda (couleurs, libellé de base), activités personnalisées comprises. */
export function activityDef(kind: string, types?: ActivityTypes, item?: Pick<AgendaItem, 'activityId' | 'label'>): ActivityDef | undefined {
  if (kind === 'custom') {
    const t = item?.activityId ? types?.[item.activityId] : undefined;
    if (t) return customDef(t);
    return { kind: 'custom', label: item?.label ?? 'Activité', soft: '#ecebe6', strong: '#6b726e', needsMember: false };
  }
  return BY_KIND.get(kind as ActivityKind);
}

/** Libellé court d'un élément d'agenda hors repas : « Sport · Papa », « Balade », « Dentiste · Maman ». */
export function activityLabel(
  item: Pick<AgendaItem, 'kind' | 'text' | 'activityId' | 'label'>,
  who?: string,
  types?: ActivityTypes,
): string {
  const base = item.kind === 'task' ? item.text || 'Tâche' : activityDef(item.kind, types, item)?.label ?? 'Activité';
  return who ? `${base} · ${who}` : base;
}

/* ------------------------------------------------------------------ */
/* Recettes : fréquence et étiquettes                                  */
/* ------------------------------------------------------------------ */

export const FREQUENCIES: Array<{ id: Frequency; label: string; plural: string }> = [
  { id: 'favori', label: 'Favori', plural: 'Favoris' },
  { id: 'regulier', label: 'Récurrent', plural: 'Récurrents' },
  { id: 'occasionnel', label: 'Occasionnel', plural: 'Occasionnels' },
];

export function frequencyOf(r: { frequency?: Frequency }): Frequency {
  return r.frequency ?? 'regulier';
}

export function frequencyLabel(f: Frequency): string {
  return FREQUENCIES.find((x) => x.id === f)?.label ?? 'Récurrent';
}

/** Étiquettes libres d'une recette (les anciennes n'en ont qu'une, dans `tag`). */
export function recipeTags(r: Pick<Recipe, 'tag' | 'tags'>): string[] {
  const list = r.tags ?? (r.tag ? [r.tag] : []);
  return [...new Set(list.map((t) => t.trim()).filter(Boolean))];
}

/** Ordre d'affichage : position choisie à la main, puis nom. */
export function compareRecipes(a: { order?: number; name: string }, b: { order?: number; name: string }): number {
  const oa = a.order ?? Number.MAX_SAFE_INTEGER;
  const ob = b.order ?? Number.MAX_SAFE_INTEGER;
  return oa - ob || a.name.localeCompare(b.name, 'fr');
}
