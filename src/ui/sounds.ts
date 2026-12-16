import { getPrefs } from './theme';

/**
 * Petits sons des thèmes de saison, fabriqués à la volée (Web Audio) : aucun fichier à télécharger.
 * Ils ne jouent que si l'option « Petits sons » est activée et qu'un thème de saison est choisi.
 */
export type SoundKind = 'check' | 'star';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Note de cloche : une fondamentale et deux harmoniques qui s'éteignent vite. */
function bell(a: AudioContext, freq: number, at: number, length: number, volume: number) {
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  out.gain.exponentialRampToValueAtTime(0.0001, at + length);
  out.connect(a.destination);
  for (const [ratio, level] of [
    [1, 1],
    [2.76, 0.35],
    [5.4, 0.12],
  ]) {
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * ratio, at);
    g.gain.value = level;
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

/** Grelots : de très courts tintements aigus, un peu désordonnés. */
function sleighBells(a: AudioContext, at: number) {
  [0, 0.07, 0.13, 0.22].forEach((dt, i) => bell(a, 2600 + (i % 2) * 420 + Math.random() * 120, at + dt, 0.22, 0.05));
}

const C6 = 1046.5;
const NOTES = [C6, C6 * 1.26, C6 * 1.5, C6 * 2]; // do, mi, sol, do

export function playSound(kind: SoundKind) {
  const { sons, ambiance } = getPrefs();
  if (!sons || ambiance === 'classique') return;
  const a = audio();
  if (!a) return;
  const now = a.currentTime + 0.01;
  if (ambiance === 'noel') {
    if (kind === 'check') sleighBells(a, now);
    else NOTES.forEach((f, i) => bell(a, f, now + i * 0.09, 0.7, 0.07));
  } else {
    // Hiver : tintements cristallins, plus doux.
    if (kind === 'check') bell(a, 1760, now, 0.35, 0.06);
    else [1568, 1976, 2349, 3136].forEach((f, i) => bell(a, f, now + i * 0.12, 0.9, 0.05));
  }
}
