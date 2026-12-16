import type { ReactNode } from 'react';
import type { Ambiance } from './theme';

/*
 * Petits dessins fixes des thèmes de saison, posés aux deux coins de la barre d'onglets.
 * Tout est en SVG dessiné ici : aucune image à télécharger. Purement décoratif (aria-hidden).
 */

const H = 36; // hauteur d'un coin : le sol est à y = 36

/** Sapin à trois étages, avec étoile, boules ou neige au choix. */
function Fir({ x, h, color, star = false, baubles = false, snow = false }: { x: number; h: number; color: string; star?: boolean; baubles?: boolean; snow?: boolean }) {
  const top = H - h;
  const trunk = h * 0.14;
  const body = h - trunk;
  const tiers = [0, 1, 2].map((i) => {
    const apex = top + body * (0.02 + i * 0.24);
    const bottom = top + body * (0.4 + i * 0.3);
    const half = h * (0.19 + i * 0.08);
    return { apex, bottom, half };
  });
  return (
    <g>
      <rect x={x - h * 0.05} y={H - trunk - 1} width={h * 0.1} height={trunk + 1} fill="#7a4b2a" />
      {tiers.map((t, i) => (
        <path key={i} d={`M${x},${t.apex} L${x - t.half},${t.bottom} L${x + t.half},${t.bottom} Z`} fill={color} />
      ))}
      {snow &&
        tiers.map((t, i) => {
          const y = t.apex + (t.bottom - t.apex) * 0.42;
          const w = t.half * 0.42;
          return <path key={`s${i}`} d={`M${x},${t.apex} L${x - w},${y} Q${x - w / 2},${y + 2} ${x},${y} Q${x + w / 2},${y + 2} ${x + w},${y} Z`} fill="#ffffff" />;
        })}
      {baubles &&
        [
          [-0.35, 1],
          [0.3, 1.55],
          [-0.15, 2.2],
          [0.45, 2.55],
          [-0.5, 2.75],
        ].map(([dx, k], i) => <circle key={`b${i}`} cx={x + dx * h * 0.42} cy={top + body * 0.28 * k} r={h * 0.045} fill={i % 2 ? '#f2c14e' : '#d64545'} />)}
      {star && <path d={starPath(x, top + 0.5, h * 0.09)} fill="#f2c14e" />}
    </g>
  );
}

function starPath(cx: number, cy: number, r: number) {
  return (
    Array.from({ length: 10 }, (_, i) => {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      return `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
    }).join(' ') + ' Z'
  );
}

/** Petit cheval de bois rouge peint (figurine de Noël traditionnelle). */
function WoodenHorse({ x }: { x: number }) {
  return (
    <g transform={`translate(${x},${H - 22})`}>
      <path d="M4,8.6 Q1.4,9.5 1.2,14 Q2.2,11.6 4.2,11 Z" fill="#9c2323" />
      <path
        d="M4,8 L15,8 L17,3 L18.2,0.6 L19.2,2.6 Q22.6,4 22.6,6 L22,7.6 L18.8,7.4 L18.2,12 L18.2,22 L15.6,22 L15.6,15.2 L8.2,15.2 L8.2,22 L5.6,22 L4.6,14 Q3.4,11 4,8 Z"
        fill="#c62f2f"
        stroke="#8e1f1f"
        strokeWidth="0.5"
      />
      <path d="M8,8.6 Q11.5,12.6 15,8.6" fill="none" stroke="#fff" strokeWidth="0.9" />
      <circle cx="11.5" cy="11.3" r="0.9" fill="#f2c14e" />
      <path d="M17.4,3.4 L15.6,7.6" stroke="#fff" strokeWidth="0.7" />
    </g>
  );
}

/** Lutin de bois : bonnet rouge et grande barbe. */
function Gnome({ x }: { x: number }) {
  return (
    <g transform={`translate(${x},${H - 24})`}>
      <path d="M9,0 L1.5,14 L16.5,14 Z" fill="#c62f2f" stroke="#8e1f1f" strokeWidth="0.5" />
      <path d="M2.5,13.4 Q9,28 15.5,13.4 Z" fill="#f4efe8" stroke="#cbbfb0" strokeWidth="0.5" />
      <circle cx="9" cy="14.4" r="2" fill="#e8a07a" />
      <path d="M3,13.6 L15,13.6" stroke="#f4efe8" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
}

function Snowman({ x }: { x: number }) {
  return (
    <g>
      <circle cx={x} cy={H - 7.5} r="7.5" fill="#ffffff" stroke="#b4c6d8" strokeWidth="0.8" />
      <circle cx={x} cy={H - 19} r="5.2" fill="#ffffff" stroke="#b4c6d8" strokeWidth="0.8" />
      <path d={`M${x - 5},${H - 15.6} Q${x},${H - 13.4} ${x + 5},${H - 15.6} L${x + 5.4},${H - 14} L${x + 1},${H - 13.4} L${x + 2.4},${H - 9.5} L${x},${H - 9.8} L${x - 0.4},${H - 13.4} Q${x - 3},${H - 13.6} ${x - 5},${H - 14.4} Z`} fill="#d64545" />
      <circle cx={x - 1.8} cy={H - 20.2} r="0.8" fill="#1f2a36" />
      <circle cx={x + 1.8} cy={H - 20.2} r="0.8" fill="#1f2a36" />
      <path d={`M${x},${H - 18.8} L${x + 4.2},${H - 18} L${x},${H - 17.6} Z`} fill="#f08a24" />
      <path d={`M${x - 4.5},${H - 23.4} L${x + 4.5},${H - 23.4} L${x + 3.2},${H - 25} L${x + 3.2},${H - 30} L${x - 3.2},${H - 30} L${x - 3.2},${H - 25} Z`} fill="#2d3e50" />
      <circle cx={x} cy={H - 9} r="0.8" fill="#1f2a36" />
      <circle cx={x} cy={H - 5.6} r="0.8" fill="#1f2a36" />
    </g>
  );
}

function BlossomTree({ x }: { x: number }) {
  return (
    <g>
      <path d={`M${x - 1.6},${H} L${x - 1},${H - 14} L${x - 5},${H - 19} L${x - 3.6},${H - 19.6} L${x},${H - 16} L${x + 3.4},${H - 21} L${x + 4.6},${H - 20} L${x + 1.2},${H - 14} L${x + 1.8},${H} Z`} fill="#7a4b2a" />
      <circle cx={x - 7} cy={H - 21} r="7" fill="#f4b6c8" />
      <circle cx={x + 6.5} cy={H - 22} r="7.5" fill="#f29bb8" />
      <circle cx={x} cy={H - 28} r="8" fill="#f7c6d5" />
      {[
        [-8, -23],
        [-3, -30],
        [4, -27],
        [8, -20],
        [-1, -22],
        [2, -33],
      ].map(([dx, dy], i) => (
        <circle key={i} cx={x + dx} cy={H + dy} r="1.2" fill="#ffffff" opacity="0.9" />
      ))}
    </g>
  );
}

function Tulips({ x }: { x: number }) {
  const cup = (cx: number, y: number, color: string) => (
    <path d={`M${cx - 3},${y} L${cx - 3},${y - 4.5} L${cx - 1.5},${y - 2.8} L${cx},${y - 5.5} L${cx + 1.5},${y - 2.8} L${cx + 3},${y - 4.5} L${cx + 3},${y} Q${cx},${y + 3.4} ${cx - 3},${y} Z`} fill={color} />
  );
  return (
    <g>
      {[
        [-7, 18, '#e2574c'],
        [0, 24, '#f2c14e'],
        [7, 16, '#e57fa4'],
      ].map(([dx, h, color], i) => (
        <g key={i}>
          <path d={`M${x + +dx},${H} L${x + +dx},${H - +h}`} stroke="#4f8a43" strokeWidth="1.3" />
          {cup(x + +dx, H - +h, color as string)}
        </g>
      ))}
      <path d={`M${x - 2},${H} Q${x - 9},${H - 6} ${x - 11},${H - 11} Q${x - 4},${H - 7} ${x - 1},${H} Z`} fill="#6aa85c" />
      <path d={`M${x + 2},${H} Q${x + 9},${H - 5} ${x + 11},${H - 10} Q${x + 4},${H - 6} ${x + 1},${H} Z`} fill="#6aa85c" />
    </g>
  );
}

function Bunny({ x }: { x: number }) {
  const s = { fill: '#fbf8fc', stroke: '#b9b0c4', strokeWidth: 0.8 };
  return (
    <g>
      <ellipse cx={x - 6.5} cy={H - 21} rx="1.8" ry="5.4" transform={`rotate(-12 ${x - 6.5} ${H - 21})`} {...s} />
      <ellipse cx={x - 3} cy={H - 21.5} rx="1.8" ry="5.4" transform={`rotate(14 ${x - 3} ${H - 21.5})`} {...s} />
      <ellipse cx={x - 3} cy={H - 21.5} rx="0.7" ry="3.6" transform={`rotate(14 ${x - 3} ${H - 21.5})`} fill="#f4a3b8" />
      <circle cx={x + 7.5} cy={H - 5} r="2.4" {...s} />
      <ellipse cx={x + 1.5} cy={H - 6.2} rx="7.5" ry="6.2" {...s} />
      <circle cx={x - 4.5} cy={H - 12.5} r="4.6" {...s} />
      <circle cx={x - 6.2} cy={H - 13.2} r="0.7" fill="#2b2730" />
      <circle cx={x - 8.6} cy={H - 11.6} r="0.8" fill="#f4a3b8" />
    </g>
  );
}

function Chick({ x }: { x: number }) {
  return (
    <g>
      <ellipse cx={x - 9} cy={H - 5.5} rx="4" ry="5.2" fill="#8ec5ee" />
      <path d={`M${x - 12.6},${H - 6} l2,-1.6 l2,1.6 l2,-1.6 l2,1.6`} fill="none" stroke="#fff" strokeWidth="0.9" />
      <circle cx={x + 1} cy={H - 6.5} r="6.2" fill="#f6c94c" />
      <circle cx={x + 4} cy={H - 14} r="4.2" fill="#f6c94c" />
      <path d={`M${x + 7.8},${H - 14.4} L${x + 10.4},${H - 13.4} L${x + 7.8},${H - 12.4} Z`} fill="#f08a24" />
      <circle cx={x + 5.2} cy={H - 15} r="0.7" fill="#2b2730" />
      <path d={`M${x - 3},${H - 7} Q${x},${H - 3} ${x + 3},${H - 7.4}`} fill="none" stroke="#d9a21e" strokeWidth="0.9" />
    </g>
  );
}

function Palm({ x }: { x: number }) {
  const top = { x: x + 5, y: H - 27 };
  const frond = (dx: number, dy: number, i: number) => (
    <path key={i} d={`M${top.x},${top.y} Q${top.x + dx * 0.5},${top.y + dy - 6} ${top.x + dx},${top.y + dy} Q${top.x + dx * 0.55},${top.y + dy - 2.5} ${top.x},${top.y} Z`} fill={i % 2 ? '#3f9a5c' : '#2f8a4c'} />
  );
  return (
    <g>
      <path d={`M${x - 1.6},${H} Q${x - 1},${H - 14} ${top.x},${top.y} L${top.x + 1.6},${top.y + 0.6} Q${x + 2},${H - 14} ${x + 1.6},${H} Z`} fill="#9a6a3a" />
      {[
        [-14, 6],
        [-11, -3],
        [12, 7],
        [13, -2],
        [1, -9],
      ].map(([dx, dy], i) => frond(dx, dy, i))}
      <circle cx={top.x - 1.4} cy={top.y + 2.4} r="1.6" fill="#6b4423" />
      <circle cx={top.x + 1.6} cy={top.y + 2.8} r="1.6" fill="#6b4423" />
    </g>
  );
}

function Parasol({ x }: { x: number }) {
  const y = H - 24;
  return (
    <g>
      <path d={`M${x},${y} L${x + 1},${H}`} stroke="#9a6a3a" strokeWidth="1.4" />
      <path d={`M${x - 15},${y + 2} Q${x},${y - 14} ${x + 15},${y + 2} Z`} fill="#e0533d" />
      <path d={`M${x},${y - 6} L${x - 6.5},${y + 2} L${x - 2},${y + 2} Z M${x},${y - 6} L${x + 6.5},${y + 2} L${x + 11},${y + 2} Z`} fill="#fffcf4" />
      <ellipse cx={x + 12} cy={H - 3.2} rx="3.4" ry="3.2" fill="#f2b632" />
      <path d={`M${x + 8.8},${H - 3.6} Q${x + 12},${H - 1.6} ${x + 15.2},${H - 3.6}`} fill="none" stroke="#e0533d" strokeWidth="0.9" />
    </g>
  );
}

function BareTree({ x }: { x: number }) {
  return (
    <g stroke="var(--garland-wire)" strokeLinecap="round" fill="none">
      <path d={`M${x},${H} Q${x + 1},${H - 12} ${x - 1},${H - 20}`} strokeWidth="2.6" />
      <path d={`M${x - 0.6},${H - 16} Q${x - 6},${H - 20} ${x - 9},${H - 27}`} strokeWidth="1.5" />
      <path d={`M${x - 6},${H - 21} L${x - 11},${H - 21}`} strokeWidth="1" />
      <path d={`M${x},${H - 13} Q${x + 6},${H - 17} ${x + 9},${H - 25}`} strokeWidth="1.5" />
      <path d={`M${x + 6.6},${H - 20} L${x + 11},${H - 22}`} strokeWidth="1" />
      <path d={`M${x - 1},${H - 20} L${x},${H - 30}`} strokeWidth="1.2" />
      <path d={`M${x + 12},${H - 31} q2,-2.4 4,-0.4 q1.2,-1.6 2,0 q0.8,-1.6 2,0 q2,-2 4,0.4 q-3,0 -4,2 q-1,-1 -2,0 q-1,-1 -2,0 q-1,-2 -4,-2 z`} fill="var(--garland-wire)" strokeWidth="0.4" />
    </g>
  );
}

function Pumpkin({ x, s = 1 }: { x: number; s?: number }) {
  const r = 7 * s;
  const cy = H - r * 0.85;
  return (
    <g>
      <path d={`M${x},${cy - r * 0.8} q${1.2 * s},${-3 * s} ${3 * s},${-3.6 * s}`} stroke="#5d7a2a" strokeWidth={1.6 * s} fill="none" strokeLinecap="round" />
      <ellipse cx={x - r * 0.45} cy={cy} rx={r * 0.62} ry={r * 0.85} fill="#d9661f" />
      <ellipse cx={x + r * 0.45} cy={cy} rx={r * 0.62} ry={r * 0.85} fill="#d9661f" />
      <ellipse cx={x} cy={cy} rx={r * 0.6} ry={r * 0.88} fill="#ef8a34" />
      <path d={`M${x - r * 0.55},${cy - r * 0.2} l${r * 0.22},${-r * 0.3} l${r * 0.22},${r * 0.3} Z M${x + r * 0.11},${cy - r * 0.2} l${r * 0.22},${-r * 0.3} l${r * 0.22},${r * 0.3} Z`} fill="#ffcf5a" />
      <path d={`M${x - r * 0.55},${cy + r * 0.2} l${r * 0.18},${r * 0.2} l${r * 0.18},${-r * 0.14} l${r * 0.18},${r * 0.14} l${r * 0.18},${-r * 0.14} l${r * 0.18},${r * 0.14} l${r * 0.2},${-r * 0.2} q${-r * 0.55},${r * 0.55} ${-r * 1.1},0 Z`} fill="#ffcf5a" />
    </g>
  );
}

const CORNERS: Partial<Record<Ambiance, [ReactNode, ReactNode]>> = {
  noel: [
    <>
      <Fir x={17} h={34} color="var(--fir)" star baubles />
      <WoodenHorse x={34} />
    </>,
    <>
      <Gnome x={4} />
      <Fir x={36} h={28} color="var(--fir)" star />
      <Fir x={54} h={20} color="var(--fir)" />
    </>,
  ],
  hiver: [
    <>
      <Fir x={16} h={34} color="var(--fir)" snow />
      <Fir x={36} h={22} color="var(--fir)" snow />
    </>,
    <>
      <Fir x={22} h={24} color="var(--fir)" snow />
      <Snowman x={46} />
    </>,
  ],
  printemps: [<BlossomTree key="t" x={22} />, <Tulips key="f" x={48} />],
  paques: [<Bunny key="b" x={22} />, <Chick key="c" x={50} />],
  ete: [<Palm key="p" x={18} />, <Parasol key="s" x={44} />],
  halloween: [<BareTree key="t" x={22} />, <><Pumpkin x={36} s={0.8} /><Pumpkin x={52} /></>],
};

/** Petits dessins aux deux coins, juste au-dessus de la barre d'onglets. */
export function TabbarDecor({ ambiance }: { ambiance: Ambiance }) {
  const corners = CORNERS[ambiance];
  if (!corners) return null;
  return (
    <div className="tab-decor" aria-hidden="true">
      <svg className="corner left" viewBox={`0 0 70 ${H}`} width="80" height={(H * 80) / 70}>
        {corners[0]}
      </svg>
      <svg className="corner right" viewBox={`0 0 70 ${H}`} width="80" height={(H * 80) / 70}>
        {corners[1]}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bandeaux du haut                                                    */
/* ------------------------------------------------------------------ */

function flakePath(r: number) {
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k;
    const p = (d: number, side = 0) => {
      const ang = a + side;
      return `${(Math.sin(ang) * d).toFixed(2)},${(-Math.cos(ang) * d).toFixed(2)}`;
    };
    const mid = r * 0.55;
    const m = `${(Math.sin(a) * mid).toFixed(2)},${(-Math.cos(a) * mid).toFixed(2)}`;
    return `M0,0 L${p(r)} M${m} L${p(r * 0.85, 0.42)} M${m} L${p(r * 0.85, -0.42)}`;
  }).join(' ');
}

/** Flocons de papier suspendus à des fils de longueurs différentes (Hiver). */
export function HangingFlakes() {
  const flakes = [
    [0.07, 9, 6.5],
    [0.22, 3, 5],
    [0.4, 10, 7],
    [0.6, 4, 5],
    [0.78, 9, 6.5],
    [0.93, 3, 5],
  ];
  return (
    <div className="garland flakes" aria-hidden="true">
      {flakes.map(([pos, len, r], i) => (
        <span key={i} className="hang" style={{ left: `${pos * 100}%`, animationDelay: `${-i * 0.7}s` }}>
          <svg width={r * 2 + 2} height={len + r * 2 + 2} viewBox={`${-r - 1} ${-len - r - 1} ${r * 2 + 2} ${len + r * 2 + 2}`}>
            <path d={`M0,${-len - r - 1} L0,${-r}`} stroke="var(--line-2)" strokeWidth="0.6" />
            <path d={flakePath(r)} stroke="var(--flake)" strokeWidth="1.1" strokeLinecap="round" fill="none" />
          </svg>
        </span>
      ))}
    </div>
  );
}

/** Guirlande de fleurs et de feuilles (Printemps). */
export function FlowerVine() {
  const W = 360;
  const stem = `M0,5 ${Array.from({ length: 6 }, (_, i) => `Q${i * 60 + 15},${i % 2 ? 1 : 10} ${i * 60 + 30},5 T${(i + 1) * 60},5`).join(' ')}`;
  return (
    <div className="garland vine" aria-hidden="true">
      <svg viewBox={`0 0 ${W} 24`} preserveAspectRatio="none">
        <path d={stem} fill="none" stroke="#6aa85c" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: 12 }, (_, i) => {
        const flower = i % 2 === 0;
        const left = `${((i + 0.5) / 12) * 100}%`;
        return flower ? (
          <svg key={i} className="vine-item" style={{ left }} width="14" height="14" viewBox="-7 -7 14 14">
            {[0, 1, 2, 3, 4].map((k) => (
              <circle key={k} cx={Math.sin((k * 2 * Math.PI) / 5) * 3} cy={-Math.cos((k * 2 * Math.PI) / 5) * 3} r="2.6" fill={i % 4 === 0 ? '#f29bb8' : '#ffffff'} stroke={i % 4 === 0 ? 'none' : '#e8b9c9'} strokeWidth="0.5" />
            ))}
            <circle r="1.7" fill="#f2c14e" />
          </svg>
        ) : (
          <svg key={i} className="vine-item leaf" style={{ left }} width="12" height="10" viewBox="-6 -5 12 10">
            <path d="M-5,0 Q0,-5 5,0 Q0,5 -5,0 Z" fill="#7fbf6e" />
            <path d="M-4,0 L4,0" stroke="#5a9a4c" strokeWidth="0.6" />
          </svg>
        );
      })}
    </div>
  );
}

/** Branche de sapin aux deux bouts de la guirlande (Noël), avec trois baies rouges. */
export function FirSprig({ side }: { side: 'left' | 'right' }) {
  const stems: Array<[number, number, number, number]> = [
    [0, 3, 34, 12],
    [4, 0, 22, 19],
  ];
  const needles = stems.flatMap(([x0, y0, x1, y1], si) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len;
    const uy = (y1 - y0) / len;
    return Array.from({ length: 9 }, (_, k) => {
      const t = 0.08 + k * 0.105;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const n = 5.2 - k * 0.35;
      return [1, -1].map((sgn) => {
        // aiguille inclinée vers le bout de la branche
        const ax = ux * 0.55 - sgn * uy * 0.85;
        const ay = uy * 0.55 + sgn * ux * 0.85;
        return <path key={`${si}-${k}-${sgn}`} d={`M${px.toFixed(1)},${py.toFixed(1)} l${(ax * n).toFixed(1)},${(ay * n).toFixed(1)}`} />;
      });
    });
  });
  return (
    <svg className={`sprig ${side}`} width="40" height="26" viewBox="-2 -4 40 26">
      <g stroke="var(--fir)" strokeWidth="1.5" strokeLinecap="round">
        {stems.map(([x0, y0, x1, y1], i) => (
          <path key={i} d={`M${x0},${y0} L${x1},${y1}`} stroke="#6b4a2f" strokeWidth="1.1" />
        ))}
        {needles}
      </g>
      <circle cx="9" cy="8" r="2" fill="#c62f2f" />
      <circle cx="12.6" cy="9.6" r="2" fill="#d64545" />
      <circle cx="10.4" cy="11.8" r="2" fill="#b02a2a" />
    </svg>
  );
}

/** Figurines de bois rouges suspendues à la guirlande (Noël). */
export function WoodenOrnament({ kind }: { kind: 'heart' | 'star' }) {
  return (
    <svg width="13" height="13" viewBox="-6.5 -6.5 13 13">
      {kind === 'heart' ? (
        <path d="M0,5.4 C-6.5,1 -5.6,-5 -2.6,-5 C-1.2,-5 -0.3,-4 0,-3 C0.3,-4 1.2,-5 2.6,-5 C5.6,-5 6.5,1 0,5.4 Z" fill="#c62f2f" stroke="#8e1f1f" strokeWidth="0.5" />
      ) : (
        <path d={starPath(0, 0.4, 6)} fill="#c62f2f" stroke="#8e1f1f" strokeWidth="0.5" />
      )}
      <circle cx="0" cy={kind === 'heart' ? -0.6 : 0.4} r="1.1" fill="#fff" />
    </svg>
  );
}
