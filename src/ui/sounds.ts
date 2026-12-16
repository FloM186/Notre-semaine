import grelotsUrl from './grelots.mp3';
import { getPrefs, type Ambiance } from './theme';

/**
 * Petits sons des thèmes de saison, fabriqués à la volée (Web Audio) : aucun fichier à télécharger.
 * Ils ne jouent que si l'option « Petits sons » est activée et qu'un thème de saison est choisi.
 * Le navigateur ne les autorise qu'après un premier appui : c'est toujours le cas ici.
 */
export type SoundKind = 'check' | 'star' | 'tap';

let ctx: AudioContext | null = null;
let lastPlayed = 0;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface Tone {
  f: number;
  at: number;
  len: number;
  vol: number;
  type?: OscillatorType;
  /** Fréquence d'arrivée (glissando). */
  to?: number;
  /** Harmoniques : [rapport, niveau]. */
  partials?: Array<[number, number]>;
  /** Vibrato, en part de la fréquence. */
  vibrato?: number;
}

function tone(a: AudioContext, { f, at, len, vol, type = 'sine', to, partials = [[1, 1]], vibrato = 0 }: Tone) {
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, at + len);
  out.connect(a.destination);
  for (const [ratio, level] of partials) {
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f * ratio, at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to * ratio, at + len * 0.6);
    if (vibrato) {
      const lfo = a.createOscillator();
      const depth = a.createGain();
      lfo.frequency.value = 6;
      depth.gain.value = f * ratio * vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + len + 0.05);
    }
    g.gain.value = level;
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + len + 0.05);
  }
}

const BELL: Array<[number, number]> = [
  [1, 1],
  [2.76, 0.35],
  [5.4, 0.12],
];
const XYLO: Array<[number, number]> = [
  [1, 1],
  [3.9, 0.25],
];
// Clochette de Noël : un bourdon grave, la note, une tierce et des harmoniques qui résonnent.
const HANDBELL: Array<[number, number]> = [
  [0.5, 0.18],
  [1, 1],
  [1.19, 0.28],
  [2, 0.42],
  [3.01, 0.16],
];
const PAN: Array<[number, number]> = [
  [1, 1],
  [2, 0.4],
  [3, 0.15],
];

const bell = (a: AudioContext, f: number, at: number, len: number, vol: number) => tone(a, { f, at, len, vol, partials: BELL });
const arpeggio = (notes: number[], gap: number, play: (f: number, at: number) => void, at: number) => notes.forEach((f, i) => play(f, at + i * gap));
const jitter = (n: number) => n * (0.97 + Math.random() * 0.06);

const C6 = 1046.5;
const E6 = 1318.5;

const handbell = (a: AudioContext, f: number, at: number, len: number, vol: number) => tone(a, { f, at, len, vol, partials: HANDBELL });

// Grelot de traîneau : petite sphère de métal, partiels inharmoniques très aigus.
const SLEIGH: Array<[number, number]> = [
  [1, 1],
  [1.48, 0.55],
  [2.27, 0.3],
];

let noise: AudioBuffer | null = null;

/** Frottement métallique des billes dans les grelots : un souffle aigu très bref. */
function rattle(a: AudioContext, at: number, len: number, vol: number) {
  if (!noise || noise.sampleRate !== a.sampleRate) {
    noise = a.createBuffer(1, Math.round(a.sampleRate * 0.3), a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noise;
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 7500;
  band.Q.value = 0.9;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(band).connect(g).connect(a.destination);
  src.start(at);
  src.stop(at + len + 0.02);
}

/* Grelots enregistrés (trois petits coups de bâton à grelots, 1,1 s, 18 Ko) pour les boutons du thème Noël. */
let grelots: AudioBuffer | null = null;
let grelotsLoading = false;

/** Charge les grelots une fois, dès que le thème Noël a ses sons (décodage sans attendre un appui). */
function loadGrelots() {
  if (grelots || grelotsLoading || typeof OfflineAudioContext === 'undefined') return;
  const { sons, ambiance } = getPrefs();
  if (!sons || ambiance !== 'noel') return;
  grelotsLoading = true;
  fetch(grelotsUrl)
    .then((r) => r.arrayBuffer())
    .then((b) => new OfflineAudioContext(2, 1, 48000).decodeAudioData(b))
    .then((buf) => {
      grelots = buf;
    })
    .catch(() => {
      grelotsLoading = false;
    });
}

/** Joue les grelots enregistrés ; sinon (pas encore chargés, hors ligne), leur imitation synthétisée. */
function playGrelots(a: AudioContext, at: number, vol: number, fallback: () => void) {
  if (!grelots) {
    loadGrelots();
    fallback();
    return;
  }
  const src = a.createBufferSource();
  src.buffer = grelots;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(g).connect(a.destination);
  src.start(at);
}

/**
 * Un coup de bâton à grelots (« jingle bells ») : plusieurs grelots touchés à quelques
 * millisecondes d'écart, chacun à sa hauteur, plus le frottement des billes.
 */
function jingle(a: AudioContext, at: number, bells: number, vol: number, spread = 0.045) {
  for (let i = 0; i < bells; i++) {
    const t = at + Math.random() * spread;
    tone(a, { f: 2700 + Math.random() * 2300, at: t, len: 0.16 + Math.random() * 0.16, vol, partials: SLEIGH });
  }
  rattle(a, at, 0.09 + spread, vol * 2.2);
}

/** Pour chaque thème : coche (article, tâche), étoile gagnée (séance), appui sur un bouton. */
const SOUNDS: Record<Exclude<Ambiance, 'classique'>, Record<SoundKind, (a: AudioContext, at: number) => void>> = {
  noel: {
    // Grelots de traîneau enregistrés : « cling cling cling »
    check: (a, at) =>
      playGrelots(a, at, 0.3, () => {
        jingle(a, at, 7, 0.022);
        jingle(a, at + 0.16, 7, 0.018);
      }),
    // Début de « Jingle Bells » (air de 1857, libre de droits) : mi mi mi, mi mi mi, avec les grelots.
    star: (a, at) =>
      [0, 0.17, 0.34, 0.68, 0.85, 1.02].forEach((dt, i) => {
        handbell(a, E6, at + dt, i % 3 === 2 ? 0.9 : 0.5, 0.05);
        if (i % 3 === 0) jingle(a, at + dt, 5, 0.014);
      }),
    // Les mêmes grelots à chaque bouton, un peu moins fort
    tap: (a, at) => playGrelots(a, at, 0.22, () => jingle(a, at, 5, 0.014, 0.03)),
  },
  hiver: {
    // Tintements de cristal
    check: (a, at) => bell(a, 1760, at, 0.35, 0.06),
    star: (a, at) => arpeggio([1568, 1976, 2349, 3136], 0.12, (f, t) => bell(a, f, t, 0.9, 0.05), at),
    tap: (a, at) => bell(a, jitter(2637), at, 0.14, 0.022),
  },
  printemps: {
    // Gazouillis et petite flûte
    check: (a, at) => [0, 0.1].forEach((dt) => tone(a, { f: jitter(2800), to: 4300, at: at + dt, len: 0.08, vol: 0.05 })),
    star: (a, at) => arpeggio([784, 880, 1046.5, 1318.5], 0.13, (f, t) => tone(a, { f, at: t, len: 0.38, vol: 0.06, vibrato: 0.01, partials: [[1, 1], [2, 0.12]] }), at),
    tap: (a, at) => tone(a, { f: jitter(3200), to: 4000, at, len: 0.05, vol: 0.022 }),
  },
  paques: {
    // Xylophone de bois
    check: (a, at) => tone(a, { f: 1568, at, len: 0.2, vol: 0.08, type: 'triangle', partials: XYLO }),
    star: (a, at) => arpeggio([C6, C6 * 1.26, C6 * 1.5, C6 * 2], 0.1, (f, t) => tone(a, { f, at: t, len: 0.3, vol: 0.07, type: 'triangle', partials: XYLO }), at),
    tap: (a, at) => tone(a, { f: jitter(1100), at, len: 0.07, vol: 0.04, type: 'triangle', partials: XYLO }),
  },
  ete: {
    // Goutte d'eau et steel drum
    check: (a, at) => tone(a, { f: 450, to: 1300, at, len: 0.1, vol: 0.08 }),
    star: (a, at) => arpeggio([784, 987.8, 1174.7, 1568], 0.11, (f, t) => tone(a, { f, at: t, len: 0.5, vol: 0.06, partials: PAN }), at),
    tap: (a, at) => tone(a, { f: jitter(700), to: 1100, at, len: 0.05, vol: 0.035 }),
  },
  halloween: {
    // « Bouh » rigolo et orgue de château hanté
    check: (a, at) => tone(a, { f: 620, to: 310, at, len: 0.28, vol: 0.06, type: 'triangle', vibrato: 0.03 }),
    star: (a, at) => arpeggio([440, 523.3, 659.3, 880], 0.14, (f, t) => tone(a, { f, at: t, len: 0.5, vol: 0.05, type: 'triangle', vibrato: 0.015 }), at),
    tap: (a, at) => tone(a, { f: jitter(190), at, len: 0.08, vol: 0.08, partials: [[1, 1], [2.1, 0.3]] }),
  },
};

export function playSound(kind: SoundKind) {
  loadGrelots();
  const { sons, taps, ambiance } = getPrefs();
  if (!sons || ambiance === 'classique' || (kind === 'tap' && !taps)) return;
  const a = audio();
  if (!a) return;
  lastPlayed = performance.now();
  SOUNDS[ambiance][kind](a, a.currentTime + 0.01);
}

/** Fête (objectifs atteints, nouveau badge) : l'étoile du thème, puis la coche. */
export function playCelebration() {
  const { sons, ambiance } = getPrefs();
  if (!sons || ambiance === 'classique') return;
  const a = audio();
  if (!a) return;
  lastPlayed = performance.now() + 1500;
  const at = a.currentTime + 0.01;
  SOUNDS[ambiance].star(a, at);
  SOUNDS[ambiance].check(a, at + 1.2);
}

const CLICKABLE = 'button, a[href], [role="button"], [role="radio"], [role="tab"], input[type="checkbox"], select';

/**
 * Son léger à chaque appui sur un bouton. Écoute en fin de propagation : si l'action a déjà
 * joué son propre son (coche, étoile), on ne double pas.
 */
export function installTapSounds(): () => void {
  loadGrelots();
  const onClick = (e: MouseEvent) => {
    const el = e.target instanceof Element ? e.target.closest(CLICKABLE) : null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    if (performance.now() - lastPlayed < 150) return;
    playSound('tap');
  };
  document.addEventListener('click', onClick);
  return () => document.removeEventListener('click', onClick);
}
