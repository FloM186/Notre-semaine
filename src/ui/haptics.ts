import { getPrefs } from './theme';

/**
 * Petites vibrations (Android) : un retour au toucher, même téléphone en silencieux.
 * Désactivables dans Réglages › Apparence. Sans effet là où le téléphone ne vibre pas.
 */
const PATTERNS = {
  check: 12,
  swipe: 8,
  star: [18, 40, 18],
  fete: [30, 60, 30, 60, 60],
} as const;

export type HapticKind = keyof typeof PATTERNS;

export function vibrate(kind: HapticKind) {
  if (!getPrefs().vibrations || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    navigator.vibrate(PATTERNS[kind] as number | number[]);
  } catch {
    /* refusé par le navigateur (pas encore d'appui sur la page) */
  }
}
