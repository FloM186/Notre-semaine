import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFamily } from '../data/store';
import { db } from '../firebase';
import { memberProgress, quotasOf } from '../lib/stars';
import type { Member } from '../lib/types';

const quotaTotal = (m: Member) => {
  const q = quotasOf(m);
  return q.sport + q.stretch + q.date;
};
import type { AgendaItem } from '../lib/types';
import { shiftWeek, weekDays, weekIdOf, weekNumber } from '../lib/week';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const H = 190;
const M = { top: 12, right: 74, bottom: 24, left: 26 };

interface Series {
  id: string;
  name: string;
  color: string;
  values: number[];
}

/** Séances des N dernières semaines (lues seulement quand le graphique est affiché). */
function useHistory(weeks: number) {
  const { fid } = useFamily();
  const current = weekIdOf(new Date());
  const since = shiftWeek(current, -(weeks - 1));
  const [items, setItems] = useState<AgendaItem[]>([]);
  useEffect(
    () =>
      onSnapshot(query(collection(db, 'families', fid, 'agenda'), where('week', '>=', since)), (snap) =>
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AgendaItem, 'id'>) }))),
      ),
    [fid, since],
  );
  const weekIds = useMemo(() => Array.from({ length: weeks }, (_, i) => shiftWeek(since, i)), [since, weeks]);
  return { items, weekIds };
}

function weekShort(w: string): string {
  const d = weekDays(w)[0];
  return `${d.dayOfMonth} ${MONTHS[d.month]}`;
}

export function StarsChart() {
  const { members } = useFamily();
  const [range, setRange] = useState<13 | 26>(13);
  const { items, weekIds } = useHistory(range);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series: Series[] = useMemo(() => {
    const byWeek = new Map<string, AgendaItem[]>();
    items.forEach((i) => byWeek.set(i.week, [...(byWeek.get(i.week) ?? []), i]));
    return members
      .filter((m) => quotaTotal(m) > 0)
      .map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        values: weekIds.map((w) => memberProgress(m, byWeek.get(w) ?? []).stars),
      }));
  }, [items, members, weekIds]);

  if (!series.length) return null;

  const maxY = Math.max(1, ...members.map(quotaTotal));
  const iw = width - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (i: number) => M.left + (weekIds.length === 1 ? iw / 2 : (i / (weekIds.length - 1)) * iw);
  const y = (v: number) => M.top + ih - (v / maxY) * ih;
  const last = weekIds.length - 1;
  const total = series.reduce((a, s) => a + s.values.reduce((b, v) => b + v, 0), 0);

  // Graduations du mois : première semaine de chaque mois, assez espacées.
  const monthTicks: Array<{ i: number; label: string }> = [];
  weekIds.forEach((w, i) => {
    const d = weekDays(w)[0];
    const prev = i > 0 ? weekDays(weekIds[i - 1])[0] : null;
    if ((!prev || prev.month !== d.month) && (!monthTicks.length || x(i) - x(monthTicks.at(-1)!.i) > 34)) {
      monthTicks.push({ i, label: MONTHS[d.month] });
    }
  });

  // Étiquettes en bout de courbe : écartées d'au moins 15 px pour ne pas se chevaucher.
  const ends = series
    .map((s) => ({ s, y: y(s.values[last]) }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 15);
  const overflow = ends.length ? ends.at(-1)!.y - (H - M.bottom + 4) : 0;
  if (overflow > 0) ends.forEach((e) => (e.y -= overflow));

  const pick = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const px = clientX - rect.left;
    const i = Math.round(((px - M.left) / iw) * last);
    setHover(Math.min(last, Math.max(0, i)));
  };

  const tipLeft = hover === null ? 0 : Math.min(Math.max(x(hover) - 70, 4), width - 148);

  return (
    <div className="card stack chart-card">
      <div className="chart-head">
        <h3 className="chart-title">Étoiles par semaine</h3>
        <div className="chips" role="radiogroup" aria-label="Période">
          {([13, 26] as const).map((r) => (
            <button key={r} className="chip chip-small" role="radio" aria-checked={range === r} onClick={() => setRange(r)}>
              {r === 13 ? '3 mois' : '6 mois'}
            </button>
          ))}
        </div>
      </div>

      {series.length > 1 && (
        <div className="chart-legend" aria-hidden="true">
          {series.map((s) => (
            <span key={s.id}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}

      <div
        ref={box}
        className="chart-box"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        <svg width={width} height={H} role="img" aria-label={`Courbe des étoiles par semaine sur ${range === 13 ? '3' : '6'} mois. Détail dans le tableau ci-dessous.`}>
          {Array.from({ length: maxY + 1 }, (_, v) => (
            <g key={v}>
              <line x1={M.left} x2={M.left + iw} y1={y(v)} y2={y(v)} style={{ stroke: 'var(--line)' }} strokeWidth={1} />
              <text x={M.left - 8} y={y(v) + 4} textAnchor="end" className="chart-axis">
                {v}
              </text>
            </g>
          ))}
          {monthTicks.map((t) => (
            <text key={t.i} x={x(t.i)} y={H - 6} textAnchor="middle" className="chart-axis">
              {t.label}
            </text>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + ih} style={{ stroke: 'var(--muted)' }} strokeWidth={1} />}
          {series.map((s) => (
            <path
              key={s.id}
              d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              className="chart-line"
            />
          ))}
          {series.map((s) => {
            const i = hover ?? last;
            return <circle key={s.id} cx={x(i)} cy={y(s.values[i])} r={4} fill={s.color} style={{ stroke: 'var(--surface)' }} strokeWidth={2} />;
          })}
          {ends.map(({ s, y: ly }) => (
            <text key={s.id} x={M.left + iw + 10} y={ly + 4} className="chart-label">
              {s.name} <tspan className="chart-value">{s.values[last]}</tspan>
            </text>
          ))}
        </svg>
        {hover !== null && (
          <div className="chart-tooltip" style={{ left: tipLeft }} aria-hidden="true">
            <div className="sub">
              Semaine {weekNumber(weekIds[hover])} · {weekShort(weekIds[hover])}
            </div>
            {series.map((s) => (
              <div key={s.id} className="chart-tip-row">
                <i style={{ background: s.color }} />
                <strong>{s.values[hover]}</strong> {s.name}
              </div>
            ))}
          </div>
        )}
      </div>

      {total === 0 && <p className="hint">Les courbes se rempliront au fil des semaines, à chaque séance marquée « faite ».</p>}

      <details className="chart-table">
        <summary>Voir les valeurs</summary>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th scope="col">Semaine</th>
                {series.map((s) => (
                  <th key={s.id} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...weekIds.keys()].reverse().map((i) => (
                <tr key={weekIds[i]}>
                  <th scope="row">
                    S{weekNumber(weekIds[i])} · {weekShort(weekIds[i])}
                  </th>
                  {series.map((s) => (
                    <td key={s.id}>{s.values[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
