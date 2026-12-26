import { memberProgress, quotasOf } from './stars';
import type { AgendaItem, Member } from './types';
import { shiftWeek } from './week';

/** Compteurs d'une personne sur les semaines terminées. */
export interface Counters {
  sport: number;
  stretch: number;
  date: number;
  /** Balades faites (absent dans les anciens résumés). */
  walk?: number;
  /** Petites tâches faites (absent dans les anciens résumés). */
  tasks?: number;
  /** Semaines où tous les objectifs ont été atteints. */
  perfect: number;
  /** Semaines parfaites d'affilée en cours, et meilleure série. */
  streak: number;
  best: number;
}

/**
 * Résumé gardé dans families/{id}/meta/badges : on n'y relit que les semaines
 * terminées depuis la dernière fois (pas tout l'historique à chaque ouverture).
 */
export interface BadgeSummary {
  /** Format du résumé : un résumé plus ancien est recalculé une fois. */
  version?: number;
  /** Dernière semaine terminée prise en compte. */
  through: string | null;
  /** Étoiles de chacun, semaine par semaine (pour le graphique, sans relire l'agenda). */
  weeks?: Record<string, Record<string, number>>;
  members: Record<string, Counters>;
  /** Semaines parfaites pour toute la famille. */
  family: number;
  /** Badges déjà obtenus : personne → badge → semaine d'obtention. */
  earned: Record<string, Record<string, string>>;
}

export const EMPTY_COUNTERS: Counters = { sport: 0, stretch: 0, date: 0, perfect: 0, streak: 0, best: 0 };

export const SUMMARY_VERSION = 2;
/** Semaines gardées pour le graphique (6 mois affichés au plus). */
const KEEP_WEEKS = 60;

export function emptySummary(): BadgeSummary {
  return { version: SUMMARY_VERSION, through: null, members: {}, family: 0, earned: {}, weeks: {} };
}

interface WeekResult {
  sport: number;
  stretch: number;
  date: number;
  walk: number;
  tasks: number;
  /** null : pas d'objectif cette semaine-là. */
  perfect: boolean | null;
}

function weekResult(member: Member, items: AgendaItem[]): WeekResult {
  const p = memberProgress(member, items);
  return {
    sport: p.sportDone,
    stretch: p.stretchDone,
    date: p.dateDone,
    walk: p.walkDone,
    tasks: p.tasksDone,
    perfect: p.maxStars > 0 ? p.stars === p.maxStars : null,
  };
}

function addWeek(c: Counters, w: WeekResult): Counters {
  const next = { ...c, sport: c.sport + w.sport, stretch: c.stretch + w.stretch, date: c.date + w.date, walk: (c.walk ?? 0) + w.walk, tasks: (c.tasks ?? 0) + w.tasks };
  if (w.perfect === true) {
    next.perfect += 1;
    next.streak += 1;
    next.best = Math.max(next.best, next.streak);
  } else if (w.perfect === false) next.streak = 0;
  return next;
}

function familyPerfect(members: Member[], items: AgendaItem[]): boolean {
  const results = members.map((m) => weekResult(m, items).perfect).filter((x) => x !== null);
  return results.length > 0 && results.every(Boolean);
}

/** Semaines de `from` à `to` incluses (identifiants ISO « 2026-W51 »). */
export function weekRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let w = from; w <= to && out.length < 520; w = shiftWeek(w, 1)) out.push(w);
  return out;
}

/**
 * Ajoute au résumé les semaines terminées (jusqu'à `lastClosed` inclus).
 * `items` : les éléments d'agenda de ces semaines. Sans historique, on part de la plus ancienne semaine trouvée.
 */
export function foldWeeks(summary: BadgeSummary, members: Member[], items: AgendaItem[], lastClosed: string): BadgeSummary {
  const start = summary.through ? shiftWeek(summary.through, 1) : items.reduce<string | null>((min, i) => (!min || i.week < min ? i.week : min), null);
  if (!start || start > lastClosed) return { ...summary, through: summary.through ?? lastClosed };
  const byWeek = new Map<string, AgendaItem[]>();
  items.forEach((i) => byWeek.set(i.week, [...(byWeek.get(i.week) ?? []), i]));
  const next: BadgeSummary = { ...summary, members: { ...summary.members }, weeks: { ...summary.weeks }, through: lastClosed };
  for (const w of weekRange(start, lastClosed)) {
    const list = byWeek.get(w) ?? [];
    const stars: Record<string, number> = {};
    for (const m of members) {
      next.members[m.id] = addWeek(next.members[m.id] ?? EMPTY_COUNTERS, weekResult(m, list));
      stars[m.id] = memberProgress(m, list).stars;
    }
    next.weeks![w] = stars;
    if (familyPerfect(members, list)) next.family += 1;
  }
  const keep = Object.keys(next.weeks!).sort().slice(-KEEP_WEEKS);
  next.weeks = Object.fromEntries(keep.map((w) => [w, next.weeks![w]]));
  return next;
}

/**
 * Compteurs à jour : le résumé, plus les semaines récentes encore lues en direct
 * (la semaine dernière, qu'on complète souvent le lundi, et la semaine en cours).
 */
export function liveCounters(summary: BadgeSummary, member: Member, recent: AgendaItem[][]): Counters {
  return recent.reduce((c, items, i) => {
    const w = weekResult(member, items);
    // La semaine en cours n'est pas finie : pas encore parfaite ne casse pas la série.
    if (i === recent.length - 1 && w.perfect === false) w.perfect = null;
    return addWeek(c, w);
  }, summary.members[member.id] ?? EMPTY_COUNTERS);
}

export function liveFamily(summary: BadgeSummary, members: Member[], recent: AgendaItem[][]): number {
  return summary.family + recent.filter((items) => familyPerfect(members, items)).length;
}

/* ------------------------------------------------------------------ */
/* Catalogue des badges                                                */
/* ------------------------------------------------------------------ */

export interface BadgeDef {
  id: string;
  label: string;
  /** Petit dessin du badge. */
  icon: 'star' | 'crown' | 'flame' | 'run' | 'leaf' | 'heart' | 'trophy' | 'broom';
  goal: number;
  value: (c: Counters) => number;
  /** Ne concerne que les personnes qui ont cet objectif (ou l'ont déjà pratiqué). */
  kind?: 'sport' | 'stretch' | 'date' | 'walk' | 'tasks';
}

export const BADGES: BadgeDef[] = [
  { id: 'etoile-1', label: 'Première étoile', icon: 'star', goal: 1, value: (c) => c.sport + c.stretch + c.date + (c.walk ?? 0) + (c.tasks ?? 0) },
  { id: 'parfaite-1', label: 'Semaine parfaite', icon: 'crown', goal: 1, value: (c) => c.perfect },
  { id: 'serie-3', label: '3 semaines parfaites d’affilée', icon: 'flame', goal: 3, value: (c) => c.best },
  { id: 'sport-10', label: '10 séances de sport', icon: 'run', goal: 10, value: (c) => c.sport, kind: 'sport' },
  { id: 'etirements-10', label: '10 séances d’étirements', icon: 'leaf', goal: 10, value: (c) => c.stretch, kind: 'stretch' },
  { id: 'date-5', label: '5 dates', icon: 'heart', goal: 5, value: (c) => c.date, kind: 'date' },
  { id: 'balades-10', label: '10 balades', icon: 'leaf', goal: 10, value: (c) => c.walk ?? 0, kind: 'walk' },
  { id: 'taches-10', label: '10 petites tâches', icon: 'broom', goal: 10, value: (c) => c.tasks ?? 0, kind: 'tasks' },
  { id: 'taches-50', label: '50 petites tâches', icon: 'broom', goal: 50, value: (c) => c.tasks ?? 0, kind: 'tasks' },
  { id: 'parfaite-10', label: '10 semaines parfaites', icon: 'trophy', goal: 10, value: (c) => c.perfect },
  { id: 'sport-50', label: '50 séances de sport', icon: 'run', goal: 50, value: (c) => c.sport, kind: 'sport' },
  { id: 'serie-8', label: '2 mois parfaits d’affilée', icon: 'flame', goal: 8, value: (c) => c.best },
];

export const FAMILY_BADGES = [
  { id: 'famille-1', label: 'Semaine parfaite en famille', goal: 1 },
  { id: 'famille-5', label: '5 semaines parfaites en famille', goal: 5 },
];

export interface BadgeState {
  def: BadgeDef;
  value: number;
  earned: boolean;
}

/** Badges qui concernent une personne, obtenus ou en cours. */
export function badgesOf(member: Member, c: Counters, stored: Record<string, string> = {}): BadgeState[] {
  const quota = quotasOf(member);
  const anyQuota = Object.values(quota).some((n) => n > 0);
  return BADGES.filter((b) => (b.kind ? quota[b.kind] > 0 || (c[b.kind] ?? 0) > 0 : anyQuota || b.value(c) > 0)).map((def) => {
    const value = def.value(c);
    return { def, value: Math.min(value, def.goal), earned: Boolean(stored[def.id]) || value >= def.goal };
  });
}

/** Badges atteints mais pas encore enregistrés : à fêter. */
export function newBadges(states: BadgeState[], stored: Record<string, string> = {}): BadgeDef[] {
  return states.filter((s) => s.earned && !stored[s.def.id]).map((s) => s.def);
}
