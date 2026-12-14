import { describe, expect, it } from 'vitest';
import { headerSafeJson, normalizeFolder } from '../src/data/dropbox';
import { parseIngredients } from '../src/lib/ingredients';
import { buildBackup, INDEX_FILE, JSON_FILE, recipeToMarkdown, safeFileName } from '../src/lib/markdown';
import type { AgendaItem, Member, MenuEntry, Recipe } from '../src/lib/types';

const recipe = (id: string, name: string, extra: Partial<Recipe> = {}): Recipe => ({
  id,
  name,
  tag: 'Végé',
  minutes: 25,
  servings: 4,
  color: '#fff',
  ingredients: parseIngredients('2 boîtes pois chiches\n40 cl lait de coco\n½ citron\nsel'),
  steps: ['Faire dorer l’oignon.', 'Ajouter le reste.'],
  ...extra,
});

const papa: Member = { id: 'p', name: 'Papa', color: '#000', uid: 'p', quotas: { sport: 2, stretch: 1 } };

describe('recipeToMarkdown', () => {
  it('produit une note Obsidian lisible et réimportable', () => {
    const md = recipeToMarkdown(recipe('r1', 'Curry de pois chiches'));
    expect(md).toContain('---\ncategorie: "Végé"\nduree_min: 25\npersonnes: 4\ntags:\n  - "recette"\n  - "vege"\n---');
    expect(md).toContain('# Curry de pois chiches');
    expect(md).toContain('## Ingrédients (4 personnes)');
    expect(md).toContain('- 2 boîtes pois chiches\n- 40 cl lait de coco\n- ½ citron\n- Sel');
    expect(md).toContain('## Étapes\n\n1. Faire dorer l’oignon.\n2. Ajouter le reste.');
    // Les lignes d'ingrédients se relisent telles quelles.
    const lines = md.split('\n').filter((l) => l.startsWith('- ') && !l.includes('"')).map((l) => l.slice(2));
    expect(parseIngredients(lines.join('\n'))).toEqual(recipe('r1', 'x').ingredients);
  });
});

describe('noms de fichiers', () => {
  it('retire les caractères interdits', () => {
    expect(safeFileName('Tarte: pommes/poires #2 [maison]')).toBe('Tarte pommes poires 2 maison');
    expect(safeFileName('   ')).toBe('Sans titre');
    expect(safeFileName('.cache')).toBe('cache');
  });

  it('normalise le dossier Dropbox', () => {
    expect(normalizeFolder('Obsidian/Mon coffre/')).toBe('/Obsidian/Mon coffre');
    expect(normalizeFolder('/a/../b')).toBe('/a/b');
    expect(normalizeFolder('')).toBe('/Notre semaine');
  });

  it('échappe les accents dans l’en-tête Dropbox', () => {
    const h = headerSafeJson({ path: '/Recettes/Pâtes bolognaise.md' });
    expect(h).toBe('{"path":"/Recettes/P\\u00e2tes bolognaise.md"}');
    expect(JSON.parse(h).path).toBe('/Recettes/Pâtes bolognaise.md');
  });
});

describe('buildBackup', () => {
  const menu: MenuEntry[] = [{ id: 'm1', week: '2026-W50', recipeId: 'r1', recipeName: 'Curry de pois chiches', servings: 4, contrib: [] }];
  const agenda: AgendaItem[] = [
    { id: 'a1', week: '2026-W50', date: '2026-12-08', slot: 'soir', kind: 'meal', menuEntryId: 'm1', recipeId: 'r1' },
    { id: 'a2', week: '2026-W50', date: '2026-12-07', slot: 'matin', kind: 'sport', memberId: 'p', done: true },
    { id: 'a3', week: '2026-W50', date: '2026-12-07', slot: 'soir', kind: 'task', text: 'Ménage', done: false },
  ];
  const files = buildBackup({
    family: { name: 'Famille Test', members: { p: papa } },
    recipes: [recipe('r1', 'Curry de pois chiches'), recipe('r2', 'Curry de pois chiches', { tag: '' }), recipe('r3', 'Tarte / quiche')],
    menu,
    agenda,
    exportedAt: new Date(2026, 11, 14, 21, 5),
    exportedBy: 'Papa',
  });
  const byPath = new Map(files.map((f) => [f.path, f.content]));

  it('crée une note par recette, par semaine, l’accueil et le JSON', () => {
    expect([...byPath.keys()].sort()).toEqual(
      [
        '.notre-semaine/sauvegarde.json',
        'Notre semaine.md',
        'Recettes/Curry de pois chiches (2).md',
        'Recettes/Curry de pois chiches.md',
        'Recettes/Tarte quiche.md',
        'Semaines/2026-S50.md',
      ].sort(),
    );
  });

  it('écrit la semaine avec liens, cases à cocher et étoiles', () => {
    const w = byPath.get('Semaines/2026-S50.md')!;
    expect(w).toContain('# Semaine 50 · 7 – 13 déc. 2026');
    expect(w).toContain('- [[Curry de pois chiches]] · 4 pers.');
    expect(w).toContain('### Lundi 7 décembre\n\n- [x] Matin : Sport · Papa\n- [ ] Soir : Ménage');
    expect(w).toContain('### Mardi 8 décembre\n\n- Soir : [[Curry de pois chiches]]');
    expect(w).toContain('- Papa : ★☆☆ (1/3) · sport 1/2, étirements 0/1');
  });

  it('relie les recettes depuis la note d’accueil', () => {
    const idx = byPath.get(INDEX_FILE)!;
    expect(idx).toContain('# Famille Test');
    expect(idx).toContain('Sauvegarde du 14 décembre 2026 à 21:05 par Papa.');
    expect(idx).toContain('### Végé\n\n- [[Curry de pois chiches]]');
    expect(idx).toContain('- [[Curry de pois chiches (2)]]');
    expect(idx).toContain('- [[2026-S50]] · 7 – 13 déc. 2026');
  });

  it('garde une sauvegarde JSON complète', () => {
    const json = JSON.parse(byPath.get(JSON_FILE)!);
    expect(json.format).toBe('notre-semaine');
    expect(json.recettes).toHaveLength(3);
    expect(json.agenda).toHaveLength(3);
    expect(json.menu[0]).not.toHaveProperty('contrib');
  });
});
