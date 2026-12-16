import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseIngredients } from '../src/lib/ingredients';
import { buildBackup, recipeToMarkdown } from '../src/lib/markdown';
import { parseRecipeNote, planRestore, readBackupJson, readBackupZip, RestoreError } from '../src/lib/restore';
import type { AgendaItem, Member, MenuEntry, Recipe } from '../src/lib/types';

const recipe = (id: string, name: string, extra: Partial<Recipe> = {}): Recipe => ({
  id,
  name,
  tag: 'Végé',
  tags: ['Végé', 'Rapide'],
  frequency: 'favori',
  minutes: 25,
  servings: 4,
  color: '#fff',
  ingredients: parseIngredients('2 boîtes pois chiches\n40 cl lait de coco\n½ citron\nsel'),
  steps: ['Faire dorer l’oignon.', 'Ajouter le reste.'],
  ...extra,
});
const papa: Member = { id: 'p', name: 'Papa', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 1 } };
const lina: Member = { id: 'k', name: 'Lina', color: '#111', uid: null, quotas: { sport: 1, stretch: 0 } };
const at = new Date('2026-12-14T20:08:00Z');

function backupFiles() {
  const menu: MenuEntry[] = [{ id: 'm1', week: '2026-W51', recipeId: 'r1', recipeName: 'Curry', servings: 4, contrib: [] }];
  const agenda: AgendaItem[] = [
    { id: 'a1', week: '2026-W51', date: '2026-12-14', slot: 'soir', kind: 'meal', menuEntryId: 'm1', recipeId: 'r1' },
    { id: 'a2', week: '2026-W51', date: '2026-12-15', slot: 'matin', kind: 'sport', memberId: 'k', done: true },
  ];
  return buildBackup({
    family: { name: 'Famille', members: { p: papa, k: lina }, pantry: ['Sel', 'Huile'] },
    recipes: [recipe('r1', 'Curry'), recipe('r2', 'Tarte aux poireaux', { photo: `data:image/jpeg;base64,${btoa('JPEGDATA')}` })],
    menu,
    agenda,
    exportedAt: at,
    exportedBy: 'Papa',
  });
}

describe('lecture d’une sauvegarde', () => {
  it('relit le JSON écrit par la sauvegarde, avec date, auteur et placard', () => {
    const json = backupFiles().find((f) => f.path.endsWith('sauvegarde.json'))!;
    const b = readBackupJson(json.content as string);
    expect(b.savedAt?.toISOString()).toBe(at.toISOString());
    expect(b.savedBy).toBe('Papa');
    expect(b.recipes.map((r) => r.name)).toEqual(['Curry', 'Tarte aux poireaux']);
    expect(b.recipes[0]).toMatchObject({ tags: ['Végé', 'Rapide'], frequency: 'favori', servings: 4 });
    expect(b.pantry).toEqual(['Sel', 'Huile']);
    expect(b.menu).toHaveLength(1);
    expect(b.agenda).toHaveLength(2);
  });

  it('retrouve JSON et photos dans un zip (copie téléchargée ou dossier Dropbox)', () => {
    const files = Object.fromEntries(
      backupFiles().map((f) => [`Notre semaine/${f.path}`, typeof f.content === 'string' ? strToU8(f.content) : f.content]),
    );
    const b = readBackupZip(files);
    expect(b.photos.size).toBe(1);
    expect(atob(b.photos.get('r2')!.split(',')[1])).toBe('JPEGDATA');
  });

  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => readBackupJson('{"a":1}')).toThrow(RestoreError);
    expect(() => readBackupJson('pas du json')).toThrow(RestoreError);
    expect(() => readBackupZip({ 'x.txt': strToU8('x') })).toThrow(/Aucune sauvegarde/);
  });
});

describe('plan de restauration', () => {
  const b = readBackupJson(backupFiles().find((f) => f.path.endsWith('sauvegarde.json'))!.content as string);

  it('repère les recettes absentes, sans doublon par nom', () => {
    const plan = planRestore(b, { recipes: [{ id: 'autre', name: 'curry' }], members: [papa] });
    expect(plan.missing.map((r) => r.name)).toEqual(['Tarte aux poireaux']);
    expect(plan.recipeIds.get('r1')).toBe('autre');
    expect(plan.weeks).toBe(1);
  });

  it('recrée les profils enfants disparus et retrouve les comptes par prénom', () => {
    const papa2: Member = { ...papa, id: 'nouvel-uid', uid: 'nouvel-uid' };
    const plan = planRestore(b, { recipes: [], members: [papa2] });
    expect(plan.memberIds.get('p')).toBe('nouvel-uid');
    expect(plan.children.map((m) => m.name)).toEqual(['Lina']);
    expect(plan.missing).toHaveLength(2);
  });
});

describe('note Obsidian → recette', () => {
  it('relit une note produite par la sauvegarde', () => {
    const md = recipeToMarkdown(recipe('r1', 'Curry de pois chiches', { minutes: 30, servings: 2 }));
    const r = parseRecipeNote(md, 'Curry de pois chiches.md')!;
    expect(r.name).toBe('Curry de pois chiches');
    expect(r.tags).toEqual(['Végé', 'Rapide']);
    expect(r.frequency).toBe('favori');
    expect(r.minutes).toBe(30);
    expect(r.servings).toBe(2);
    expect(r.ingredients.map((i) => i.name)).toEqual(['Pois chiches', 'Lait de coco', 'Citron', 'Sel']);
    expect(r.ingredients[1]).toMatchObject({ qty: 400, unit: 'ml' });
    expect(r.steps).toEqual(['Faire dorer l’oignon.', 'Ajouter le reste.']);
  });

  it('lit une note écrite à la main, sans en-tête', () => {
    const md = `# Gâteau au yaourt

Recette de mamie.

## Ingrédients
- [ ] 1 pot de yaourt
* 3 œufs
- 200 g de farine

## Préparation
1. Tout mélanger.
2) Cuire 35 min à 180 °C.
`;
    const r = parseRecipeNote(md, 'gateau.md')!;
    expect(r.name).toBe('Gâteau au yaourt');
    expect(r.ingredients.map((i) => `${i.qty} ${i.unit} ${i.name}`)).toEqual(['1 pot Yaourt', '3  Œufs', '200 g Farine']);
    expect(r.steps).toEqual(['Tout mélanger.', 'Cuire 35 min à 180 °C.']);
    expect(r.frequency).toBe('regulier');
    expect(r.servings).toBe(4);
  });

  it('sans titre ni sections : le nom du fichier, les puces et les étapes numérotées', () => {
    const r = parseRecipeNote('- 2 tomates\n- 1 mozzarella\n1. Couper.\n2. Servir.', 'Salade caprese.md')!;
    expect(r.name).toBe('Salade caprese');
    expect(r.ingredients.map((i) => i.name)).toEqual(['Tomates', 'Mozzarella']);
    expect(r.steps).toEqual(['Couper.', 'Servir.']);
  });

  it('relit une recette à composer', () => {
    const md = recipeToMarkdown(
      recipe('r9', 'Miam composé', { compose: [{ id: 'g1', label: 'Féculents', options: ['Riz', 'Pâtes'] }, { id: 'g2', label: 'Sauces', options: [] }] }),
    );
    const r = parseRecipeNote(md, 'Miam composé.md')!;
    expect(r.compose).toEqual([
      { id: 'g1', label: 'Féculents', options: ['Riz', 'Pâtes'] },
      { id: 'g2', label: 'Sauces', options: [] },
    ]);
  });
});
