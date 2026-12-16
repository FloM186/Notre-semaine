import { describe, expect, it } from 'vitest';
import { DEFAULT_PANTRY, addToPantry, isPantry, pantryOf } from '../src/lib/pantry';
import { rowQty } from '../src/screens/Shopping';

describe('placard', () => {
  it('reconnaît un ingrédient et ses variantes, sans faux positif', () => {
    const p = ['Sel', 'Poivre', 'Huile'];
    expect(isPantry('Sel', p)).toBe(true);
    expect(isPantry('sel fin', p)).toBe(true);
    expect(isPantry("Huile d'olive", p)).toBe(true);
    expect(isPantry('Huile d’olive', p)).toBe(true);
    expect(isPantry('Poivron', p)).toBe(false);
    expect(isPantry('Poivrons rouges', p)).toBe(false);
    expect(isPantry('Céleri', p)).toBe(false);
    expect(isPantry('Sel', [])).toBe(false);
  });

  it('liste de départ tant que la famille n’a rien réglé', () => {
    expect(pantryOf({})).toEqual(DEFAULT_PANTRY);
    expect(pantryOf({ pantry: [] })).toEqual([]);
  });

  it('ajoute sans doublon, plusieurs à la fois', () => {
    expect(addToPantry(['Sel'], 'sauce soja, bouillon')).toEqual(['Sel', 'Sauce soja', 'Bouillon']);
    expect(addToPantry(['Sel'], ' SEL ')).toBeNull();
    expect(addToPantry(['Sel'], '  ')).toBeNull();
  });
});

describe('quantités des courses', () => {
  it('cumule les unités différentes et ignore les quantités non précisées', () => {
    expect(rowQty({ items: [{ qty: 100, unit: 'g' }] })).toBe('100 g');
    expect(rowQty({ items: [{ qty: 900, unit: 'g' }, { qty: 2, unit: '' }] })).toBe('900 g + ×2');
    expect(rowQty({ items: [{ qty: 0, unit: '' }, { qty: 400, unit: 'ml' }] })).toBe('40 cl');
    expect(rowQty({ items: [{ qty: 0, unit: '' }] })).toBe('');
  });
});
