import { describe, expect, it } from 'vitest';
import { GROCERIES } from '../src/lib/groceries';
import { guessAisle, normalizeName } from '../src/lib/ingredients';
import { frequentItems, suggestItems, type HistoryEntry } from '../src/lib/suggest';

const names = (q: string, opts: Parameters<typeof suggestItems>[1] = {}) => suggestItems(q, opts).map((s) => s.name);

describe('produits courants', () => {
  it('compte près de 300 produits, chacun dans son rayon', () => {
    const all = Object.values(GROCERIES).flat();
    expect(all.length).toBeGreaterThan(250);
    expect(new Set(all.map(normalizeName)).size).toBe(all.length);
    for (const [aisle, list] of Object.entries(GROCERIES)) for (const n of list) expect(guessAisle(n), n).toBe(aisle);
  });
});

describe('suggestions', () => {
  it('« la » propose lait, laitue, lardons, lasagnes', () => {
    const out = names('la');
    expect(out).toEqual(expect.arrayContaining(['Lait', 'Laitue', 'Lardons', 'Lasagnes']));
    expect(out[0]).toBe('Lait');
  });

  it('cherche aussi au début des autres mots', () => {
    expect(names('terre')).toContain('Pommes de terre');
    expect(names('choc', { limit: 10 })).toEqual(expect.arrayContaining(['Chocolat', 'Pains au chocolat']));
  });

  it('ignore accents, majuscules, pluriel et quantité', () => {
    expect(names('oeuf')).toContain('Œufs');
    expect(names('PÂTES')).toContain('Pâtes');
    expect(names('2 L lai')).toContain('Lait');
  });

  it('met en premier ce que la famille achète', () => {
    const history: Record<string, HistoryEntry> = { 'lait d amande': { name: 'Lait d’amande', n: 5 } };
    expect(names('la', { history })[0]).toBe('Lait d’amande');
    expect(names('sauce de', { extra: ['Sauce de Maman Lapin'] })[0]).toBe('Sauce de Maman Lapin');
  });

  it('écarte ce qui est déjà sur la liste', () => {
    expect(names('lait', { exclude: new Set(['lait']) })).not.toContain('Lait');
  });

  it('articles fréquents : les plus ajoutés d’abord, hors liste', () => {
    const history: Record<string, HistoryEntry> = {
      pain: { name: 'Pain', n: 8, last: 1 },
      lait: { name: 'Lait', n: 3, last: 2 },
      oeuf: { name: 'Œufs', n: 3, last: 5 },
    };
    expect(frequentItems(history, new Set(['lait'])).map((s) => s.name)).toEqual(['Pain', 'Œufs']);
  });
});
