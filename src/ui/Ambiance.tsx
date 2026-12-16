import { useEffect, useRef, useSyncExternalStore } from 'react';
import { FirSprig, FlowerVine, HangingFlakes, WoodenOrnament } from './Decor';
import { usePrefs, type Ambiance as AmbianceId } from './theme';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (l) => {
      reduced.addEventListener('change', l);
      return () => reduced.removeEventListener('change', l);
    },
    () => reduced.matches,
  );
}

type FxKind = 'snow' | 'petals' | 'confetti' | 'sparkles' | 'leaves';

/** Décor animé de chaque thème : quoi, et combien (peu, pour rester léger). */
const FX: Record<AmbianceId, { kind: FxKind; count: number } | null> = {
  classique: null,
  hiver: { kind: 'snow', count: 42 },
  printemps: { kind: 'petals', count: 16 },
  paques: { kind: 'confetti', count: 18 },
  ete: { kind: 'sparkles', count: 18 },
  halloween: { kind: 'leaves', count: 14 },
  noel: { kind: 'snow', count: 26 },
};

/**
 * Décor du thème de saison, purement décoratif. En haut : guirlande et figurines de bois (Noël),
 * flocons suspendus (Hiver), fleurs (Printemps), fanions (Pâques), lampions citrouilles (Halloween).
 * Les coins de la barre d'onglets sont dans Decor.tsx. Le décor animé (neige, pétales…) se coupe
 * dans les réglages et disparaît si le téléphone réduit les animations.
 */
export function Ambiance() {
  const { ambiance, decor } = usePrefs();
  const still = useReducedMotion();
  const fx = FX[ambiance];
  return (
    <>
      {ambiance === 'noel' && <Lights colors={['#d64545', '#f2c14e', '#3f8f5f', '#4a86d4', '#e07ab5']} ornaments />}
      {ambiance === 'hiver' && <HangingFlakes />}
      {ambiance === 'printemps' && <FlowerVine />}
      {ambiance === 'halloween' && <Lights colors={['#f08a24', '#8e5bd0', '#f08a24', '#9bcf3a']} pumpkins />}
      {ambiance === 'paques' && <Bunting />}
      {fx && decor && !still && <Particles key={ambiance} kind={fx.kind} count={fx.count} />}
    </>
  );
}

const N = 9;

/** Un fil qui pend entre des crochets ; chaque élément est au creux d'une boucle. */
function wire(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const x0 = (i / n) * 360;
    const x1 = ((i + 1) / n) * 360;
    return `${i === 0 ? `M${x0},3` : ''} Q${(x0 + x1) / 2},15 ${x1},3`;
  }).join(' ');
}

function Lights({ colors, pumpkins = false, ornaments = false }: { colors: string[]; pumpkins?: boolean; ornaments?: boolean }) {
  return (
    <div className="garland" aria-hidden="true">
      <svg viewBox="0 0 360 20" preserveAspectRatio="none">
        <path d={wire(N)} fill="none" stroke="var(--garland-wire)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      {ornaments && (
        <>
          <FirSprig side="left" />
          <FirSprig side="right" />
        </>
      )}
      {Array.from({ length: N }, (_, i) => {
        const color = colors[i % colors.length];
        if (ornaments && (i === 2 || i === 6))
          return (
            <span key={i} className="ornament" style={{ left: `${((i + 0.5) / N) * 100}%` }}>
              <WoodenOrnament kind={i === 2 ? 'heart' : 'star'} />
            </span>
          );
        return (
          <span
            key={i}
            className={pumpkins && color === colors[0] ? 'bulb pumpkin' : 'bulb'}
            style={{ left: `${((i + 0.5) / N) * 100}%`, '--bulb': color, animationDelay: `${(i % 4) * 0.55}s` } as React.CSSProperties}
          />
        );
      })}
    </div>
  );
}

const PENNANTS = ['#f6c94c', '#b99be6', '#8fd0b0', '#f4a3b8', '#8ec5ee'];

/** Fanions pastel (Pâques) : deux par boucle du fil. */
function Bunting() {
  const flags = Array.from({ length: N * 2 }, (_, k) => {
    const i = Math.floor(k / 2);
    const t = k % 2 === 0 ? 0.3 : 0.7; // position dans la boucle
    const x0 = (i / N) * 360;
    const x1 = ((i + 1) / N) * 360;
    const x = x0 + (x1 - x0) * t;
    const y = 3 + 2 * t * (1 - t) * 12; // point de la courbe (Bézier quadratique, sommet à 15)
    return <path key={k} d={`M${x - 6},${y} L${x + 6},${y} L${x},${y + 13} Z`} fill={PENNANTS[k % PENNANTS.length]} />;
  });
  return (
    <div className="garland bunting" aria-hidden="true">
      <svg viewBox="0 0 360 26" preserveAspectRatio="none">
        <path d={wire(N)} fill="none" stroke="var(--garland-wire)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        {flags}
      </svg>
    </div>
  );
}

interface Particle {
  x: number;
  y: number;
  size: number;
  vy: number;
  phase: number;
  spin: number;
  rot: number;
  alpha: number;
  color: number;
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Couleurs du décor, lues dans le thème (clair ou sombre) : `--fx`, sinon `--snow`. */
function palette(): string[] {
  const list = (css('--fx') || css('--snow') || '#ffffff')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  return list.length ? list : ['#ffffff'];
}

/** Décor animé sur un canvas : ~30 images/s, en pause quand l'appli n'est pas visible. */
function Particles({ kind, count }: { kind: FxKind; count: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext('2d');
    if (!canvas || !c) return;
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const rising = kind === 'sparkles';
    const spawn = (anywhere: boolean): Particle => {
      const base = {
        x: Math.random() * w,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.08,
        color: Math.floor(Math.random() * 8),
      };
      switch (kind) {
        case 'snow':
          return { ...base, y: anywhere ? Math.random() * h : -6, size: 1.2 + Math.random() * 2.4, vy: 0.35 + Math.random() * 0.7, alpha: 0.55 + Math.random() * 0.45 };
        case 'sparkles':
          return { ...base, y: anywhere ? Math.random() * h : h + 6, size: 1.2 + Math.random() * 1.8, vy: -(0.15 + Math.random() * 0.3), alpha: 0.5 + Math.random() * 0.5 };
        case 'petals':
          return { ...base, y: anywhere ? Math.random() * h : -10, size: 2.6 + Math.random() * 2.2, vy: 0.45 + Math.random() * 0.5, alpha: 0.75 + Math.random() * 0.25 };
        case 'confetti':
          return { ...base, y: anywhere ? Math.random() * h : -10, size: 2.4 + Math.random() * 1.6, vy: 0.6 + Math.random() * 0.6, alpha: 0.85 };
        case 'leaves':
          return { ...base, y: anywhere ? Math.random() * h : -12, size: 3.2 + Math.random() * 2.4, vy: 0.5 + Math.random() * 0.5, alpha: 0.85 + Math.random() * 0.15 };
      }
    };
    const parts = Array.from({ length: count }, () => spawn(true));
    let colors = palette();
    let frame = 0;
    let raf = 0;
    let last = 0;

    const draw = (p: Particle) => {
      const color = colors[p.color % colors.length];
      c.fillStyle = color;
      if (kind === 'snow' || kind === 'sparkles') {
        // Les reflets de soleil (de jour) et les lucioles (la nuit) scintillent en montant doucement.
        c.globalAlpha = kind === 'snow' ? p.alpha : p.alpha * (0.35 + 0.65 * Math.abs(Math.sin(p.phase * 1.5)));
        if (kind === 'sparkles') {
          c.shadowColor = color;
          c.shadowBlur = 6;
        }
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
        c.shadowBlur = 0;
        return;
      }
      c.globalAlpha = p.alpha;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      const s = p.size;
      if (kind === 'petals') {
        c.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.phase)));
        c.beginPath();
        c.moveTo(0, -s);
        c.bezierCurveTo(s * 1.2, -s * 0.9, s * 1.1, s * 0.7, 0, s);
        c.bezierCurveTo(-s * 1.1, s * 0.7, -s * 1.2, -s * 0.9, 0, -s);
        c.fill();
      } else if (kind === 'confetti') {
        c.scale(1, Math.cos(p.phase * 2)); // la pastille se retourne en tombant
        c.fillRect(-s, -s * 0.55, s * 2, s * 1.1);
      } else {
        c.beginPath();
        c.moveTo(0, -s * 1.6);
        c.quadraticCurveTo(s * 1.3, 0, 0, s * 1.6);
        c.quadraticCurveTo(-s * 1.3, 0, 0, -s * 1.6);
        c.fill();
        c.globalAlpha = p.alpha * 0.3;
        c.strokeStyle = '#000';
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(0, -s * 1.4);
        c.lineTo(0, s * 1.9);
        c.stroke();
      }
      c.restore();
    };

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || t - last < 33) return;
      last = t;
      if (++frame % 60 === 0) colors = palette();
      c.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y += p.vy;
        p.phase += kind === 'snow' ? 0.02 : 0.03;
        p.rot += p.spin;
        p.x += Math.sin(p.phase) * (kind === 'snow' || rising ? 0.35 : 0.6);
        if (rising ? p.y < -8 : p.y > h + 12) Object.assign(p, spawn(false));
        draw(p);
      }
      c.globalAlpha = 1;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [kind, count]);

  return <canvas ref={ref} className="fx" data-fx={kind} aria-hidden="true" />;
}
