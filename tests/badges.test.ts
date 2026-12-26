import { describe, expect, it } from 'vitest';
import { badgesOf, emptySummary, foldWeeks, liveCounters, liveFamily, newBadges } from '../src/lib/badges';
import type { AgendaItem, Member } from '../src/lib/types';

const papa: Member = { id: 'p', name: 'Papa', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 0, date: 0, walk: 0 } };
const maman: Member = { id: 'm', name: 'Maman', color: '#111', uid: 'm', quotas: { sport: 1, stretch: 0, date: 0, walk: 0 } };

let n = 0;
const sport = (week: string, memberId: string, done = true): AgendaItem => ({
  id: `a${++n}`,
  week,
  date: '2026-01-01',
  slot: 'matin',
  kind: 'sport',
  memberId,
  done,
});

describe('résumé des badges', () => {
  it('additionne les semaines terminées, avec séries de semaines parfaites', () => {
    const items = [
      sport('2026-W48', 'p'),
      sport('2026-W48', 'p'),
      sport('2026-W48', 'm'),
      // W49 : rien du tout → série coupée
      sport('2026-W50', 'p'),
      sport('2026-W50', 'p'),
      sport('2026-W50', 'p', false),
    ];
    const s = foldWeeks(emptySummary(), [papa, maman], items, '2026-W50');
    expect(s.through).toBe('2026-W50');
    expect(s.members.p).toEqual({ sport: 4, stretch: 0, date: 0, walk: 0, tasks: 0, perfect: 2, streak: 1, best: 1 });
    expect(s.members.m).toEqual({ sport: 1, stretch: 0, date: 0, walk: 0, tasks: 0, perfect: 1, streak: 0, best: 1 });
    expect(s.family).toBe(1);
  });

  it('garde les étoiles de chaque semaine pour le graphique', () => {
    const s = foldWeeks(emptySummary(), [papa, maman], [sport('2026-W49', 'p'), sport('2026-W50', 'm'), sport('2026-W50', 'p', false)], '2026-W50');
    expect(s.weeks).toEqual({ '2026-W49': { p: 1, m: 0 }, '2026-W50': { p: 0, m: 1 } });
    expect(s.version).toBe(2);
  });

  it('ne relit que les semaines suivantes', () => {
    const s1 = foldWeeks(emptySummary(), [papa], [sport('2026-W50', 'p'), sport('2026-W50', 'p')], '2026-W50');
    const s2 = foldWeeks(s1, [papa], [sport('2026-W51', 'p'), sport('2026-W51', 'p')], '2026-W51');
    expect(s2.members.p).toMatchObject({ sport: 4, perfect: 2, streak: 2, best: 2 });
    // Déjà à jour : rien ne bouge.
    expect(foldWeeks(s2, [papa], [], '2026-W51')).toEqual(s2);
  });

  it('sans historique : point de départ à la dernière semaine terminée', () => {
    const s = foldWeeks(emptySummary(), [papa], [], '2026-W50');
    expect(s.through).toBe('2026-W50');
    expect(s.members).toEqual({});
  });

  it('la semaine en cours compte tout de suite', () => {
    const s = foldWeeks(emptySummary(), [papa], [sport('2026-W50', 'p'), sport('2026-W50', 'p')], '2026-W50');
    const live = liveCounters(s, papa, [[], [sport('2026-W52', 'p'), sport('2026-W52', 'p')]]);
    // Semaine dernière vide : la série repart de zéro, puis la semaine en cours compte.
    expect(live).toMatchObject({ sport: 4, perfect: 2, streak: 1, best: 1 });
    expect(liveCounters(s, papa, [[sport('2026-W51', 'p'), sport('2026-W51', 'p')], []])).toMatchObject({ streak: 2, best: 2 });
    expect(liveFamily(s, [papa], [[sport('2026-W51', 'p')], [sport('2026-W52', 'p'), sport('2026-W52', 'p')]])).toBe(2);
  });
});

describe('petites tâches (enfants)', () => {
  const lina: Member = { id: 'k', name: 'Lina', color: '#222', uid: null, quotas: { sport: 0, stretch: 0, date: 0, tasks: 2 } };
  it('comptent pour les étoiles et les badges de l’enfant', () => {
    const task = (memberId: string, done = true): AgendaItem => ({ id: `t${++n}`, week: '2026-W50', date: '2026-12-08', slot: 'soir', kind: 'task', text: 'Ranger', memberId, done });
    const s = foldWeeks(emptySummary(), [lina, papa], [task('k'), task('k'), task('k'), task('p'), task('k', false)], '2026-W50');
    expect(s.members.k).toMatchObject({ tasks: 3, perfect: 1 });
    expect(s.weeks?.['2026-W50']).toEqual({ k: 2, p: 0 });
    const ids = badgesOf(lina, s.members.k).map((b) => b.def.id);
    expect(ids).toContain('taches-10');
    expect(ids).not.toContain('sport-10');
  });
});

describe('badges', () => {
  it('ne montre que les badges utiles à la personne', () => {
    const ids = badgesOf(papa, { sport: 0, stretch: 0, date: 0, perfect: 0, streak: 0, best: 0 }).map((b) => b.def.id);
    expect(ids).toContain('sport-10');
    expect(ids).not.toContain('etirements-10');
    expect(ids).not.toContain('date-5');
  });

  it('repère les badges tout juste gagnés', () => {
    const c = { sport: 10, stretch: 0, date: 0, perfect: 1, streak: 1, best: 1 };
    const states = badgesOf(papa, c, { 'etoile-1': '2026-W40' });
    const fresh = newBadges(states, { 'etoile-1': '2026-W40' }).map((b) => b.id);
    expect(fresh).toEqual(['parfaite-1', 'sport-10']);
    expect(states.find((s) => s.def.id === 'sport-50')).toMatchObject({ value: 10, earned: false });
  });

  it('un badge noté reste gagné même si on décoche ensuite', () => {
    const states = badgesOf(papa, { sport: 0, stretch: 0, date: 0, perfect: 0, streak: 0, best: 0 }, { 'etoile-1': '2026-W40' });
    expect(states.find((s) => s.def.id === 'etoile-1')?.earned).toBe(true);
  });
});
