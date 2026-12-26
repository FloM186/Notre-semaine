import type { ActivityKind, ActivityOverride, ActivityType, AgendaItem, Frequency, Recipe } from './types';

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
  /** Activité de base masquée par la famille. */
  hidden?: boolean;
  /** « Sortie de l'année » : à faire au moins une fois par an, comptée à part des étoiles de la semaine. */
  yearly?: boolean;
  /** Sortie de l'année : nombre de fois à atteindre dans l'année. */
  goal?: number;
}

export const ACTIVITIES: ActivityDef[] = [
  { kind: 'sport', label: 'Sport', soft: '#d3e1ee', strong: '#3f6f9e', needsMember: true },
  { kind: 'stretch', label: 'Étirements', soft: '#e6dcee', strong: '#7a5a9c', needsMember: true },
  { kind: 'date', label: 'Date ❤️', soft: '#f2d3d6', strong: '#a84a5c', needsMember: false },
  { kind: 'walk', label: 'Balade', soft: '#d7e5d3', strong: '#4f7d4b', needsMember: false },
  { kind: 'family', label: 'Activité famille', soft: '#f3dcc2', strong: '#a5622c', needsMember: false },
  { kind: 'hobby', label: 'Soirée sans écran', soft: '#dbe0f1', strong: '#4f5fa3', needsMember: false },
  { kind: 'batch', label: 'Batch cooking', soft: '#efe2b5', strong: '#86691a', needsMember: false },
  { kind: 'task', label: 'Tâche', soft: '#ece4da', strong: '#6f635b', needsMember: false },
  { kind: 'show', label: 'Ballet ou spectacle', soft: '#f0d8ea', strong: '#974a83', needsMember: false, yearly: true },
  { kind: 'zoo', label: 'Zoo', soft: '#dfe6c8', strong: '#66752b', needsMember: false, yearly: true },
  { kind: 'park', label: 'Parc d’attractions', soft: '#cfe6ee', strong: '#2c7288', needsMember: false, yearly: true },
  { kind: 'holiday', label: 'Vacances avec toute la famille', soft: '#f7ddb0', strong: '#8a5a10', needsMember: false, yearly: true },
  { kind: 'sea', label: 'Voir la mer', soft: '#cfdff5', strong: '#2b5fa8', needsMember: false, yearly: true, goal: 5 },
];

/** Couleurs proposées pour les activités créées par la famille. */
export const CUSTOM_COLORS: Array<{ soft: string; strong: string }> = [
  { soft: '#d3e7e6', strong: '#2f7471' },
  { soft: '#f6d9cb', strong: '#b5532f' },
  { soft: '#e4dcef', strong: '#6c55a3' },
  { soft: '#e1e8cc', strong: '#5f7a26' },
  { soft: '#f3d6e2', strong: '#a3436f' },
  { soft: '#efe2d0', strong: '#85603a' },
];

const BY_KIND = new Map(ACTIVITIES.map((a) => [a.kind, a]));

/** Réglages d'activités de la famille (le document famille convient tel quel). */
export type ActivityConfig =
  | { activityTypes?: Record<string, ActivityType>; activityOverrides?: Record<string, ActivityOverride> }
  | undefined;

export function customDef(t: ActivityType): ActivityDef {
  const c = CUSTOM_COLORS[t.color % CUSTOM_COLORS.length] ?? CUSTOM_COLORS[0];
  return { kind: 'custom', label: t.label, soft: c.soft, strong: c.strong, needsMember: false, activityId: t.id, yearly: Boolean(t.yearly), goal: t.yearlyGoal };
}

/** Activité de base avec le nom, la couleur et l'état choisis par la famille. */
export function builtinDef(base: ActivityDef, o?: ActivityOverride): ActivityDef {
  if (!o) return base;
  const c = o.color !== undefined ? CUSTOM_COLORS[o.color % CUSTOM_COLORS.length] : undefined;
  return { ...base, label: o.label?.trim() || base.label, soft: c?.soft ?? base.soft, strong: c?.strong ?? base.strong, hidden: Boolean(o.hidden), goal: o.yearlyGoal ?? base.goal };
}

/** Activités proposées dans un créneau : celles de base, puis celles de la famille. */
export function allActivities(cfg: ActivityConfig, includeHidden = false): ActivityDef[] {
  const builtins = ACTIVITIES.map((a) => builtinDef(a, cfg?.activityOverrides?.[a.kind])).filter((a) => includeHidden || !a.hidden);
  const custom = Object.values(cfg?.activityTypes ?? {})
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
    .map(customDef);
  return [...builtins, ...custom];
}

/** Définition d'un élément d'agenda (couleurs, libellé de base), activités personnalisées comprises. */
export function activityDef(kind: string, cfg?: ActivityConfig, item?: Pick<AgendaItem, 'activityId' | 'label'>): ActivityDef | undefined {
  if (kind === 'custom') {
    const t = item?.activityId ? cfg?.activityTypes?.[item.activityId] : undefined;
    if (t) return customDef(t);
    return { kind: 'custom', label: item?.label ?? 'Activité', soft: '#ece4da', strong: '#6f635b', needsMember: false };
  }
  const base = BY_KIND.get(kind as ActivityKind);
  return base ? builtinDef(base, cfg?.activityOverrides?.[kind]) : undefined;
}

/** Activités fêtées par une étoile quand on les coche : objectifs de la semaine et sorties de l'année. */
export function earnsStar(item: Pick<AgendaItem, 'kind' | 'activityId' | 'label'>, cfg?: ActivityConfig): boolean {
  return ['sport', 'stretch', 'date', 'walk'].includes(item.kind) || Boolean(activityDef(item.kind, cfg, item)?.yearly);
}

/** Libellé court d'un élément d'agenda hors repas : « Sport · Papa », « Balade », « Dentiste · Maman ». */
export function activityLabel(
  item: Pick<AgendaItem, 'kind' | 'text' | 'activityId' | 'label'>,
  who?: string,
  cfg?: ActivityConfig,
): string {
  const base = item.kind === 'task' ? item.text || 'Tâche' : activityDef(item.kind, cfg, item)?.label ?? 'Activité';
  return who ? `${base} · ${who}` : base;
}

/* ------------------------------------------------------------------ */
/* Recettes : fréquence et étiquettes                                  */
/* ------------------------------------------------------------------ */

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
