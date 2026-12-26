import { allActivities, type ActivityConfig, type ActivityDef } from './activities';
import type { AgendaItem } from './types';

/** « Sorties de l'année » : les activités à faire une ou plusieurs fois par an (ballet, zoo, mer…). */
export function yearlyDefs(cfg: ActivityConfig): ActivityDef[] {
  return allActivities(cfg).filter((d) => d.yearly);
}

export interface Outing {
  def: ActivityDef;
  /** Nombre de fois à atteindre dans l'année (1 pour le zoo, 5 pour la mer…). */
  goal: number;
  /** Toutes les fois, faites ou prévues, qui comptent pour cette année ou sont à venir, par date. */
  items: AgendaItem[];
  /** Dates où elle a été faite cette année. */
  done: string[];
  /** Prochaine date prévue (même l'an prochain). */
  planned?: string;
}

const matches = (def: ActivityDef, i: AgendaItem) => (def.activityId ? i.activityId === def.activityId : i.kind === def.kind);

/**
 * État de chaque sortie pour une année civile. Une sortie compte pour toute la famille,
 * dans la limite de son objectif : refaire le zoo ne remplace pas une journée à la mer.
 */
export function outingsOf(defs: ActivityDef[], items: AgendaItem[], year: number, today: string): Outing[] {
  const inYear = (date: string) => date.startsWith(`${year}-`);
  return defs.map((def) => {
    const own = items
      .filter((i) => matches(def, i) && (inYear(i.date) || (!i.done && i.date >= today)))
      .sort((a, b) => a.date.localeCompare(b.date));
    return {
      def,
      goal: Math.max(1, def.goal ?? 1),
      items: own,
      done: own.filter((i) => i.done && inYear(i.date)).map((i) => i.date),
      planned: own.find((i) => !i.done && i.date >= today)?.date,
    };
  });
}

/** Sorties faites, chacune comptée jusqu'à son objectif, et total à atteindre. */
export function outingsDone(list: Outing[]): number {
  return list.reduce((n, o) => n + Math.min(o.done.length, o.goal), 0);
}

export function outingsGoal(list: Outing[]): number {
  return list.reduce((n, o) => n + o.goal, 0);
}
