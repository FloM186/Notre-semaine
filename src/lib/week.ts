import type { Slot } from './types';

export const SLOTS: Array<{ id: Slot; label: string; short: string }> = [
  { id: 'matin', label: 'Matin', short: 'Matin' },
  { id: 'midi', label: 'Midi', short: 'Midi' },
  { id: 'aprem', label: 'Après-midi', short: 'Aprèm' },
  { id: 'soir', label: 'Soir', short: 'Soir' },
];

const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const DAY_LONG = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const DAY_MS = 86_400_000;

function utc(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d));
}

/** Identifiant ISO de la semaine d'une date locale, ex. « 2026-W50 ». */
export function weekIdOf(date: Date): string {
  const d = utc(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = utc(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function parseWeekId(weekId: string): { year: number; week: number } {
  const m = weekId.match(/^(\d{4})-W(\d{2})$/);
  if (!m) throw new Error(`Semaine invalide : ${weekId}`);
  return { year: Number(m[1]), week: Number(m[2]) };
}

/** Lundi de la semaine (date UTC à minuit). */
function mondayUtc(weekId: string): Date {
  const { year, week } = parseWeekId(weekId);
  const jan4 = utc(year, 0, 4);
  const jan4Day = jan4.getUTCDay() || 7;
  return new Date(jan4.getTime() - (jan4Day - 1) * DAY_MS + (week - 1) * 7 * DAY_MS);
}

export interface WeekDay {
  index: number;
  key: string; // AAAA-MM-JJ
  short: string;
  long: string;
  dayOfMonth: number;
  month: number;
}

export function weekDays(weekId: string): WeekDay[] {
  const monday = mondayUtc(weekId);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday.getTime() + i * DAY_MS);
    return {
      index: i,
      key: d.toISOString().slice(0, 10),
      short: DAY_SHORT[i],
      long: DAY_LONG[i],
      dayOfMonth: d.getUTCDate(),
      month: d.getUTCMonth(),
    };
  });
}

export function shiftWeek(weekId: string, delta: number): string {
  const monday = mondayUtc(weekId);
  const d = new Date(monday.getTime() + delta * 7 * DAY_MS);
  return weekIdOf(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function weekNumber(weekId: string): number {
  return parseWeekId(weekId).week;
}

/** « 7 – 13 déc. » ou « 28 déc. – 3 janv. » */
export function weekRangeLabel(weekId: string): string {
  const days = weekDays(weekId);
  const a = days[0];
  const b = days[6];
  if (a.month === b.month) return `${a.dayOfMonth} – ${b.dayOfMonth} ${MONTHS[b.month]}`;
  return `${a.dayOfMonth} ${MONTHS[a.month]} – ${b.dayOfMonth} ${MONTHS[b.month]}`;
}

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function slotLabel(slot: Slot): string {
  return SLOTS.find((s) => s.id === slot)?.label ?? slot;
}
