import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMemo, useRef, useState } from 'react';
import {
  addRecipeToWeek,
  addRecipes,
  deleteRecipe,
  rememberAisles,
  removeMenuEntry,
  reorderRecipes,
  restoreMenuEntry,
  restoreRecipe,
  saveRecipe,
  updateRecipe,
} from '../data/actions';
import { useFamily, type FamilyData } from '../data/store';
import { FREQUENCIES, compareRecipes, frequencyLabel, frequencyOf, recipeTags } from '../lib/activities';
import {
  AISLES,
  formatQty,
  guessAisle,
  ingredientsToText,
  normalizeName,
  parseIngredient,
  parseIngredients,
} from '../lib/ingredients';
import { CATALOG_VERSION, DEFAULT_COMPOSE, missingFromCatalog } from '../lib/catalog';
import { isPantry, pantryOf } from '../lib/pantry';
import { compressPhoto } from '../lib/photo';
import { RECIPE_COLORS, RECIPE_TAGS } from '../lib/seed';
import type { ComposeGroup, Frequency, Ingredient, MenuEntry, Recipe } from '../lib/types';
import { weekNumber } from '../lib/week';
import { BulbIcon, ChevronRight, CloseIcon, PlusIcon, SearchIcon } from '../ui/Icons';
import { Sheet, Stepper, tint, useToast } from '../ui/kit';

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
  return (recipe: Recipe, servings = recipe.servings || 4, composed?: { ingredients: Ingredient[]; detail: string }) => {
    const { entryId, count, pantry } = addRecipeToWeek(data.shop, data.week, recipe, servings, composed, pantryOf(data.family));
    const check = pantry.length ? `. Placard à vérifier : ${pantry.map((n) => n.toLowerCase()).join(', ')}` : '';
    toast(`${recipe.name} au menu · ${count} article${count > 1 ? 's' : ''} en courses${check}`, {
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

/** Retire du menu, avec « Annuler » : la recette revient avec ses créneaux et ses courses. */
export function useRemoveFromMenu() {
  const data = useFamily();
  const latest = useLatest<FamilyData>(data);
  const toast = useToast();
  return (entry: MenuEntry) => {
    const placed = data.agenda.filter((a) => a.menuEntryId === entry.id);
    removeMenuEntry(data.shop, entry, data.agenda, data.menu);
    toast(`${entry.recipeName} retiré du menu · courses mises à jour`, {
      label: 'Annuler',
      run: () => {
        const d = latest.current;
        restoreMenuEntry(d.shop, d.user.uid, entry, placed, d.recipesById.get(entry.recipeId), pantryOf(d.family), d.family.aisleMemory);
      },
    });
  };
}

function recipeMeta(r: Recipe): string {
  const parts = [frequencyLabel(frequencyOf(r))];
  if (r.minutes) parts.push(`${r.minutes} min`);
  else parts.push(`${r.ingredients.length} ingr.`);
  return parts.join(' · ');
}

/** Recettes d'une section, dans l'ordre choisi. */
function sectionOf(recipes: Recipe[], f: Frequency): Recipe[] {
  return recipes.filter((r) => frequencyOf(r) === f).sort(compareRecipes);
}

/** Nouvelles positions (10, 20, 30…) pour une section réordonnée ; seules celles qui changent sont écrites. */
function orderUpdates(list: Recipe[]) {
  return list.map((r, i) => ({ id: r.id, order: (i + 1) * 10 })).filter((u, i) => list[i].order !== u.order);
}

/* ------------------------------------------------------------------ */
/* Écran                                                               */
/* ------------------------------------------------------------------ */

export function RecipesScreen() {
  const { recipes, menu, fid } = useFamily();
  const addToWeek = useAddToWeek();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [freq, setFreq] = useState<Frequency | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null);
  const [composing, setComposing] = useState<Recipe | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSeen, setCatalogSeen] = useState(() => localStorage.getItem('catalogue-vu') === String(CATALOG_VERSION));
  const missing = useMemo(() => missingFromCatalog(recipes), [recipes]);
  const lastDrag = useRef(0);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
  );

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    menu.forEach((e) => m.set(e.recipeId, (m.get(e.recipeId) ?? 0) + 1));
    return m;
  }, [menu]);

  const tags = useMemo(() => [...new Set(recipes.flatMap(recipeTags))].sort((a, b) => a.localeCompare(b, 'fr')), [recipes]);
  const q = normalizeName(query);
  const filtered = recipes.filter(
    (r) =>
      (!tag || recipeTags(r).includes(tag)) &&
      (!freq || frequencyOf(r) === freq) &&
      (!q || normalizeName(r.name).includes(q) || r.ingredients.some((i) => normalizeName(i.name).includes(q))),
  );
  const sections = FREQUENCIES.map((f) => ({ ...f, items: sectionOf(filtered, f.id) })).filter((s) => s.items.length);
  const canReorder = !q && !tag;
  const filtersOn = Boolean(tag || freq);
  const open = openId ? recipes.find((r) => r.id === openId) : undefined;

  const onDragEnd = (e: DragEndEvent) => {
    lastDrag.current = Date.now();
    const overId = String(e.over?.id ?? '');
    const activeId = String(e.active.id);
    if (!overId || overId === activeId) return;
    const from = sections.find((s) => s.items.some((r) => r.id === activeId));
    const to = sections.find((s) => s.items.some((r) => r.id === overId));
    if (!from || !to) return;
    if (from.id === to.id) {
      const ids = from.items.map((r) => r.id);
      reorderRecipes(fid, orderUpdates(arrayMove(from.items, ids.indexOf(activeId), ids.indexOf(overId))));
      return;
    }
    // Déposée dans une autre section : la recette change de fréquence et prend la place visée.
    const moved = from.items.find((r) => r.id === activeId)!;
    const list = [...to.items];
    list.splice(list.findIndex((r) => r.id === overId), 0, moved);
    const updates = orderUpdates(list).filter((u) => u.id !== activeId);
    reorderRecipes(fid, updates);
    updateRecipe(fid, activeId, { frequency: to.id, order: (list.findIndex((r) => r.id === activeId) + 1) * 10 });
    toast(`${moved.name} rangée dans les ${to.plural.toLowerCase()}`);
  };

  // Un clic qui suit immédiatement un glisser-déposer ne doit pas ajouter la recette au menu.
  const clickAllowed = () => Date.now() - lastDrag.current > 400;

  return (
    <div className="stack">
      <label className="search">
        <SearchIcon size={20} />
        <span className="sr-only">Rechercher une recette</span>
        <input type="search" placeholder="Recette ou ingrédient" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      <div className="filter-row">
        <div className="filter-head">
          <span className="filter-label">Fréquence</span>
          <button className="btn btn-small" onClick={() => setEditing('new')}>
            <PlusIcon size={16} />
            Nouvelle recette
          </button>
        </div>
        <div className="chips" role="group" aria-label="Filtrer par fréquence">
          <button className="chip" aria-pressed={freq === null} onClick={() => setFreq(null)}>
            Toutes
          </button>
          {FREQUENCIES.map((f) => (
            <button key={f.id} className="chip" aria-pressed={freq === f.id} onClick={() => setFreq(freq === f.id ? null : f.id)}>
              {f.plural}
            </button>
          ))}
        </div>
      </div>
      {tags.length > 0 && (
        <div className="filter-row">
          <span className="filter-label">Étiquettes</span>
          <div className="chips" role="group" aria-label="Filtrer par étiquette">
            <button className="chip" aria-pressed={tag === null} onClick={() => setTag(null)}>
              Toutes
            </button>
            {tags.map((t) => (
              <button key={t} className="chip" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
      {filtersOn && (
        <button
          className="link-btn"
          onClick={() => {
            setTag(null);
            setFreq(null);
          }}
        >
          Effacer les filtres
        </button>
      )}

      {missing.length > 0 && !catalogSeen && (
        <div className="card stack catalog-banner">
          <div style={{ fontWeight: 800 }}>
            {missing.length} idée{missing.length > 1 ? 's' : ''} de recette{missing.length > 1 ? 's' : ''} à ajouter
          </div>
          <p className="hint" style={{ margin: 0 }}>
            {missing
              .slice(0, 4)
              .map((r) => r.name)
              .join(', ')}
            {missing.length > 4 ? '…' : ''}
          </p>
          <div className="row">
            <button className="btn btn-primary grow" onClick={() => setCatalogOpen(true)}>
              Voir les idées
            </button>
            <button
              className="btn"
              onClick={() => {
                localStorage.setItem('catalogue-vu', String(CATALOG_VERSION));
                setCatalogSeen(true);
              }}
            >
              Plus tard
            </button>
          </div>
        </div>
      )}


      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        // Défilement automatique doux, seulement tout près du bord.
        autoScroll={{ threshold: { x: 0, y: 0.08 }, acceleration: 4 }}
        onDragStart={() => {
          lastDrag.current = Date.now();
          navigator.vibrate?.(15);
        }}
        onDragEnd={onDragEnd}
        onDragCancel={() => (lastDrag.current = Date.now())}
      >
        {sections.map((s) => (
          <section key={s.id} className="stack" aria-label={s.plural}>
            <h2 className="section-title" style={{ margin: '4px 4px -4px' }}>
              {s.plural} ({s.items.length})
            </h2>
            <SortableContext items={s.items.map((r) => r.id)} strategy={rectSortingStrategy}>
              <div className="grid2">
                {s.items.map((r) => (
                  <SortableTile
                    key={r.id}
                    recipe={r}
                    count={counts.get(r.id) ?? 0}
                    disabled={!canReorder}
                    onAdd={() => clickAllowed() && (r.compose?.length ? setComposing(r) : addToWeek(r))}
                    onOpen={() => clickAllowed() && setOpenId(r.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </section>
        ))}
      </DndContext>

      {recipes.length > 0 && filtered.length === 0 && <p className="hint">Aucune recette ne correspond.</p>}

      {missing.length > 0 && (
        <button className="tile-new" onClick={() => setCatalogOpen(true)}>
          <BulbIcon size={26} />
          Idées de recettes ({missing.length})
        </button>
      )}

      {open && (
        <RecipeSheet
          recipe={open}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setEditing(open);
          }}
          onCompose={() => {
            setOpenId(null);
            setComposing(open);
          }}
        />
      )}
      {composing && <ComposeSheet recipe={composing} onClose={() => setComposing(null)} />}
      {catalogOpen && (
        <CatalogSheet
          onClose={() => {
            setCatalogOpen(false);
            localStorage.setItem('catalogue-vu', String(CATALOG_VERSION));
            setCatalogSeen(true);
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

function SortableTile({
  recipe: r,
  count,
  disabled,
  onAdd,
  onOpen,
}: {
  recipe: Recipe;
  count: number;
  disabled: boolean;
  onAdd: () => void;
  onOpen: () => void;
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: r.id, disabled });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={`tile tint${count ? ' in-week' : ''}${r.photo ? ' has-photo' : ''}${isDragging ? ' dragging' : ''}`}
      style={{ ...tint(r.color), transform: CSS.Transform.toString(transform), transition }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button className="tile-main" onClick={onAdd}>
        <span className="sr-only">Ajouter au menu : </span>
        {r.photo && <img className="tile-photo" src={r.photo} alt="" draggable={false} />}
        <span className="tile-body">
          <span className="tile-top">
            {recipeTags(r).length > 0 ? (
              <span className="tile-tag">
                {recipeTags(r)[0]}
                {recipeTags(r).length > 1 ? ` +${recipeTags(r).length - 1}` : ''}
              </span>
            ) : (
              <span />
            )}
            {count > 0 && <span className="tile-count">×{count}</span>}
          </span>
          <span className="tile-name">{r.name}</span>
          <span className="tile-meta">{recipeMeta(r)}</span>
        </span>
      </button>
      <button className="tile-foot" onClick={onOpen}>
        Voir la recette
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Fiche recette                                                       */
/* ------------------------------------------------------------------ */

function FrequencyPicker({ value, onChange }: { value: Frequency; onChange: (f: Frequency) => void }) {
  return (
    <div className="chips" role="radiogroup" aria-label="Fréquence">
      {FREQUENCIES.map((f) => (
        <button key={f.id} className="chip" role="radio" aria-checked={value === f.id} onClick={() => onChange(f.id)}>
          {f.label}
        </button>
      ))}
    </div>
  );
}

function RecipeSheet({ recipe, onClose, onEdit, onCompose }: { recipe: Recipe; onClose: () => void; onEdit: () => void; onCompose: () => void }) {
  const isCompose = Boolean(recipe.compose?.length);
  const { menu, week, fid, recipes, family } = useFamily();
  const addToWeek = useAddToWeek();
  const removeFromMenu = useRemoveFromMenu();
  const pantry = pantryOf(family);
  const toast = useToast();
  const base = recipe.servings || 4;
  const [servings, setServings] = useState(base);
  const factor = servings / base;
  const entries = menu.filter((e) => e.recipeId === recipe.id);
  const freq = frequencyOf(recipe);
  const section = sectionOf(recipes, freq);
  const pos = section.findIndex((r) => r.id === recipe.id);

  const move = (delta: number) => {
    const to = pos + delta;
    if (to < 0 || to >= section.length) return;
    reorderRecipes(fid, orderUpdates(arrayMove(section, pos, to)));
  };

  return (
    <Sheet title={recipe.name} subtitle={[recipeTags(recipe).join(', '), recipe.minutes ? `${recipe.minutes} min` : ''].filter(Boolean).join(' · ')} onClose={onClose}>
      {recipe.photo && <img className="sheet-photo" src={recipe.photo} alt={`Photo : ${recipe.name}`} />}

      <FrequencyPicker
        value={freq}
        onChange={(f) => {
          if (f === freq) return;
          updateRecipe(fid, recipe.id, { frequency: f, order: (sectionOf(recipes, f).at(-1)?.order ?? 0) + 10 });
          toast(`Rangée dans les ${FREQUENCIES.find((x) => x.id === f)?.plural.toLowerCase()}`);
        }}
      />

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 800 }}>Personnes</span>
        <Stepper value={servings} min={1} max={20} onChange={setServings} label="Nombre de personnes" />
      </div>

      {isCompose ? (
        <div className="ing-list tint" style={tint(recipe.color)}>
          <div className="section-title" style={{ margin: 0, color: 'var(--ink-2)' }}>
            À composer
          </div>
          {recipe.compose!.map((g) => (
            <div key={g.id}>
              <div style={{ fontWeight: 800 }}>{g.label}</div>
              <div className="sub" style={{ color: 'var(--ink-2)' }}>
                {g.options.join(', ') || 'Aucune option'}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="ing-list tint" style={tint(recipe.color)}>
          <div className="section-title" style={{ margin: 0, color: 'var(--ink-2)' }}>
            Ingrédients
          </div>
          {recipe.ingredients.length === 0 && <span className="sub">Aucun ingrédient.</span>}
          {recipe.ingredients.map((i, k) => (
            <div className="ing-row" key={k}>
              <span>
                {i.name}
                {isPantry(i.name, pantry) && <span className="pantry-tag">placard</span>}
              </span>
              <span>{formatQty(i.qty * factor, i.unit)}</span>
            </div>
          ))}
        </div>
      )}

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
          if (isCompose) {
            onCompose();
            return;
          }
          addToWeek(recipe, servings);
          onClose();
        }}
      >
        {isCompose ? 'Composer et ajouter au menu' : `Ajouter au menu · semaine ${weekNumber(week)}`}
      </button>

      {entries.length > 0 && (
        <div className="list-card">
          {entries.map((e) => (
            <div className="menu-row" key={e.id}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 800 }}>Au menu cette semaine</div>
                <div className="sub">{e.detail ?? `Pour ${e.servings} personne${e.servings > 1 ? 's' : ''}`}</div>
              </div>
              <button className="btn" aria-label={`Retirer ${recipe.name} du menu`} onClick={() => removeFromMenu(e)}>
                Retirer
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 800 }}>Position</span>
        <div className="row">
          <button className="btn" disabled={pos <= 0} onClick={() => move(-1)}>
            Avant
          </button>
          <button className="btn" disabled={pos < 0 || pos >= section.length - 1} onClick={() => move(1)}>
            Après
          </button>
        </div>
      </div>

      <div className="row">
        <button className="btn grow" onClick={onEdit}>
          Modifier
        </button>
        <button
          className="btn btn-danger"
          onClick={() => {
            deleteRecipe(fid, recipe.id);
            toast(`Recette « ${recipe.name} » supprimée`, { label: 'Annuler', run: () => restoreRecipe(fid, recipe) });
            onClose();
          }}
        >
          Supprimer
        </button>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Édition                                                             */
/* ------------------------------------------------------------------ */

function RecipeEditor({ recipe, onClose, onSaved }: { recipe: Recipe | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { fid, user, family, recipes } = useFamily();
  const toast = useToast();
  const [name, setName] = useState(recipe?.name ?? '');
  const [tags, setTags] = useState<string[]>(recipe ? recipeTags(recipe) : []);
  const [frequency, setFrequency] = useState<Frequency>(recipe ? frequencyOf(recipe) : 'regulier');
  const [minutes, setMinutes] = useState(recipe?.minutes ? String(recipe.minutes) : '');
  const [servings, setServings] = useState(recipe?.servings ?? 4);
  const [color, setColor] = useState(recipe?.color ?? RECIPE_COLORS[recipes.length % RECIPE_COLORS.length]);
  const [photo, setPhoto] = useState<string | null>(recipe?.photo ?? null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [ingText, setIngText] = useState(recipe ? ingredientsToText(recipe.ingredients) : '');
  const [composeOn, setComposeOn] = useState(Boolean(recipe?.compose?.length));
  const [groups, setGroups] = useState<Array<ComposeGroup & { text: string }>>(() =>
    (recipe?.compose?.length ? recipe.compose : DEFAULT_COMPOSE).map((g) => ({ ...g, text: g.options.join('\n') })),
  );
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

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      setPhoto(await compressPhoto(file));
    } catch {
      toast('Cette image n’a pas pu être lue.');
    } finally {
      setPhotoBusy(false);
    }
  };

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
    const changedSection = !recipe || frequencyOf(recipe) !== frequency;
    const id = saveRecipe(fid, user.uid, {
      id: recipe?.id,
      name: n,
      tag: tags[0] ?? '',
      tags,
      frequency,
      order: changedSection ? (sectionOf(recipes, frequency).at(-1)?.order ?? 0) + 10 : recipe?.order,
      photo,
      minutes: parseInt(minutes, 10) || null,
      servings,
      color,
      ingredients: composeOn ? [] : parsed,
      compose: composeOn
        ? groups.map(({ id, label, text }) => ({
            id,
            label,
            options: text
              .split('\n')
              .map((o) => o.trim())
              .filter(Boolean),
          }))
        : null,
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

      <div className="field">
        Fréquence
        <FrequencyPicker value={frequency} onChange={setFrequency} />
      </div>

      <TagsInput
        value={tags}
        onChange={setTags}
        suggestions={[...new Set([...recipes.flatMap(recipeTags), ...RECIPE_TAGS])].sort((a, b) => a.localeCompare(b, 'fr'))}
      />

      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="field" style={{ width: 110 }}>
          Minutes
          <input className="input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} placeholder="30" />
        </label>
      </div>

      <div className="field">
        Photo
        {photo && <img className="sheet-photo" src={photo} alt="Aperçu de la photo" />}
        <div className="row">
          <label className={`btn grow file-btn${photoBusy ? ' busy' : ''}`}>
            {photoBusy ? 'Préparation…' : photo ? 'Changer la photo' : 'Ajouter une photo'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={photoBusy}
              onChange={(e) => {
                pickPhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          {photo && (
            <button className="btn btn-danger" onClick={() => setPhoto(null)}>
              Retirer
            </button>
          )}
        </div>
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

      <label className="row" style={{ fontWeight: 700, minHeight: 44 }}>
        <input type="checkbox" checked={composeOn} onChange={(e) => setComposeOn(e.target.checked)} style={{ width: 22, height: 22, flex: 'none' }} />
        Recette à composer : on choisit les ingrédients à chaque fois
      </label>

      {composeOn &&
        groups.map((g, k) => (
          <label className="field" key={g.id}>
            {g.label}, un choix par ligne
            <textarea
              className="textarea"
              rows={4}
              value={g.text}
              onChange={(e) => setGroups(groups.map((x, j) => (j === k ? { ...x, text: e.target.value } : x)))}
            />
          </label>
        ))}

      {!composeOn && (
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
      )}

      {!composeOn && parsed.length > 0 && (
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

      <button className="btn btn-primary btn-block" onClick={save} disabled={photoBusy}>
        Enregistrer la recette
      </button>
    </Sheet>
  );
}

/** Étiquettes libres : on tape puis Entrée (ou virgule) ; chaque étiquette devient une pastille. */
function TagsInput({ value, onChange, suggestions }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[] }) {
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const parts = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => t.charAt(0).toUpperCase() + t.slice(1));
    const next = [...value];
    for (const p of parts) if (!next.some((t) => t.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setDraft('');
  };
  const free = suggestions.filter((t) => !value.some((v) => v.toLowerCase() === t.toLowerCase()));

  return (
    <div className="field">
      <label htmlFor="tags-input">Étiquettes</label>
      {value.length > 0 && (
        <div className="chips wrap">
          {value.map((t) => (
            <span key={t} className="tag-pill">
              {t}
              <button type="button" className="tag-remove" aria-label={`Retirer l’étiquette ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>
                <CloseIcon size={14} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="row">
        <input
          id="tags-input"
          className="input grow"
          value={draft}
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(',')) add(v);
            else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(draft);
            }
          }}
          placeholder="Ex. Four, Hiver, Enfants"
          enterKeyHint="done"
          autoComplete="off"
        />
        <button type="button" className="btn" disabled={!draft.trim()} onClick={() => add(draft)}>
          Ajouter
        </button>
      </div>
      {free.length > 0 && (
        <div className="chips wrap" role="group" aria-label="Suggestions d’étiquettes">
          {free.slice(0, 10).map((t) => (
            <button key={t} type="button" className="chip chip-small" onClick={() => onChange([...value, t])}>
              + {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Miam composé : on coche dans chaque groupe                          */
/* ------------------------------------------------------------------ */

export function ComposeSheet({ recipe, onClose, onAdded }: { recipe: Recipe; onClose: () => void; onAdded?: (entryId: string) => void }) {
  const { family, week } = useFamily();
  const addToWeek = useAddToWeek();
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const groups = recipe.compose ?? [];
  const all = groups.flatMap((g) => picked[g.id] ?? []);

  const toggle = (g: string, o: string) => {
    const cur = picked[g] ?? [];
    setPicked({ ...picked, [g]: cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o] });
  };

  return (
    <Sheet title={recipe.name} subtitle={`Choisissez la composition · semaine ${weekNumber(week)}`} onClose={onClose} tall>
      {groups.map((g) => (
        <div key={g.id} className="stack" style={{ gap: 8 }}>
          <div className="section-title" style={{ margin: 0 }}>
            {g.label}
          </div>
          <div className="chips wrap" role="group" aria-label={g.label}>
            {g.options.map((o) => (
              <button key={o} className="chip" aria-pressed={(picked[g.id] ?? []).includes(o)} onClick={() => toggle(g.id, o)}>
                {o}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="hint" role="status">
        {all.length ? `Votre assiette : ${all.join(', ')}` : 'Rien de choisi pour l’instant.'}
      </p>
      <button
        className="btn btn-primary btn-block"
        disabled={!all.length}
        onClick={() => {
          const ingredients = all.map((o) => parseIngredient(o, family.aisleMemory)).filter((x): x is Ingredient => x !== null);
          const entryId = addToWeek(recipe, recipe.servings || 4, { ingredients, detail: all.join(' · ') });
          onAdded?.(entryId);
          onClose();
        }}
      >
        Ajouter au menu
      </button>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Catalogue d'idées de recettes                                       */
/* ------------------------------------------------------------------ */

function CatalogSheet({ onClose }: { onClose: () => void }) {
  const { fid, user, recipes } = useFamily();
  const toast = useToast();
  const missing = useMemo(() => missingFromCatalog(recipes), [recipes]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(missing.map((r) => r.name)));

  return (
    <Sheet title="Idées de recettes" subtitle="Décochez celles qui ne vous intéressent pas" onClose={onClose} tall>
      <div className="list-card">
        {missing.map((r) => {
          const on = chosen.has(r.name);
          return (
            <label key={r.name} className="menu-row catalog-row">
              <input
                type="checkbox"
                checked={on}
                onChange={() => {
                  const next = new Set(chosen);
                  if (on) next.delete(r.name);
                  else next.add(r.name);
                  setChosen(next);
                }}
                style={{ width: 22, height: 22, flex: 'none' }}
              />
              <span className="dot" style={{ background: r.color }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontWeight: 800, display: 'block' }}>{r.name}</span>
                <span className="sub">
                  {[FREQUENCIES.find((f) => f.id === r.frequency)?.label, ...(r.tags ?? [])].filter(Boolean).join(' · ')}
                  {r.compose ? ' · à composer' : ''}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <button
        className="btn btn-primary btn-block"
        disabled={!chosen.size}
        onClick={() => {
          const list = missing.filter((r) => chosen.has(r.name));
          addRecipes(fid, user.uid, list);
          toast(`${list.length} recette${list.length > 1 ? 's' : ''} ajoutée${list.length > 1 ? 's' : ''}`);
          onClose();
        }}
      >
        Ajouter {chosen.size} recette{chosen.size > 1 ? 's' : ''}
      </button>
    </Sheet>
  );
}
