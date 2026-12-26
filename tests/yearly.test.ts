import { describe, expect, it } from 'vitest';
import { allActivities, earnsStar } from '../src/lib/activities';
import { memberProgress } from '../src/lib/stars';
import type { AgendaItem, Member } from '../src/lib/types';
import { outingsDone, outingsOf, yearlyDefs } from '../src/lib/yearly';

const item = (date: string, kind: AgendaItem['kind'], more: Partial<AgendaItem> = {}): AgendaItem => ({
  id: `${date}-${kind}`,
  week: '2026-W20',
  date,
  slot: 'aprem',
  kind,
  ...more,
});
const cfg = { activityTypes: { m1: { id: 'm1', label: 'Musée', color: 1, yearly: true }, p1: { id: 'p1', label: 'Piscine', color: 2 } } };

describe('sorties de l’année', () => {
  it('propose les trois sorties de base et celles créées par la famille', () => {
    expect(yearlyDefs(cfg).map((d) => d.label)).toEqual(['Ballet ou spectacle', 'Zoo', 'Parc d’attractions', 'Musée']);
    expect(yearlyDefs({ activityOverrides: { zoo: { hidden: true } } }).map((d) => d.kind)).toEqual(['show', 'park']);
    expect(allActivities({}).some((d) => d.label === 'Soirée sans écran' && !d.yearly)).toBe(true);
  });

  it('compte une sortie une seule fois, dans son année, seulement si elle est faite', () => {
    const list = outingsOf(
      yearlyDefs(cfg),
      [
        item('2026-04-12', 'zoo', { done: true }),
        item('2026-08-02', 'zoo', { done: true, id: 'z2' }),
        item('2025-06-01', 'park', { done: true }),
        item('2027-02-10', 'show'),
        item('2026-03-01', 'custom', { activityId: 'm1', done: true }),
        item('2026-03-02', 'custom', { activityId: 'p1', done: true }),
      ],
      2026,
      '2026-12-26',
    );
    const by = Object.fromEntries(list.map((o) => [o.def.label, o]));
    expect(outingsDone(list)).toBe(2);
    expect(by['Zoo'].done).toEqual(['2026-04-12', '2026-08-02']);
    expect(by['Parc d’attractions'].done).toEqual([]);
    expect(by['Ballet ou spectacle'].planned).toBe('2027-02-10');
    expect(by['Musée'].done).toHaveLength(1);
  });

  it('repart à zéro l’année suivante', () => {
    const list = outingsOf(yearlyDefs({}), [item('2026-04-12', 'zoo', { done: true })], 2027, '2027-01-01');
    expect(outingsDone(list)).toBe(0);
  });

  it('ne change pas les étoiles de la semaine, mais se fête quand on la coche', () => {
    const papa: Member = { id: 'p', name: 'Papa', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 1, date: 1 } };
    expect(memberProgress(papa, [item('2026-05-12', 'zoo', { done: true })])).toMatchObject({ stars: 0, maxStars: 4 });
    expect(earnsStar({ kind: 'zoo' }, {})).toBe(true);
    expect(earnsStar({ kind: 'custom', activityId: 'm1' }, cfg)).toBe(true);
    expect(earnsStar({ kind: 'walk' }, {})).toBe(false);
  });
});
