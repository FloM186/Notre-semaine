import { describe, expect, it } from 'vitest';
import { freeMealSpots } from '../src/screens/Plan';
import { weekDays } from '../src/lib/week';

describe('créneaux proposés pour les repas', () => {
  const days = weekDays('2026-W52'); // lundi 21 au dimanche 27 décembre

  it('les soirs d’abord, puis les midis du week-end, puis ceux de la semaine', () => {
    const spots = freeMealSpots(days, new Set(), '2026-12-01');
    expect(spots.slice(0, 7).every((s) => s.endsWith('|soir'))).toBe(true);
    expect(spots[7]).toBe('2026-12-26|midi');
    expect(spots[8]).toBe('2026-12-27|midi');
    expect(spots[9]).toBe('2026-12-21|midi');
    expect(spots).toHaveLength(14);
  });

  it('saute les créneaux pris et les jours passés', () => {
    const spots = freeMealSpots(days, new Set(['2026-12-24|soir' as const]), '2026-12-23');
    expect(spots.slice(0, 4)).toEqual(['2026-12-23|soir', '2026-12-25|soir', '2026-12-26|soir', '2026-12-27|soir']);
    expect(spots.some((s) => s.startsWith('2026-12-22'))).toBe(false);
  });
});
