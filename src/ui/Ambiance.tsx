import { useEffect, useRef, useSyncExternalStore } from 'react';
import { usePrefs } from './theme';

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

/** Décor du thème de saison : guirlande (Noël), neige (Noël, Hiver). Purement décoratif. */
export function Ambiance() {
  const { ambiance, decor } = usePrefs();
  const still = useReducedMotion();
  if (ambiance === 'classique') return null;
  return (
    <>
      {ambiance === 'noel' && <Garland />}
      {decor && !still && <Snow count={ambiance === 'noel' ? 26 : 42} />}
    </>
  );
}

const BULBS = ['#d64545', '#f2c14e', '#3f8f5f', '#4a86d4', '#e07ab5'];

function Garland() {
  const n = 9;
  // Un fil qui pend entre des crochets ; chaque ampoule est au creux d'une boucle.
  const path = Array.from({ length: n }, (_, i) => {
    const x0 = (i / n) * 360;
    const x1 = ((i + 1) / n) * 360;
    return `${i === 0 ? `M${x0},3` : ''} Q${(x0 + x1) / 2},15 ${x1},3`;
  }).join(' ');
  return (
    <div className="garland" aria-hidden="true">
      <svg viewBox="0 0 360 20" preserveAspectRatio="none">
        <path d={path} fill="none" stroke="var(--garland-wire)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className="bulb"
          style={{ left: `${((i + 0.5) / n) * 100}%`, '--bulb': BULBS[i % BULBS.length], animationDelay: `${(i % 4) * 0.55}s` } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
  a: number;
}

/** Neige légère : peu de flocons, ~30 images/s, en pause quand l'appli n'est pas visible. */
function Snow({ count }: { count: number }) {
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

    const spawn = (anywhere: boolean): Flake => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -6,
      r: 1.2 + Math.random() * 2.4,
      vy: 0.35 + Math.random() * 0.7,
      phase: Math.random() * Math.PI * 2,
      a: 0.55 + Math.random() * 0.45,
    });
    const flakes = Array.from({ length: count }, () => spawn(true));
    let color = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim() || '#ffffff';
    let frame = 0;
    let raf = 0;
    let last = 0;

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || t - last < 33) return;
      last = t;
      if (++frame % 60 === 0) color = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim() || color;
      c.clearRect(0, 0, w, h);
      c.fillStyle = color;
      for (const f of flakes) {
        f.y += f.vy;
        f.phase += 0.02;
        f.x += Math.sin(f.phase) * 0.35;
        if (f.y > h + 6) Object.assign(f, spawn(false));
        c.globalAlpha = f.a;
        c.beginPath();
        c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        c.fill();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [count]);

  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}
