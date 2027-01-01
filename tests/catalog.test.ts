import { describe, expect, it } from 'vitest';
import { BREAKFAST_COMPOSE, catalogRecipes, DEFAULT_COMPOSE, missingFromCatalog } from '../src/lib/catalog';
import { guessAisle } from '../src/lib/ingredients';
import { byLastChecked, groupRows } from '../src/screens/Shopping';
import type { ShoppingItem } from '../src/lib/types';

describe('catalogue de recettes', () => {
  const all = catalogRecipes();

  it('contient les 15 recettes demandées', () => {
    expect(all.map((r) => r.name)).toEqual([
      'Miam composé',
      'Petits sandwichs bacon',
      'Petit-déj composé',
      'Galette de sarrasin',
      'Phở au saté',
      'Poulet sauce champignons',
      'Soupe au potiron',
      'Tartiflette',
      'Raclette',
      'Yakisoba',
      'Pâtes de Papa Lapin',
      'Saumon grillé',
      'Lentilles saucisses',
      'Riz cantonais',
      'Salade de pâtes au surimi',
    ]);
  });

  it('range chaque ingrédient et chaque choix dans un vrai rayon', () => {
    for (const r of all) for (const i of r.ingredients) expect(i.aisle, `${r.name} / ${i.name}`).not.toBe('Divers');
    for (const g of [...DEFAULT_COMPOSE, ...BREAKFAST_COMPOSE]) for (const o of g.options) expect(guessAisle(o), o).not.toBe('Divers');
  });

  it('petit-déj : un seul tag, en régulier ; petit-déj composé en 4 groupes', () => {
    const bacon = all.find((r) => r.name === 'Petits sandwichs bacon')!;
    expect(bacon.tags).toEqual(['Petit-déj']);
    expect(bacon.frequency).toBe('regulier');
    const pdj = all.find((r) => r.name === 'Petit-déj composé')!;
    expect(pdj.compose!.map((g) => g.label)).toEqual(['Céréales', 'Viennoiseries', 'Fruits', 'Boissons']);
  });

  it('a des étapes et 4 groupes de 6 ou 7 choix pour le Miam composé', () => {
    for (const r of all) expect(r.steps.length, r.name).toBeGreaterThanOrEqual(3);
    const miam = all.find((r) => r.name === 'Miam composé')!;
    expect(miam.compose!.map((g) => g.label)).toEqual(['Féculents', 'Légumes', 'Protéines', 'Sauces']);
    for (const g of miam.compose!) expect(g.options.length).toBeGreaterThanOrEqual(6);
  });

  it('ne propose pas une recette déjà présente, même écrite autrement', () => {
    const missing = missingFromCatalog([{ name: 'tartiflette' }, { name: 'Pho au sate' }, { name: 'Riz Cantonais' }]);
    expect(missing).toHaveLength(12);
    expect(missing.some((r) => r.name === 'Tartiflette')).toBe(false);
  });
});

describe('liste de courses sans quantités', () => {
  const item = (id: string, name: string, extra: Partial<ShoppingItem> = {}): ShoppingItem => ({
    id, key: id, name, unit: '', qty: 0, refs: 1, aisle: 'Épicerie', checked: false, sources: [], ...extra,
  });

  it('fusionne le même produit venu de deux recettes', () => {
    const rows = groupRows([
      item('riz--g', 'Riz', { unit: 'g', qty: 300, sources: ['Curry'] }),
      item('riz--u', 'riz', { sources: ['Miam composé'] }),
      item('pates--g', 'Pâtes'),
    ]);
    expect(rows).toHaveLength(2);
    const riz = rows.find((r) => r.key === 'riz')!;
    expect(riz.items).toHaveLength(2);
    expect(riz.sources).toEqual(['Curry', 'Miam composé']);
  });

  it('une ligne n’est cochée que si tout est pris', () => {
    const [row] = groupRows([item('a', 'Lait', { checked: true }), item('b', 'Lait')]);
    expect(row.checked).toBe(false);
  });

  it('range le panier par heure de coche, la plus récente en premier', () => {
    const at = (ms: number) => ({ toDate: () => new Date(ms) });
    const names = groupRows([
      item('a', 'Ail', { checked: true, checkedAt: 2000, updatedAt: at(9000) }), // modifié depuis : ne remonte pas
      item('b', 'Riz', { checked: true, checkedAt: 1000 }),
      item('c', 'Riz', { checked: true, checkedAt: 4000, unit: 'g' }), // même ligne que « Riz » : la coche la plus récente compte
      item('d', 'Pain', { checked: true, updatedAt: at(3000) }), // coché avant cette version
      item('f', 'Zeste', { checked: true }),
      item('e', 'Beurre', { checked: true }),
    ])
      .sort(byLastChecked)
      .map((r) => r.name);
    expect(names).toEqual(['Riz', 'Pain', 'Ail', 'Beurre', 'Zeste']);
  });
});
