import { capitalize, normalizeName } from './ingredients';
import type { Family } from './types';

/**
 * Ingrédients « placard » : toujours à la maison, ils ne partent pas dans les courses
 * quand une recette est ajoutée au menu. Liste de départ, modifiable dans les réglages.
 */
export const DEFAULT_PANTRY = ['Sel', 'Poivre', 'Huile', 'Vinaigre', 'Sucre', 'Farine', 'Moutarde', 'Curry', 'Cumin', 'Paprika', 'Herbes de Provence'];

export function pantryOf(family: Pick<Family, 'pantry'>): string[] {
  return family.pantry ?? DEFAULT_PANTRY;
}

/**
 * « Huile » couvre « Huile d’olive », « Sel » couvre « Sel fin » ;
 * mais « Poivre » ne couvre pas « Poivron ».
 */
export function isPantry(name: string, pantry: string[]): boolean {
  const n = normalizeName(name);
  if (!n) return false;
  return pantry.some((p) => {
    const k = normalizeName(p);
    return Boolean(k) && (n === k || n.startsWith(`${k} `));
  });
}

/** Ajoute des noms (séparés par des virgules) sans doublon ; renvoie null si rien de neuf. */
export function addToPantry(pantry: string[], raw: string): string[] | null {
  const next = [...pantry];
  for (const part of raw.split(',')) {
    const name = capitalize(part.replace(/\s+/g, ' '));
    if (!name || next.some((p) => normalizeName(p) === normalizeName(name))) continue;
    next.push(name);
  }
  return next.length > pantry.length ? next : null;
}
