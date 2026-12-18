import { useSyncExternalStore } from 'react';

/** Apparence : suit le téléphone (« auto ») ou forcée en clair ou en sombre. */
export type Appearance = 'auto' | 'light' | 'dark';
/** Thème de saison, choisi à la main. */
export type Ambiance = 'classique' | 'hiver' | 'printemps' | 'paques' | 'ete' | 'halloween' | 'noel';

/** Dans l'ordre de l'année. `fx` nomme ce que fait tomber (ou flotter) le décor animé. */
export const AMBIANCES: Array<{ id: Ambiance; label: string; swatch: [string, string]; fx: string }> = [
  { id: 'classique', label: 'Classique', swatch: ['#F5EFE6', '#B5532F'], fx: '' },
  { id: 'hiver', label: 'Hiver', swatch: ['#EEF3F7', '#2D6A9F'], fx: 'neige' },
  { id: 'printemps', label: 'Printemps', swatch: ['#8CBF7E', '#AD3F68'], fx: 'pétales' },
  { id: 'paques', label: 'Pâques', swatch: ['#F6C94C', '#7250AD'], fx: 'confettis' },
  { id: 'ete', label: 'Été', swatch: ['#F2B632', '#0D7184'], fx: 'reflets, lucioles la nuit' },
  { id: 'halloween', label: 'Halloween', swatch: ['#3B2A4A', '#E08A2E'], fx: 'feuilles' },
  { id: 'noel', label: 'Noël', swatch: ['#2F5D46', '#B23A2E'], fx: 'neige' },
];

const KEY = 'apparence';
const KEY_AMBIANCE = 'ambiance';
const KEY_DECOR = 'decor-anime';
const KEY_SONS = 'sons';
const KEY_TAPS = 'sons-boutons';
const KEY_VIBRATIONS = 'vibrations';

/** Couleur de la barre d'état du téléphone, accordée au fond de chaque thème. */
const BAR: Record<Ambiance, { light: string; dark: string }> = {
  classique: { light: '#F5EFE6', dark: '#1D1816' },
  hiver: { light: '#EEF3F7', dark: '#0F1720' },
  printemps: { light: '#F2F5EC', dark: '#151B14' },
  paques: { light: '#F8F4E8', dark: '#1A1724' },
  ete: { light: '#F6F1E5', dark: '#0E1B20' },
  halloween: { light: '#F6EEE4', dark: '#17121F' },
  noel: { light: '#F6F0E6', dark: '#14201A' },
};

// Module aussi importé par les tests (sans navigateur) : on ne touche à window qu'en sa présence.
const inBrowser = typeof window !== 'undefined';
const media = inBrowser ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const read = (key: string) => (inBrowser ? localStorage.getItem(key) : null);

export function getAppearance(): Appearance {
  const v = read(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export function getAmbiance(): Ambiance {
  const v = read(KEY_AMBIANCE);
  return AMBIANCES.find((a) => a.id === v)?.id ?? 'classique';
}

function isDark(a: Appearance): boolean {
  return a === 'dark' || (a === 'auto' && !!media?.matches);
}

function syncThemeColor() {
  const a = getAppearance();
  const bar = BAR[getAmbiance()];
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = a === 'auto' ? (m.media.includes('dark') ? bar.dark : bar.light) : isDark(a) ? bar.dark : bar.light;
  });
}

/* ------------------------------------------------------------------ */
/* Réglages d'ambiance partagés par les composants                     */
/* ------------------------------------------------------------------ */

export interface Prefs {
  ambiance: Ambiance;
  /** Décor animé (neige…). */
  decor: boolean;
  /** Petits sons des thèmes de saison. */
  sons: boolean;
  /** …y compris un son léger à chaque bouton. */
  taps: boolean;
  /** Petite vibration à la coche et à l'étoile (tous thèmes). */
  vibrations: boolean;
}

const listeners = new Set<() => void>();
let prefs: Prefs = readPrefs();

function readPrefs(): Prefs {
  return {
    ambiance: getAmbiance(),
    decor: read(KEY_DECOR) !== 'non',
    sons: read(KEY_SONS) === 'oui',
    taps: read(KEY_TAPS) !== 'non',
    vibrations: read(KEY_VIBRATIONS) !== 'non',
  };
}

function emit() {
  prefs = readPrefs();
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
  );
}

export function getPrefs(): Prefs {
  return prefs;
}

export function applyAppearance(a: Appearance) {
  if (a === 'auto') {
    localStorage.removeItem(KEY);
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem(KEY, a);
    document.documentElement.dataset.theme = a;
  }
  syncThemeColor();
}

export function applyAmbiance(a: Ambiance) {
  if (a === 'classique') {
    localStorage.removeItem(KEY_AMBIANCE);
    delete document.documentElement.dataset.ambiance;
  } else {
    localStorage.setItem(KEY_AMBIANCE, a);
    document.documentElement.dataset.ambiance = a;
  }
  syncThemeColor();
  emit();
}

export function setDecor(on: boolean) {
  localStorage.setItem(KEY_DECOR, on ? 'oui' : 'non');
  emit();
}

export function setSons(on: boolean) {
  localStorage.setItem(KEY_SONS, on ? 'oui' : 'non');
  emit();
}

export function setTaps(on: boolean) {
  localStorage.setItem(KEY_TAPS, on ? 'oui' : 'non');
  emit();
}

export function setVibrations(on: boolean) {
  localStorage.setItem(KEY_VIBRATIONS, on ? 'oui' : 'non');
  emit();
}

if (media) {
  media.addEventListener('change', syncThemeColor);
  syncThemeColor();
}
