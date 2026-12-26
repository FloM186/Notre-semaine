import type { ActivityDef } from './activities';
import { memberProgress } from './stars';
import type { AgendaItem, Member, MenuEntry } from './types';
import { outingsOf } from './yearly';

/* ------------------------------------------------------------------ */
/* Bilan de la semaine dernière                                        */
/* ------------------------------------------------------------------ */

export interface WeekRecap {
  people: Array<{ member: Member; stars: number; maxStars: number; perfect: boolean }>;
  stars: number;
  maxStars: number;
  /** Repas placés dans l'agenda. */
  meals: number;
  /** Activités cochées « fait » (hors repas). */
  done: number;
}

export function weekRecap(members: Member[], items: AgendaItem[]): WeekRecap {
  const people = members
    .map((m) => {
      const p = memberProgress(m, items);
      return { member: m, stars: p.stars, maxStars: p.maxStars, perfect: p.maxStars > 0 && p.stars === p.maxStars };
    })
    .filter((p) => p.maxStars > 0);
  return {
    people,
    stars: people.reduce((a, p) => a + p.stars, 0),
    maxStars: people.reduce((a, p) => a + p.maxStars, 0),
    meals: items.filter((i) => i.kind === 'meal').length,
    done: items.filter((i) => i.kind !== 'meal' && i.done).length,
  };
}

/** Rien à raconter (semaine vide) : pas de carte. */
export function recapIsEmpty(r: WeekRecap): boolean {
  return r.stars === 0 && r.meals === 0 && r.done === 0;
}

/* ------------------------------------------------------------------ */
/* Bilan de l'année                                                    */
/* ------------------------------------------------------------------ */

export interface YearReview {
  year: number;
  people: Array<{ member: Member; sport: number; stretch: number; date: number; walk: number; stars: number; perfectWeeks: number }>;
  stars: number;
  /** Semaines où toute la famille a atteint ses objectifs. */
  familyPerfectWeeks: number;
  meals: number;
  /** Semaines avec au moins un repas placé ou une activité faite. */
  activeWeeks: number;
  topRecipes: Array<{ name: string; count: number }>;
  /** Sorties de l'année faites (ballet, zoo…). */
  outings: Array<{ label: string; count: number }>;
}

export function yearReview(year: number, members: Member[], agenda: AgendaItem[], menu: Pick<MenuEntry, 'week' | 'recipeName'>[], yearly: ActivityDef[] = []): YearReview {
  const inYear = (w: string) => w.startsWith(`${year}-W`);
  const items = agenda.filter((i) => inYear(i.week));
  const byWeek = new Map<string, AgendaItem[]>();
  items.forEach((i) => byWeek.set(i.week, [...(byWeek.get(i.week) ?? []), i]));

  const people = members
    .map((member) => {
      let sport = 0;
      let stretch = 0;
      let date = 0;
      let walk = 0;
      let stars = 0;
      let perfectWeeks = 0;
      for (const list of byWeek.values()) {
        const p = memberProgress(member, list);
        sport += p.sportDone;
        stretch += p.stretchDone;
        date += p.dateDone;
        walk += p.walkDone;
        stars += p.stars;
        if (p.maxStars > 0 && p.stars === p.maxStars) perfectWeeks++;
      }
      return { member, sport, stretch, date, walk, stars, perfectWeeks };
    })
    .filter((p) => p.sport + p.stretch + p.date + p.walk + p.stars > 0);

  let familyPerfectWeeks = 0;
  for (const list of byWeek.values()) {
    const ps = members.map((m) => memberProgress(m, list)).filter((p) => p.maxStars > 0);
    if (ps.length && ps.every((p) => p.stars === p.maxStars)) familyPerfectWeeks++;
  }

  const counts = new Map<string, number>();
  menu.filter((e) => inYear(e.week)).forEach((e) => counts.set(e.recipeName, (counts.get(e.recipeName) ?? 0) + 1));
  const topRecipes = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'))
    .slice(0, 3);

  const activeWeeks = [...byWeek.values()].filter((list) => list.some((i) => i.kind === 'meal' || i.done)).length;

  return {
    year,
    people,
    stars: people.reduce((a, p) => a + p.stars, 0),
    familyPerfectWeeks,
    meals: items.filter((i) => i.kind === 'meal').length,
    activeWeeks,
    topRecipes,
    outings: outingsOf(yearly, agenda, year, `${year}-12-31`)
      .filter((o) => o.done.length)
      .map((o) => ({ label: o.def.label, count: o.done.length })),
  };
}

/** Le bilan de l'année se montre du 15 décembre au 15 janvier (pour l'année qui se termine). */
export function reviewYear(now = new Date()): number | null {
  const m = now.getMonth();
  const d = now.getDate();
  if (m === 11 && d >= 15) return now.getFullYear();
  if (m === 0 && d <= 15) return now.getFullYear() - 1;
  return null;
}
