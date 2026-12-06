import { useMemo, useRef, useState } from 'react';
import {
  addRecipeToWeek,
  deleteRecipe,
  rememberAisles,
  removeMenuEntry,
  saveRecipe,
} from '../data/actions';
import { useFamily, type FamilyData } from '../data/store';
import {
  AISLES,
  formatQty,
  guessAisle,
  ingredientsToText,
  normalizeName,
  parseIngredients,
} from '../lib/ingredients';
import { RECIPE_COLORS, RECIPE_TAGS } from '../lib/seed';
import type { Recipe } from '../lib/types';
import { weekNumber } from '../lib/week';
import { ChevronRight, PlusIcon, SearchIcon } from '../ui/Icons';
import { ConfirmButton, Sheet, Stepper, useToast } from '../ui/kit';

function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** Ajoute au menu, avec un bouton « Annuler » dans le message. */
export function useAddToWeek() {
  const data = useFamily();
  const latest = useLatest<FamilyData>(data);
  const toast = useToast();
  return (recipe: Recipe, servings = recipe.servings || 4) => {
    const { entryId, count } = addRecipeToWeek(data.shop, data.week, recipe, servings);
    toast(`${recipe.name} au menu · ${count} article${count > 1 ? 's' : ''} en courses`, {
      label: 'Annuler',
      run: () => {
        const d = latest.current;
        const entry = d.menu.find((e) => e.id === entryId);
        if (entry) removeMenuEntry(d.shop, entry, d.agenda, d.menu);
      },
    });
    return entryId;
  };
}

function recipeMeta(r: Recipe): string {
  const parts = [];
  if (r.minutes) parts.push(`${r.minutes} min`);
  parts.push(`${r.ingredients.length} ingrédient${r.ingredients.length > 1 ? 's' : ''}`);
  return parts.join(' · ');
}

export function RecipesScreen() {
  const { recipes, menu, week } = useFamily();
  const addToWeek = useAddToWeek();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    menu.forEach((e) => m.set(e.recipeId, (m.get(e.recipeId) ?? 0) + 1));
    return m;
  }, [menu]);

  const tags = useMemo(() => [...new Set(recipes.map((r) => r.tag).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), [recipes]);
  const q = normalizeName(query);
  const filtered = recipes.filter(
    (r) =>
      (!tag || r.tag === tag) &&
      (!q || normalizeName(r.name).includes(q) || r.ingredients.some((i) => normalizeName(i.name).includes(q))),
  );
  const open = openId ? recipes.find((r) => r.id === openId) : undefined;

  return (
    <div className="stack">
      <label className="search">
        <SearchIcon size={20} />
        <span className="sr-only">Rechercher une recette</span>
        <input type="search" placeholder="Recette ou ingrédient" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      {tags.length > 1 && (
        <div className="chips" role="group" aria-label="Filtrer par catégorie">
          <button className="chip" aria-pressed={tag === null} onClick={() => setTag(null)}>
            Toutes
          </button>
          {tags.map((t) => (
            <button key={t} className="chip" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              {t}
            </button>
          ))}
        </div>
      )}

      <p className="hint">
        Touchez une recette pour l’ajouter au menu de la semaine {weekNumber(week)} : ses ingrédients partent dans les courses.
      </p>

      <div className="grid2">
        {filtered.map((r) => {
          const c = counts.get(r.id) ?? 0;
          return (
            <div key={r.id} className={`tile${c ? ' in-week' : ''}`} style={{ background: r.color }}>
              <button className="tile-main" onClick={() => addToWeek(r)} aria-label={`Ajouter ${r.name} au menu`}>
                <span className="tile-top">
                  <span className="tile-tag">{r.tag || 'Recette'}</span>
                  {c > 0 && <span className="tile-count">×{c}</span>}
                </span>
                <span className="tile-name">{r.name}</span>
                <span className="tile-meta">{recipeMeta(r)}</span>
              </button>
              <button className="tile-foot" onClick={() => setOpenId(r.id)}>
                Voir la recette
                <ChevronRight size={16} />
              </button>
            </div>
          );
        })}
        <button className="tile-new" onClick={() => setEditing('new')}>
          <PlusIcon size={28} />
          Nouvelle recette
        </button>
      </div>

      {recipes.length > 0 && filtered.length === 0 && <p className="hint">Aucune recette ne correspond.</p>}

      {open && (
        <RecipeSheet
          recipe={open}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setEditing(open);
          }}
        />
      )}
      {editing && (
        <RecipeEditor
          recipe={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            setEditing(null);
            setOpenId(id);
          }}
        />
      )}
    </div>
  );
}

function RecipeSheet({ recipe, onClose, onEdit }: { recipe: Recipe; onClose: () => void; onEdit: () => void }) {
  const { menu, week, shop, agenda, fid } = useFamily();
  const addToWeek = useAddToWeek();
  const toast = useToast();
  const base = recipe.servings || 4;
  const [servings, setServings] = useState(base);
  const factor = servings / base;
  const entries = menu.filter((e) => e.recipeId === recipe.id);

  return (
    <Sheet title={recipe.name} subtitle={[recipe.tag, recipe.minutes ? `${recipe.minutes} min` : ''].filter(Boolean).join(' · ')} onClose={onClose}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 800 }}>Personnes</span>
        <Stepper value={servings} min={1} max={20} onChange={setServings} label="Nombre de personnes" />
      </div>

      <div className="ing-list" style={{ background: recipe.color }}>
        <div className="section-title" style={{ margin: 0, color: 'var(--ink-2)' }}>
          Ingrédients
        </div>
        {recipe.ingredients.length === 0 && <span className="sub">Aucun ingrédient.</span>}
        {recipe.ingredients.map((i, k) => (
          <div className="ing-row" key={k}>
            <span>{i.name}</span>
            <span>{formatQty(i.qty * factor, i.unit)}</span>
          </div>
        ))}
      </div>

      {recipe.steps.length > 0 && (
        <div>
          <div className="section-title" style={{ margin: '0 0 8px' }}>
            Étapes
          </div>
          <ol className="steps">
            {recipe.steps.map((s, k) => (
              <li key={k}>{s}</li>
            ))}
          </ol>
        </div>
      )}

      <button
        className="btn btn-primary btn-block"
        onClick={() => {
          addToWeek(recipe, servings);
          onClose();
        }}
      >
        Ajouter au menu · semaine {weekNumber(week)}
      </button>

      {entries.length > 0 && (
        <div className="list-card">
          {entries.map((e) => (
            <div className="menu-row" key={e.id}>
              <div className="grow" style={{ flex: 1 }}>
                <div style={{ fontWeight: 800 }}>Au menu cette semaine</div>
                <div className="sub">Pour {e.servings} personne{e.servings > 1 ? 's' : ''}</div>
              </div>
              <ConfirmButton
                className="btn"
                label="Retirer"
                confirmLabel="Confirmer"
                onConfirm={() => {
                  removeMenuEntry(shop, e, agenda, menu);
                  toast('Retiré du menu · courses mises à jour');
                }}
              />
            </div>
          ))}
        </div>
      )}

      <div className="row">
        <button className="btn grow" onClick={onEdit}>
          Modifier
        </button>
        <ConfirmButton
          label="Supprimer"
          confirmLabel="Vraiment supprimer ?"
          onConfirm={() => {
            deleteRecipe(fid, recipe.id);
            toast(`Recette « ${recipe.name} » supprimée`);
            onClose();
          }}
        />
      </div>
    </Sheet>
  );
}

function RecipeEditor({ recipe, onClose, onSaved }: { recipe: Recipe | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { fid, user, family, recipes } = useFamily();
  const toast = useToast();
  const [name, setName] = useState(recipe?.name ?? '');
  const [tag, setTag] = useState(recipe?.tag ?? '');
  const [minutes, setMinutes] = useState(recipe?.minutes ? String(recipe.minutes) : '');
  const [servings, setServings] = useState(recipe?.servings ?? 4);
  const [color, setColor] = useState(recipe?.color ?? RECIPE_COLORS[recipes.length % RECIPE_COLORS.length]);
  const [ingText, setIngText] = useState(recipe ? ingredientsToText(recipe.ingredients) : '');
  const [stepsText, setStepsText] = useState(recipe ? recipe.steps.join('\n') : '');
  const [touched, setTouched] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const stored = useMemo(
    () => Object.fromEntries((recipe?.ingredients ?? []).map((i) => [normalizeName(i.name), i.aisle])),
    [recipe],
  );
  const parsed = useMemo(
    () =>
      parseIngredients(ingText, family.aisleMemory).map((i) => {
        const k = normalizeName(i.name);
        return { ...i, aisle: touched[k] ?? stored[k] ?? i.aisle };
      }),
    [ingText, family.aisleMemory, touched, stored],
  );

  const save = () => {
    const n = name.trim();
    if (!n) {
      setError('Donnez un nom à la recette.');
      return;
    }
    const steps = stepsText
      .split('\n')
      .map((s) => s.trim().replace(/^\d+[.)]\s*/, ''))
      .filter(Boolean);
    const id = saveRecipe(fid, user.uid, {
      id: recipe?.id,
      name: n,
      tag: tag.trim(),
      minutes: parseInt(minutes, 10) || null,
      servings,
      color,
      ingredients: parsed,
      steps,
      createdBy: recipe?.createdBy,
    });
    const learned: Record<string, string> = {};
    for (const i of parsed) {
      const k = normalizeName(i.name);
      if (touched[k] && touched[k] !== guessAisle(i.name, family.aisleMemory)) learned[i.name] = touched[k];
    }
    rememberAisles(fid, learned);
    toast(recipe ? 'Recette mise à jour' : `Recette « ${n} » créée`);
    onSaved(id);
  };

  return (
    <Sheet title={recipe ? 'Modifier la recette' : 'Nouvelle recette'} onClose={onClose} tall>
      <label className="field">
        Nom
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Gratin de courgettes" />
      </label>
      {error && (
        <p role="alert" style={{ color: 'var(--danger)', margin: 0, fontWeight: 700 }}>
          {error}
        </p>
      )}

      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="field grow">
          Catégorie
          <input className="input" list="recipe-tags" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Rapide, Végé…" />
          <datalist id="recipe-tags">
            {RECIPE_TAGS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        <label className="field" style={{ width: 110 }}>
          Minutes
          <input className="input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} placeholder="30" />
        </label>
      </div>

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 800, fontSize: 14 }}>Pour combien de personnes</span>
        <Stepper value={servings} min={1} max={20} onChange={setServings} label="Personnes" />
      </div>

      <div className="field">
        Couleur de la tuile
        <div className="swatches" role="radiogroup" aria-label="Couleur de la tuile">
          {RECIPE_COLORS.map((c, k) => (
            <button
              key={c}
              className="swatch"
              role="radio"
              aria-checked={color === c}
              aria-label={`Couleur ${k + 1}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>

      <label className="field">
        Ingrédients, un par ligne
        <textarea
          className="textarea"
          rows={5}
          value={ingText}
          onChange={(e) => setIngText(e.target.value)}
          placeholder={'600 g courgettes\n20 cl crème\n100 g gruyère râpé\n1 gousse d’ail'}
        />
      </label>

      {parsed.length > 0 && (
        <div className="parsed" aria-label="Ingrédients reconnus">
          <div className="sub">Reconnu, avec le rayon pour les courses :</div>
          {parsed.map((i, k) => (
            <div className="parsed-row" key={k}>
              <span>
                {i.name}
                {i.qty > 0 && <span className="sub"> · {formatQty(i.qty, i.unit)}</span>}
              </span>
              <select
                className="select"
                aria-label={`Rayon pour ${i.name}`}
                value={i.aisle}
                onChange={(e) => setTouched({ ...touched, [normalizeName(i.name)]: e.target.value })}
              >
                {AISLES.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      <label className="field">
        Étapes courtes, une par ligne
        <textarea
          className="textarea"
          rows={4}
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          placeholder={'Couper les courgettes en rondelles\nGratiner 25 min à 200 °C'}
        />
      </label>

      <button className="btn btn-primary btn-block" onClick={save}>
        Enregistrer la recette
      </button>
    </Sheet>
  );
}
