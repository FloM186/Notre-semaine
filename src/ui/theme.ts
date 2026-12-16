import { useSyncExternalStore } from 'react';

/** Apparence : suit le téléphone (« auto ») ou forcée en clair ou en sombre. */
export type Appearance = 'auto' | 'light' | 'dark';
/** Thème de saison, choisi à la main. */
export type Ambiance = 'classique' | 'noel' | 'hiver';

export const AMBIANCES: Array<{ id: Ambiance; label: string; swatch: [string, string] }> = [
  { id: 'classique', label: 'Classique', swatch: ['#F5EFE6', '#B5532F'] },
  { id: 'noel', label: 'Noël', swatch: ['#2F5D46', '#B23A2E'] },
  { id: 'hiver', label: 'Hiver', swatch: ['#EEF3F7', '#2D6A9F'] },
];

const KEY = 'apparence';
const KEY_AMBIANCE = 'ambiance';
const KEY_DECOR = 'decor-anime';
const KEY_SONS = 'sons';

/** Couleur de la barre d'état du téléphone, accordée au fond de chaque thème. */
const BAR: Record<Ambiance, { light: string; dark: string }> = {
  classique: { light: '#F5EFE6', dark: '#1D1816' },
  noel: { light: '#F6F0E6', dark: '#14201A' },
  hiver: { light: '#EEF3F7', dark: '#0F1720' },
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
  return v === 'noel' || v === 'hiver' ? v : 'classique';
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
}

const listeners = new Set<() => void>();
let prefs: Prefs = readPrefs();

function readPrefs(): Prefs {
  return {
    ambiance: getAmbiance(),
    decor: read(KEY_DECOR) !== 'non',
    sons: read(KEY_SONS) === 'oui',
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

if (media) {
  media.addEventListener('change', syncThemeColor);
  syncThemeColor();
}
