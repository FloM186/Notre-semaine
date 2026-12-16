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
    expect(md).toContain(
      '---\netiquettes:\n  - "Végé"\nfrequence: "Régulier"\nduree_min: 25\npersonnes: 4\ntags:\n  - "recette"\n  - "vege"\n  - "regulier"\n---',
    );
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
  const menu: MenuEntry[] = [
    { id: 'm1', week: '2026-W50', recipeId: 'r1', recipeName: 'Curry de pois chiches', servings: 4, contrib: [] },
    { id: 'm2', week: '2026-W50', recipeId: 'r9', recipeName: 'Miam composé', detail: 'Riz · Brocolis · Crevettes', servings: 4, contrib: [] },
  ];
  const agenda: AgendaItem[] = [
    { id: 'a1', week: '2026-W50', date: '2026-12-08', slot: 'soir', kind: 'meal', menuEntryId: 'm1', recipeId: 'r1' },
    { id: 'a2', week: '2026-W50', date: '2026-12-07', slot: 'matin', kind: 'sport', memberId: 'p', done: true },
    { id: 'a3', week: '2026-W50', date: '2026-12-07', slot: 'soir', kind: 'task', text: 'Ménage', done: false },
    { id: 'a4', week: '2026-W50', date: '2026-12-12', slot: 'soir', kind: 'date', note: 'Ciné puis resto', done: false },
    { id: 'a5', week: '2026-W50', date: '2026-12-13', slot: 'aprem', kind: 'family', done: true },
    { id: 'a6', week: '2026-W50', date: '2026-12-13', slot: 'matin', kind: 'custom', activityId: 'piscine', label: 'Piscine', memberId: 'p', done: false },
    { id: 'a7', week: '2026-W50', date: '2026-12-13', slot: 'soir', kind: 'custom', activityId: 'supprimee', label: 'Bowling', done: false },
  ];
  // Plus petite image JPEG valide (1 × 1 pixel).
  const PHOTO =
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  const files = buildBackup({
    family: { name: 'Famille Test', members: { p: papa }, activityTypes: { piscine: { id: 'piscine', label: 'Piscine', color: 0 } } },
    recipes: [
      recipe('r1', 'Curry de pois chiches', { frequency: 'favori', photo: PHOTO }),
      recipe('r2', 'Curry de pois chiches', { tag: '' }),
      recipe('r3', 'Tarte / quiche', { frequency: 'occasionnel' }),
    ],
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
        'Recettes/photos/Curry de pois chiches.jpg',
        'Semaines/2026-S50.md',
      ].sort(),
    );
  });

  it('enregistre la photo comme image et l’affiche dans la note', () => {
    const img = byPath.get('Recettes/photos/Curry de pois chiches.jpg');
    expect(img).toBeInstanceOf(Uint8Array);
    expect([...(img as Uint8Array).slice(0, 2)]).toEqual([0xff, 0xd8]);
    expect(byPath.get('Recettes/Curry de pois chiches.md')).toContain('# Curry de pois chiches\n\n![[Curry de pois chiches.jpg]]');
    expect(byPath.get('Recettes/Curry de pois chiches (2).md')).not.toContain('![[');
  });

  it('écrit la semaine avec liens, cases à cocher et étoiles', () => {
    const w = byPath.get('Semaines/2026-S50.md') as string;
    expect(w).toContain('# Semaine 50 · 7 – 13 déc. 2026');
    expect(w).toContain('- [[Curry de pois chiches]] · 4 pers.');
    expect(w).toContain('- Miam composé : Riz · Brocolis · Crevettes');
    expect(w).toContain('### Lundi 7 décembre\n\n- [x] Matin : Sport · Papa\n- [ ] Soir : Ménage');
    expect(w).toContain('### Mardi 8 décembre\n\n- Soir : [[Curry de pois chiches]]');
    expect(w).toContain('## Objectifs de la semaine');
    expect(w).toContain('- Papa : ★☆☆☆ (1/4) · sport 1/2, étirements 0/1, dates 0/1');
    expect(w).toContain('### Samedi 12 décembre\n\n- [ ] Soir : Date ❤️ — Ciné puis resto');
    expect(w).toContain('### Dimanche 13 décembre\n\n- [ ] Matin : Piscine · Papa\n- [x] Après-midi : Activité famille\n- [ ] Soir : Bowling');
  });

  it('relie les recettes depuis la note d’accueil', () => {
    const idx = byPath.get(INDEX_FILE) as string;
    expect(idx).toContain('# Famille Test');
    expect(idx).toContain('Sauvegarde du 14 décembre 2026 à 21:05 par Papa.');
    expect(idx).toContain('### Favoris\n\n- [[Curry de pois chiches]] · Végé');
    expect(idx).toContain('### Réguliers\n\n- [[Curry de pois chiches (2)]]');
    expect(idx).toContain('### Occasionnels\n\n- [[Tarte quiche]] · Végé');
    expect(idx).toContain('- [[2026-S50]] · 7 – 13 déc. 2026');
  });

  it('garde une sauvegarde JSON complète', () => {
    const json = JSON.parse(byPath.get(JSON_FILE) as string);
    expect(json.format).toBe('notre-semaine');
    expect(json.recettes).toHaveLength(3);
    expect(json.recettes[0]).not.toHaveProperty('photo');
    expect(json.recettes.find((r: Recipe) => r.id === 'r3').frequency).toBe('occasionnel');
    expect(json.agenda).toHaveLength(7);
    expect(json.recettes.find((r: Recipe) => r.id === 'r1').tags).toEqual(['Végé']);
    expect(json.agenda.find((a: AgendaItem) => a.id === 'a4').note).toBe('Ciné puis resto');
    expect(json.menu[0]).not.toHaveProperty('contrib');
  });
});

describe('recette à composer', () => {
  it('liste les choix possibles dans la note', () => {
    const md = recipeToMarkdown(
      recipe('m', 'Miam composé', {
        ingredients: [],
        compose: [
          { id: 'f', label: 'Féculents', options: ['Riz', 'Pâtes'] },
          { id: 's', label: 'Sauces', options: [] },
        ],
      }),
    );
    expect(md).toContain('## À composer\n\n- **Féculents** : Riz, Pâtes\n- **Sauces** : —');
    expect(md).not.toContain('## Ingrédients');
  });
});
