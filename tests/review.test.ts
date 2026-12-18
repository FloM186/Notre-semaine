import { describe, expect, it } from 'vitest';
import { recapIsEmpty, reviewYear, weekRecap, yearReview } from '../src/lib/review';
import type { AgendaItem, Member } from '../src/lib/types';

const papa: Member = { id: 'p', name: 'Papa', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 0, date: 0 } };
const maman: Member = { id: 'm', name: 'Maman', color: '#111', uid: 'm', quotas: { sport: 1, stretch: 0, date: 1 } };
let n = 0;
const it_ = (week: string, kind: AgendaItem['kind'], memberId?: string, done = true): AgendaItem => ({
  id: `a${++n}`,
  week,
  date: '2026-01-01',
  slot: 'soir',
  kind,
  memberId,
  done,
});

describe('bilan de la semaine', () => {
  it('étoiles par personne, repas placés, activités faites', () => {
    const r = weekRecap([papa, maman], [it_('2026-W50', 'sport', 'p'), it_('2026-W50', 'sport', 'p'), it_('2026-W50', 'meal'), it_('2026-W50', 'date'), it_('2026-W50', 'task', undefined, false)]);
    expect(r.people.map((p) => [p.member.name, p.stars, p.maxStars, p.perfect])).toEqual([
      ['Papa', 2, 2, true],
      ['Maman', 1, 2, false],
    ]);
    expect([r.stars, r.maxStars, r.meals, r.done]).toEqual([3, 4, 1, 3]);
    expect(recapIsEmpty(weekRecap([papa], []))).toBe(true);
  });
});

describe('bilan de l’année', () => {
  it('additionne les semaines de l’année et classe les recettes', () => {
    const agenda = [
      it_('2026-W10', 'sport', 'p'),
      it_('2026-W10', 'sport', 'p'),
      it_('2026-W10', 'sport', 'm'),
      it_('2026-W10', 'date'),
      it_('2026-W11', 'sport', 'p'),
      it_('2026-W11', 'meal'),
      it_('2025-W52', 'sport', 'p'),
    ];
    const menu = [
      { week: '2026-W10', recipeName: 'Curry' },
      { week: '2026-W11', recipeName: 'Curry' },
      { week: '2026-W11', recipeName: 'Quiche' },
      { week: '2025-W40', recipeName: 'Tarte' },
    ];
    const y = yearReview(2026, [papa, maman], agenda, menu);
    const p = y.people.find((x) => x.member.id === 'p')!;
    expect([p.sport, p.stars, p.perfectWeeks]).toEqual([3, 3, 1]);
    expect(y.familyPerfectWeeks).toBe(1);
    expect(y.topRecipes).toEqual([
      { name: 'Curry', count: 2 },
      { name: 'Quiche', count: 1 },
    ]);
    expect([y.meals, y.activeWeeks]).toEqual([1, 2]);
  });

  it('se montre du 15 décembre au 15 janvier', () => {
    expect(reviewYear(new Date(2026, 11, 18))).toBe(2026);
    expect(reviewYear(new Date(2027, 0, 10))).toBe(2026);
    expect(reviewYear(new Date(2026, 11, 14))).toBeNull();
    expect(reviewYear(new Date(2027, 0, 16))).toBeNull();
  });
});
