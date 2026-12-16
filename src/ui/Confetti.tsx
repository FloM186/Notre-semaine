import { useEffect, useRef } from 'react';

/**
 * Pluie de confettis de fête (2,5 s), aux couleurs données. Rien n'est dessiné si le téléphone
 * demande moins d'animations : le message de félicitations suffit.
 */
export function ConfettiBurst({ colors, onDone }: { colors: string[]; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = ref.current;
    const c = canvas?.getContext('2d');
    if (reduced || !canvas || !c) {
      const t = window.setTimeout(() => done.current(), 50);
      return () => clearTimeout(t);
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const parts = Array.from({ length: 110 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      // Deux canons, en bas à gauche et à droite, qui tirent vers le centre et le haut.
      return {
        x: fromLeft ? 0 : w,
        y: h * 0.7,
        vx: (fromLeft ? 1 : -1) * (2.5 + Math.random() * 6.5),
        vy: -(9 + Math.random() * 8),
        size: 3 + Math.random() * 3,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        color: colors[i % colors.length],
        round: Math.random() < 0.3,
      };
    });
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const age = t - start;
      c.clearRect(0, 0, w, h);
      c.globalAlpha = age > 1900 ? Math.max(0, 1 - (age - 1900) / 600) : 1;
      for (const p of parts) {
        p.vy += 0.32;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.fillStyle = p.color;
        if (p.round) {
          c.beginPath();
          c.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
          c.fill();
        } else {
          c.scale(1, Math.cos(p.rot * 2));
          c.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        }
        c.restore();
      }
      if (age < 2500) raf = requestAnimationFrame(tick);
      else done.current();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [colors]);

  return <canvas ref={ref} className="confetti" data-celebration="" aria-hidden="true" />;
}
