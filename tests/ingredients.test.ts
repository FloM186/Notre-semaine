import { describe, expect, it } from 'vitest';
import {
  aggregateIngredients,
  formatQty,
  formatShoppingQty,
  guessAisle,
  ingredientsToText,
  itemId,
  normalizeName,
  parseIngredient,
  parseIngredients,
} from '../src/lib/ingredients';
import { seedRecipes } from '../src/lib/seed';

const p = (s: string) => {
  const r = parseIngredient(s);
  return r && { qty: r.qty, unit: r.unit, name: r.name };
};

describe('parseIngredient', () => {
  it('lit quantité, unité et nom', () => {
    expect(p('400 g pâtes')).toEqual({ qty: 400, unit: 'g', name: 'Pâtes' });
    expect(p('400g de pâtes')).toEqual({ qty: 400, unit: 'g', name: 'Pâtes' });
    expect(p('2 boîtes de pois chiches')).toEqual({ qty: 2, unit: 'boîte', name: 'Pois chiches' });
    expect(p('1 oignon')).toEqual({ qty: 1, unit: '', name: 'Oignon' });
    expect(p('6 œufs')).toEqual({ qty: 6, unit: '', name: 'Œufs' });
  });

  it('convertit en g et ml', () => {
    expect(p('1,5 kg pommes de terre')).toEqual({ qty: 1500, unit: 'g', name: 'Pommes de terre' });
    expect(p('20 cl crème')).toEqual({ qty: 200, unit: 'ml', name: 'Crème' });
    expect(p('1 L de lait')).toEqual({ qty: 1000, unit: 'ml', name: 'Lait' });
    expect(p('2 litres de lait')).toEqual({ qty: 2000, unit: 'ml', name: 'Lait' });
  });

  it('gère fractions, cuillères et apostrophes', () => {
    expect(p('1/2 citron')).toEqual({ qty: 0.5, unit: '', name: 'Citron' });
    expect(p('½ citron')).toEqual({ qty: 0.5, unit: '', name: 'Citron' });
    expect(p("3 c. à soupe d'huile d'olive")).toEqual({ qty: 3, unit: 'c. à s.', name: "Huile d'olive" });
    expect(p('1 càc sel')).toEqual({ qty: 1, unit: 'c. à c.', name: 'Sel' });
    expect(p('2 gousses d’ail')).toEqual({ qty: 2, unit: 'gousse', name: 'Ail' });
  });

  it("ne prend pas un mot pour une unité", () => {
    expect(p('3 grosses tomates')).toEqual({ qty: 3, unit: '', name: 'Grosses tomates' });
    expect(p('2 courgettes')).toEqual({ qty: 2, unit: '', name: 'Courgettes' });
  });

  it('accepte la quantité en fin de ligne', () => {
    expect(p('Lait 1 L')).toEqual({ qty: 1000, unit: 'ml', name: 'Lait' });
    expect(p('pâtes 500g')).toEqual({ qty: 500, unit: 'g', name: 'Pâtes' });
  });

  it('sans quantité', () => {
    expect(p('sel')).toEqual({ qty: 0, unit: '', name: 'Sel' });
    expect(p('Papier toilette')).toEqual({ qty: 0, unit: '', name: 'Papier toilette' });
    expect(parseIngredient('   ')).toBeNull();
  });
});

describe('normalisation et identifiants', () => {
  it('rapproche singulier, pluriel, accents et ligatures', () => {
    expect(normalizeName('Œufs')).toBe(normalizeName('oeuf'));
    expect(normalizeName('Oignons')).toBe(normalizeName('oignon'));
    expect(itemId('Pâtes', 'g')).toBe(itemId('pates', 'g'));
    expect(itemId('Riz', 'g')).toBe('riz--g');
    expect(itemId('Huile', 'c. à s.')).not.toContain('/');
  });
});

describe('formatage', () => {
  it('affiche des quantités lisibles', () => {
    expect(formatQty(400, 'g')).toBe('400 g');
    expect(formatQty(1500, 'g')).toBe('1,5 kg');
    expect(formatQty(200, 'ml')).toBe('20 cl');
    expect(formatQty(1000, 'ml')).toBe('1 L');
    expect(formatQty(2, 'boîte')).toBe('2 boîtes');
    expect(formatQty(0.5, '')).toBe('½');
    expect(formatQty(0, '')).toBe('');
  });

  it('arrondit au supérieur ce qui s’achète à l’unité', () => {
    expect(formatShoppingQty(1.5, '')).toBe('×2');
    expect(formatShoppingQty(0.5, '')).toBe('×1');
    expect(formatShoppingQty(1.2, 'boîte')).toBe('2 boîtes');
    expect(formatShoppingQty(450, 'g')).toBe('450 g');
  });

  it('fait l’aller-retour texte ↔ ingrédients', () => {
    const text = '400 g pâtes\n2 boîtes pois chiches\n½ citron\n20 cl crème\nsel';
    const ings = parseIngredients(text);
    expect(parseIngredients(ingredientsToText(ings))).toEqual(ings);
  });
});

describe('rayons', () => {
  it('devine le bon rayon', () => {
    expect(guessAisle('Lait de coco')).toBe('Épicerie');
    expect(guessAisle('Lait')).toBe('Crèmerie & œufs');
    expect(guessAisle('Sauce tomate')).toBe('Épicerie');
    expect(guessAisle('Tomates')).toBe('Fruits & légumes');
    expect(guessAisle('Pommes de terre')).toBe('Fruits & légumes');
    expect(guessAisle('Pâte brisée')).toBe('Crèmerie & œufs');
    expect(guessAisle('Pâtes')).toBe('Épicerie');
    expect(guessAisle('Blancs de poulet')).toBe('Boucherie & charcuterie');
    expect(guessAisle("Jus d'orange")).toBe('Boissons');
    expect(guessAisle('Papier toilette')).toBe('Hygiène & maison');
    expect(guessAisle('Truc inconnu')).toBe('Divers');
  });

  it('respecte la mémoire de la famille', () => {
    expect(guessAisle('Tofu', { tofu: 'Crèmerie & œufs' })).toBe('Crèmerie & œufs');
  });

  it('range toutes les recettes d’exemple', () => {
    for (const r of seedRecipes()) {
      for (const i of r.ingredients) expect(i.aisle, `${r.name} / ${i.name}`).not.toBe('Divers');
    }
  });
});

describe('aggregateIngredients', () => {
  it('additionne et met à l’échelle', () => {
    const ings = parseIngredients('2 œufs\n100 g farine\n1 oeuf\n10 cl lait');
    const agg = aggregateIngredients(ings, 2);
    expect(agg.find((a) => a.id === itemId('oeuf', ''))?.qty).toBe(6);
    expect(agg.find((a) => a.id === itemId('farine', 'g'))?.qty).toBe(200);
    expect(agg.find((a) => a.id === itemId('lait', 'ml'))?.qty).toBe(200);
    expect(agg).toHaveLength(3);
  });
});
