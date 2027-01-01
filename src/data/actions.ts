import type { User } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocFromCache,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { aggregateIngredients, normalizeName, parseIngredient, type AggregatedIngredient } from '../lib/ingredients';
import { isPantry } from '../lib/pantry';
import { shiftWeek, weekIdOf } from '../lib/week';
import { MEMBER_COLORS, seedRecipes } from '../lib/seed';
import type {
  ActivityOverride,
  ActivityType,
  AgendaItem,
  Contribution,
  Ingredient,
  Member,
  MenuEntry,
  Quotas,
  Recipe,
  ShoppingItem,
  Slot,
} from '../lib/types';

/* ------------------------------------------------------------------ */
/* Erreurs d'écriture                                                  */
/* ------------------------------------------------------------------ */

// Les écritures ne sont pas attendues : Firestore les applique tout de suite en local
// (même hors connexion) et les envoie dès que le réseau revient. On remonte seulement les erreurs.
type ErrorListener = (message: string) => void;
const errorListeners = new Set<ErrorListener>();

export function onWriteError(listener: ErrorListener): () => void {
  errorListeners.add(listener);
  return () => errorListeners.delete(listener);
}

function describe(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('permission-denied')) return "Action refusée : vous n'avez pas accès à ces données.";
  if (code.includes('unavailable')) return 'Serveur injoignable. Réessayez dans un instant.';
  return e instanceof Error ? e.message : String(e);
}

function run(p: Promise<unknown>): void {
  p.catch((e) => {
    console.error(e);
    errorListeners.forEach((l) => l(describe(e)));
  });
}

/* ------------------------------------------------------------------ */
/* Références                                                          */
/* ------------------------------------------------------------------ */

const familyRef = (fid: string) => doc(db, 'families', fid);
const sub = (fid: string, name: string) => collection(db, 'families', fid, name);
const itemRef = (fid: string, id: string) => doc(db, 'families', fid, 'shopping', id);

export function newId(): string {
  return doc(collection(db, 'ids')).id;
}

/** Contexte nécessaire pour toucher à la liste de courses. */
export interface ShopCtx {
  fid: string;
  uid: string;
  itemsById: Map<string, ShoppingItem>;
}

/* ------------------------------------------------------------------ */
/* Famille                                                             */
/* ------------------------------------------------------------------ */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeJoinCode(): string {
  const a = new Uint32Array(6);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const DEFAULT_QUOTAS: Quotas = { sport: 2, stretch: 1, date: 1, walk: 1 };

export async function createFamily(user: User, familyName: string, myName: string, withSamples: boolean) {
  const ref = doc(collection(db, 'families'));
  const code = makeJoinCode();
  const me: Member = { id: user.uid, name: myName, color: MEMBER_COLORS[0], uid: user.uid, quotas: DEFAULT_QUOTAS };
  await setDoc(ref, {
    name: familyName,
    joinCode: code,
    memberUids: [user.uid],
    members: { [user.uid]: me },
    aisleMemory: {},
    createdAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'invites', code), { familyId: ref.id, createdAt: serverTimestamp() });
  if (withSamples) {
    const batch = writeBatch(db);
    for (const r of seedRecipes()) {
      batch.set(doc(sub(ref.id, 'recipes')), { ...r, createdBy: user.uid, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
  await setDoc(doc(db, 'users', user.uid), { familyId: ref.id }, { merge: true });
  return ref.id;
}

export async function joinFamily(user: User, rawCode: string, myName: string) {
  const code = normalizeCode(rawCode);
  if (code.length !== 6) throw new Error('Le code contient 6 caractères.');
  const invite = await getDoc(doc(db, 'invites', code));
  if (!invite.exists()) throw new Error('Code inconnu. Vérifiez les 6 caractères.');
  const fid = invite.data().familyId as string;
  const me: Member = { id: user.uid, name: myName, color: MEMBER_COLORS[1], uid: user.uid, quotas: DEFAULT_QUOTAS };
  try {
    await updateDoc(familyRef(fid), {
      memberUids: arrayUnion(user.uid),
      [`members.${user.uid}`]: me,
      joinWith: code,
    });
  } catch (e) {
    throw new Error(`Impossible de rejoindre cette famille (${describe(e)})`);
  }
  await setDoc(doc(db, 'users', user.uid), { familyId: fid }, { merge: true });
  return fid;
}

/** Nouveau code d'invitation : l'ancien cesse aussitôt de fonctionner. */
export async function renewJoinCode(fid: string, oldCode: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = makeJoinCode();
    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', code), { familyId: fid, createdAt: serverTimestamp() });
    batch.update(familyRef(fid), { joinCode: code });
    batch.delete(doc(db, 'invites', oldCode));
    try {
      await batch.commit();
      return code;
    } catch (e) {
      // Code déjà pris par une autre famille (très rare) : on en tire un autre.
      if (attempt === 2) throw new Error(`Impossible de changer le code (${describe(e)})`);
    }
  }
  throw new Error('Impossible de changer le code');
}

/* ------------------------------------------------------------------ */
/* Liste d'accès (adresses Google autorisées)                          */
/* ------------------------------------------------------------------ */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isEmail(raw: string): boolean {
  return EMAIL.test(normalizeEmail(raw));
}

export function allowEmail(email: string) {
  run(updateDoc(doc(db, 'config', 'acces'), { emails: arrayUnion(normalizeEmail(email)) }));
}

export function revokeEmail(email: string) {
  run(updateDoc(doc(db, 'config', 'acces'), { emails: arrayRemove(email) }));
}

export function renameFamily(fid: string, name: string) {
  run(updateDoc(familyRef(fid), { name }));
}

export function saveMember(fid: string, member: Member) {
  run(updateDoc(familyRef(fid), new FieldPath('members', member.id), member));
}

/**
 * Change seulement les champs touchés d'un profil : deux réglages faits coup sur coup
 * (ou depuis les deux téléphones) ne s'effacent plus l'un l'autre.
 */
export function patchMember(fid: string, id: string, patch: { name?: string; color?: string; quotas?: Partial<Quotas> }) {
  const { quotas, ...fields } = patch;
  const pairs: Array<[FieldPath, unknown]> = [
    ...Object.entries(fields).map(([k, v]): [FieldPath, unknown] => [new FieldPath('members', id, k), v]),
    ...Object.entries(quotas ?? {}).map(([k, v]): [FieldPath, unknown] => [new FieldPath('members', id, 'quotas', k), v ?? deleteField()]),
  ];
  if (!pairs.length) return;
  const [[field, value], ...rest] = pairs;
  run(updateDoc(familyRef(fid), field, value, ...rest.flat()));
}

export function addChildProfile(fid: string, name: string, color: string) {
  const member: Member = { id: newId(), name, color, uid: null, quotas: { sport: 0, stretch: 0, date: 0 } };
  saveMember(fid, member);
}

export function removeProfile(fid: string, memberId: string) {
  run(updateDoc(familyRef(fid), new FieldPath('members', memberId), deleteField()));
}

/** Retire de la famille une personne qui a un compte : elle perd aussitôt l'accès aux données. */
export function removeMember(fid: string, member: Member) {
  if (!member.uid) return removeProfile(fid, member.id);
  run(updateDoc(familyRef(fid), 'memberUids', arrayRemove(member.uid), new FieldPath('members', member.id), deleteField()));
}

/** Ingrédients toujours à la maison, partagés par la famille. */
export function savePantry(fid: string, pantry: string[]) {
  run(updateDoc(familyRef(fid), { pantry }));
}

/* Types d'activités créés par la famille */

export function saveActivityType(fid: string, type: ActivityType) {
  run(updateDoc(familyRef(fid), new FieldPath('activityTypes', type.id), type));
}

/** Renomme, recolore ou masque une activité de base (« Date », « Balade »…). */
export function saveActivityOverride(fid: string, kind: string, override: ActivityOverride | null) {
  run(updateDoc(familyRef(fid), new FieldPath('activityOverrides', kind), override ?? deleteField()));
}

export function deleteActivityType(fid: string, id: string) {
  run(updateDoc(familyRef(fid), new FieldPath('activityTypes', id), deleteField()));
}

/** Retient le rayon choisi pour un produit : les prochaines fois, il sera deviné juste. */
export function rememberAisles(fid: string, choices: Record<string, string>) {
  const entries = Object.entries(choices);
  if (!entries.length) return;
  const args: unknown[] = [];
  for (const [name, aisle] of entries) args.push(new FieldPath('aisleMemory', normalizeName(name)), aisle);
  const [first, firstValue, ...rest] = args;
  run(updateDoc(familyRef(fid), first as FieldPath, firstValue, ...rest));
}

/* ------------------------------------------------------------------ */
/* Recettes                                                            */
/* ------------------------------------------------------------------ */

export function saveRecipe(fid: string, uid: string, recipe: Omit<Recipe, 'id'> & { id?: string }): string {
  const { id, ...rest } = recipe;
  // `tag` (première étiquette) reste rempli pour les versions précédentes de l'appli.
  const data = rest.tags ? { ...rest, tag: rest.tags[0] ?? '' } : rest;
  const ref = id ? doc(sub(fid, 'recipes'), id) : doc(sub(fid, 'recipes'));
  run(setDoc(ref, { ...data, createdBy: data.createdBy ?? uid, updatedAt: serverTimestamp() }));
  return ref.id;
}

/** Modifie quelques champs d'une recette sans toucher au reste (fréquence, position, photo). */
export function updateRecipe(fid: string, id: string, patch: Partial<Pick<Recipe, 'frequency' | 'order' | 'photo'>>) {
  run(setDoc(doc(sub(fid, 'recipes'), id), { ...patch, updatedAt: serverTimestamp() }, { merge: true }));
}

/** Enregistre le nouvel ordre d'une section après un glisser-déposer. */
export function reorderRecipes(fid: string, updates: Array<{ id: string; order: number }>) {
  if (!updates.length) return;
  const batch = writeBatch(db);
  updates.forEach((u) => batch.set(doc(sub(fid, 'recipes'), u.id), { order: u.order }, { merge: true }));
  run(batch.commit());
}

/** Ajoute d'un coup des recettes (catalogue d'idées). Sans position : elles se rangent après celles déjà triées. */
export function addRecipes(fid: string, uid: string, recipes: Omit<Recipe, 'id'>[]) {
  if (!recipes.length) return;
  const batch = writeBatch(db);
  for (const r of recipes) batch.set(doc(sub(fid, 'recipes')), { ...r, createdBy: uid, updatedAt: serverTimestamp() });
  run(batch.commit());
}

export function deleteRecipe(fid: string, id: string) {
  const batch = writeBatch(db);
  batch.delete(doc(sub(fid, 'recipes'), id));
  run(batch.commit());
}

/* ------------------------------------------------------------------ */
/* Liste de courses                                                    */
/* ------------------------------------------------------------------ */

/**
 * Ajoute des quantités à la liste. Un article déjà coché (donc acheté) repart de zéro,
 * sinon les quantités s'additionnent. Les incréments sont atomiques côté serveur :
 * deux téléphones peuvent ajouter en même temps sans s'écraser.
 */
function addToShopping(batch: WriteBatch, ctx: ShopCtx, aggs: AggregatedIngredient[], source: string | null): Contribution[] {
  return aggs.map((a) => {
    const ref = itemRef(ctx.fid, a.id);
    const existing = ctx.itemsById.get(a.id);
    const meta = { updatedAt: serverTimestamp(), updatedBy: ctx.uid };
    if (existing && (existing.checked || existing.refs <= 0)) {
      const gen = newId();
      batch.set(ref, {
        key: a.key,
        name: existing.name || a.name,
        unit: a.unit,
        qty: a.qty,
        refs: 1,
        aisle: existing.aisle || a.aisle,
        checked: false,
        sources: source ? [source] : [],
        gen,
        ...meta,
      });
      return { itemId: a.id, qty: a.qty, gen };
    }
    batch.set(
      ref,
      {
        key: a.key,
        name: existing?.name || a.name,
        unit: a.unit,
        aisle: existing?.aisle || a.aisle,
        qty: increment(a.qty),
        refs: increment(1),
        checked: false,
        ...(source ? { sources: arrayUnion(source) } : {}),
        ...meta,
      },
      { merge: true },
    );
    return { itemId: a.id, qty: a.qty, gen: existing?.gen ?? null };
  });
}

/** Retire ce qu'une recette avait ajouté, sauf si l'article a déjà été acheté ou remis à zéro. */
function removeFromShopping(batch: WriteBatch, ctx: ShopCtx, contrib: Contribution[], source: string | null) {
  for (const c of contrib) {
    const item = ctx.itemsById.get(c.itemId);
    if (!item || item.checked) continue;
    if ((item.gen ?? null) !== (c.gen ?? null)) continue;
    batch.set(
      itemRef(ctx.fid, c.itemId),
      {
        qty: increment(-c.qty),
        refs: increment(-1),
        ...(source ? { sources: arrayRemove(source) } : {}),
        updatedAt: serverTimestamp(),
        updatedBy: ctx.uid,
      },
      { merge: true },
    );
  }
}

export function addManualItem(ctx: ShopCtx, text: string, aisleMemory?: Record<string, string>): Ingredient | null {
  const ing = parseIngredient(text, aisleMemory);
  if (!ing) return null;
  const batch = writeBatch(db);
  addToShopping(batch, ctx, aggregateIngredients([ing]), null);
  // Historique partagé de la famille : sert aux suggestions et aux « souvent achetés ».
  batch.set(
    doc(db, 'families', ctx.fid, 'meta', 'historique'),
    { items: { [normalizeName(ing.name)]: { name: ing.name, n: increment(1), last: Date.now() } } },
    { merge: true },
  );
  run(batch.commit());
  return ing;
}

export function setItemChecked(fid: string, uid: string, item: ShoppingItem, checked: boolean) {
  run(setDoc(itemRef(fid, item.id), { checked, checkedAt: checked ? Date.now() : null, updatedAt: serverTimestamp(), updatedBy: uid }, { merge: true }));
}

/**
 * Annule une coche. Si l'article a été retiré entre-temps (par l'autre téléphone, par exemple),
 * il revient en entier dans la liste : modifier un article disparu en laisserait un sans nom.
 */
export async function uncheckItems(fid: string, uid: string, items: ShoppingItem[]) {
  for (const item of items) {
    const there = await getDocFromCache(itemRef(fid, item.id)).then(
      (d) => d.exists(),
      () => false,
    );
    if (there) setItemChecked(fid, uid, item, false);
    else restoreItems(fid, [{ ...item, checked: false }]);
  }
}

export function updateItem(fid: string, uid: string, item: ShoppingItem, patch: Partial<Pick<ShoppingItem, 'name' | 'qty' | 'unit' | 'aisle'>>) {
  run(setDoc(itemRef(fid, item.id), { ...patch, updatedAt: serverTimestamp(), updatedBy: uid }, { merge: true }));
  if (patch.aisle && patch.aisle !== item.aisle) rememberAisles(fid, { [patch.name ?? item.name]: patch.aisle });
}

export function deleteItems(fid: string, ids: string[]) {
  if (!ids.length) return;
  const batch = writeBatch(db);
  ids.forEach((id) => batch.delete(itemRef(fid, id)));
  run(batch.commit());
}

/* ------------------------------------------------------------------ */
/* Menu de la semaine                                                  */
/* ------------------------------------------------------------------ */

/**
 * Ajoute une recette au menu de la semaine et ses ingrédients à la liste de courses,
 * sauf ceux du placard (renvoyés dans `pantry` pour un rappel).
 */
export function addRecipeToWeek(
  ctx: ShopCtx,
  week: string,
  recipe: Recipe,
  servings: number,
  /** Pour une recette à composer : les ingrédients choisis et leur résumé. */
  composed?: { ingredients: Ingredient[]; detail: string },
  pantry: string[] = [],
): { entryId: string; count: number; pantry: string[] } {
  const batch = writeBatch(db);
  const factor = recipe.servings > 0 ? servings / recipe.servings : 1;
  const all = aggregateIngredients(composed?.ingredients ?? recipe.ingredients, composed ? 1 : factor);
  const aggs = all.filter((a) => !isPantry(a.name, pantry));
  const skipped = [...new Set(all.filter((a) => isPantry(a.name, pantry)).map((a) => a.name))];
  const contrib = addToShopping(batch, ctx, aggs, recipe.name);
  const entryRef = doc(sub(ctx.fid, 'menu'));
  batch.set(entryRef, {
    week,
    recipeId: recipe.id,
    recipeName: recipe.name,
    ...(composed ? { detail: composed.detail } : {}),
    servings,
    contrib,
    createdAt: serverTimestamp(),
    createdBy: ctx.uid,
  });
  run(batch.commit());
  return { entryId: entryRef.id, count: aggs.length, pantry: skipped };
}

/** Retire une entrée du menu, ses placements dans l'agenda et ses ingrédients non encore achetés. */
export function removeMenuEntry(ctx: ShopCtx, entry: MenuEntry, agenda: AgendaItem[], otherEntries: MenuEntry[]) {
  const batch = writeBatch(db);
  batch.delete(doc(sub(ctx.fid, 'menu'), entry.id));
  agenda.filter((a) => a.menuEntryId === entry.id).forEach((a) => batch.delete(doc(sub(ctx.fid, 'agenda'), a.id)));
  const stillUsed = otherEntries.some((e) => e.id !== entry.id && e.recipeName === entry.recipeName);
  removeFromShopping(batch, ctx, entry.contrib ?? [], stillUsed ? null : entry.recipeName);
  run(batch.commit());
}

/* ------------------------------------------------------------------ */
/* Agenda                                                              */
/* ------------------------------------------------------------------ */

/** Activités qui donnent des étoiles de la semaine (les autres ne changent ni badges ni graphique). */
const countsForStars = (kind: AgendaItem['kind']) => ['sport', 'stretch', 'date', 'walk', 'task'].includes(kind);

/**
 * Une semaine ancienne (avant la semaine dernière) a changé : le résumé des badges et du graphique
 * sera recalculé (rare : on modifie surtout la semaine en cours et la précédente).
 */
export function markOldWeekChanged(fid: string, week: string) {
  if (week > shiftWeek(weekIdOf(new Date()), -2)) return;
  run(setDoc(doc(db, 'families', fid, 'meta', 'badges'), { stale: serverTimestamp() }, { merge: true }));
}

export function addAgendaItem(fid: string, uid: string, item: Omit<AgendaItem, 'id'>) {
  const clean = Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined));
  run(setDoc(doc(sub(fid, 'agenda')), { ...clean, createdAt: serverTimestamp(), createdBy: uid }));
  if (countsForStars(item.kind)) markOldWeekChanged(fid, item.week);
}

export function setAgendaDone(fid: string, item: Pick<AgendaItem, 'id' | 'week' | 'kind'>, done: boolean) {
  run(updateDoc(doc(sub(fid, 'agenda'), item.id), { done }));
  if (countsForStars(item.kind)) markOldWeekChanged(fid, item.week);
}

export function setAgendaNote(fid: string, id: string, note: string) {
  run(updateDoc(doc(sub(fid, 'agenda'), id), { note: note.trim() ? note.trim() : deleteField() }));
}

export function deleteAgendaItem(fid: string, item: Pick<AgendaItem, 'id' | 'week' | 'kind'>) {
  const batch = writeBatch(db);
  batch.delete(doc(sub(fid, 'agenda'), item.id));
  run(batch.commit());
  if (countsForStars(item.kind)) markOldWeekChanged(fid, item.week);
}

export function placeMeal(fid: string, uid: string, week: string, date: string, slot: Slot, entry: MenuEntry) {
  addAgendaItem(fid, uid, { week, date, slot, kind: 'meal', menuEntryId: entry.id, recipeId: entry.recipeId });
}

/* ------------------------------------------------------------------ */
/* « Annuler » : remettre exactement ce qui vient d'être supprimé      */
/* ------------------------------------------------------------------ */

const withoutId = <T extends { id: string }>(x: T) => {
  const { id: _id, ...rest } = x;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
};

export function restoreRecipe(fid: string, recipe: Recipe) {
  run(setDoc(doc(sub(fid, 'recipes'), recipe.id), { ...withoutId(recipe), updatedAt: serverTimestamp() }));
}

export function restoreItems(fid: string, items: ShoppingItem[]) {
  if (!items.length) return;
  const batch = writeBatch(db);
  items.forEach((i) => batch.set(itemRef(fid, i.id), withoutId(i)));
  run(batch.commit());
}

export function restoreAgendaItem(fid: string, item: AgendaItem) {
  run(setDoc(doc(sub(fid, 'agenda'), item.id), { ...withoutId(item), createdAt: serverTimestamp() }));
  if (countsForStars(item.kind)) markOldWeekChanged(fid, item.week);
}

/**
 * Remet au menu une recette retirée par erreur : ses ingrédients repartent dans les courses
 * (sauf le placard) et elle retrouve ses créneaux dans l'agenda.
 */
export function restoreMenuEntry(
  ctx: ShopCtx,
  uid: string,
  entry: MenuEntry,
  placed: AgendaItem[],
  recipe: Recipe | undefined,
  pantry: string[],
  aisleMemory?: Record<string, string>,
) {
  const base: Recipe = recipe ?? { id: entry.recipeId, name: entry.recipeName, tag: '', minutes: null, servings: entry.servings, color: '', ingredients: [], steps: [] };
  const composed = entry.detail
    ? {
        detail: entry.detail,
        ingredients: entry.detail
          .split(' · ')
          .map((o) => parseIngredient(o, aisleMemory))
          .filter((x): x is Ingredient => x !== null),
      }
    : undefined;
  const { entryId } = addRecipeToWeek(ctx, entry.week, base, entry.servings, composed, pantry);
  for (const a of placed) {
    addAgendaItem(ctx.fid, uid, { week: a.week, date: a.date, slot: a.slot, kind: 'meal', menuEntryId: entryId, recipeId: a.recipeId });
  }
}
