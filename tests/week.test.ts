import { describe, expect, it } from 'vitest';
import { memberProgress } from '../src/lib/stars';
import type { AgendaItem, Member } from '../src/lib/types';
import { shiftWeek, weekDays, weekIdOf, weekRangeLabel } from '../src/lib/week';

describe('semaines ISO', () => {
  it('calcule la semaine', () => {
    expect(weekIdOf(new Date(2026, 11, 6))).toBe('2026-W49'); // dimanche
    expect(weekIdOf(new Date(2026, 11, 7))).toBe('2026-W50'); // lundi
    expect(weekIdOf(new Date(2027, 0, 1))).toBe('2026-W53');
    expect(weekIdOf(new Date(2025, 11, 29))).toBe('2026-W01');
  });

  it('liste les jours', () => {
    const days = weekDays('2026-W50');
    expect(days[0].key).toBe('2026-12-07');
    expect(days[6].key).toBe('2026-12-13');
    expect(days[0].short).toBe('Lun');
  });

  it('navigue entre semaines et années', () => {
    expect(shiftWeek('2026-W50', 1)).toBe('2026-W51');
    expect(shiftWeek('2026-W53', 1)).toBe('2027-W01');
    expect(shiftWeek('2027-W01', -1)).toBe('2026-W53');
  });

  it('affiche la période', () => {
    expect(weekRangeLabel('2026-W50')).toBe('7 – 13 déc.');
    expect(weekRangeLabel('2026-W53')).toBe('28 déc. – 3 janv.');
  });
});

describe('étoiles', () => {
  const member: Member = { id: 'a', name: 'A', color: '#000', quotas: { sport: 2, stretch: 1 } };
  const item = (kind: AgendaItem['kind'], done: boolean): AgendaItem => ({
    id: Math.random().toString(),
    week: '2026-W50',
    date: '2026-12-07',
    slot: 'matin',
    kind,
    memberId: 'a',
    done,
  });

  it('compte un date « pour tout le monde » pour chacun, et l’objectif date par défaut d’un compte', () => {
    const parent: Member = { id: 'p', name: 'P', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 1 } };
    const date: AgendaItem = { id: 'd', week: '2026-W50', date: '2026-12-12', slot: 'soir', kind: 'date', done: true };
    const p = memberProgress(parent, [date]);
    expect(p.quotas.date).toBe(1);
    expect(p.dateDone).toBe(1);
    expect(p.stars).toBe(1);
    expect(p.maxStars).toBe(4);
    expect(memberProgress(member, [date]).maxStars).toBe(3);
  });

  it('balade : un objectif par défaut pour chaque compte, à partir de la semaine 52 de 2026', () => {
    const parent: Member = { id: 'p', name: 'P', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 1 } };
    const walk = (week: string): AgendaItem => ({ id: 'w', week, date: '2026-12-26', slot: 'aprem', kind: 'walk', done: true });
    expect(memberProgress(parent, [walk('2026-W52')])).toMatchObject({ walkDone: 1, stars: 1, maxStars: 5 });
    // Avant : les totaux ne changent pas (une semaine parfaite le reste).
    expect(memberProgress(parent, [walk('2026-W51')])).toMatchObject({ stars: 0, maxStars: 4 });
    // Enfant : pas d'objectif par défaut ; réglage explicite respecté.
    expect(memberProgress(member, [walk('2026-W52')]).maxStars).toBe(3);
    expect(memberProgress({ ...parent, quotas: { ...parent.quotas, walk: 0 } }, [walk('2026-W52')]).maxStars).toBe(4);
  });

  it('compte les séances faites, plafonnées au quota', () => {
    const p = memberProgress(member, [item('sport', true), item('sport', true), item('sport', true), item('stretch', false)]);
    expect(p.stars).toBe(2);
    expect(p.maxStars).toBe(3);
    expect(p.stretchPlanned).toBe(1);
  });
});
