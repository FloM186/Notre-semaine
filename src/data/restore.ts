import { unzipSync } from 'fflate';
import { collection, doc, FieldPath, serverTimestamp, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { normalizeName } from '../lib/ingredients';
import { RECIPE_COLORS } from '../lib/seed';
import { parseRecipeNote, readBackupJson, readBackupZip, RestoreError, type Backup, type BackupRecipe, type RestorePlan } from '../lib/restore';
import type { Family, Recipe } from '../lib/types';
import { downloadFolderZip } from './dropbox';

/** Lit une sauvegarde choisie sur le téléphone : copie .zip ou fichier sauvegarde.json. */
export async function readBackupFile(file: File): Promise<Backup> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    try {
      return readBackupZip(unzipSync(bytes));
    } catch (e) {
      if (e instanceof RestoreError) throw e;
      throw new RestoreError('Ce fichier .zip est illisible.');
    }
  }
  return readBackupJson(new TextDecoder().decode(bytes));
}

/** Télécharge le dossier de sauvegarde Dropbox (un seul zip) et en lit la sauvegarde. */
export async function readDropboxBackup(folder: string): Promise<Backup> {
  const zip = await downloadFolderZip(folder);
  try {
    return readBackupZip(unzipSync(zip));
  } catch (e) {
    if (e instanceof RestoreError) throw e;
    throw new RestoreError('Le dossier Dropbox n’a pas pu être lu.');
  }
}

/* ------------------------------------------------------------------ */
/* Écritures par paquets (500 opérations au plus par lot Firestore)    */
/* ------------------------------------------------------------------ */

class Batches {
  private batches: WriteBatch[] = [writeBatch(db)];
  private count = 0;
  get batch(): WriteBatch {
    if (this.count === 400) {
      this.batches.push(writeBatch(db));
      this.count = 0;
    }
    this.count++;
    return this.batches[this.batches.length - 1];
  }
  commit() {
    return Promise.all(this.batches.map((b) => b.commit()));
  }
}

function recipeData(r: BackupRecipe, uid: string, photo?: string) {
  const { id: _id, ...rest } = r;
  const data: Record<string, unknown> = { ...rest, tag: r.tags[0] ?? '', createdBy: uid, updatedAt: serverTimestamp() };
  if (rest.order === undefined) delete data.order;
  if (photo) data.photo = photo;
  return data;
}

/** Ajoute les recettes absentes de l'appli. Rien n'est écrasé. */
export async function restoreMissingRecipes(fid: string, uid: string, backup: Backup, plan: RestorePlan): Promise<number> {
  const b = new Batches();
  for (const r of plan.missing) b.batch.set(doc(db, 'families', fid, 'recipes', r.id), recipeData(r, uid, backup.photos.get(r.id)));
  await b.commit();
  return plan.missing.length;
}

/**
 * Tout restaurer : recettes (remises dans leur état sauvegardé), menus et agenda des semaines sauvegardées,
 * profils enfants et activités disparus. Rien n'est supprimé, la liste de courses n'est pas touchée.
 */
export async function restoreEverything(fid: string, uid: string, family: Family, backup: Backup, plan: RestorePlan) {
  const b = new Batches();
  const recipes = doc(db, 'families', fid);
  for (const r of [...plan.missing, ...plan.existing]) {
    b.batch.set(doc(db, 'families', fid, 'recipes', r.id), recipeData(r, uid, backup.photos.get(r.id)));
  }
  for (const e of backup.menu) {
    const recipeId = plan.recipeIds.get(e.recipeId) ?? e.recipeId;
    const clean = Object.fromEntries(Object.entries({ ...e, recipeId, contrib: [] }).filter(([, v]) => v !== undefined));
    delete clean.id;
    b.batch.set(doc(db, 'families', fid, 'menu', e.id), { ...clean, createdAt: serverTimestamp(), createdBy: uid });
  }
  for (const a of backup.agenda) {
    const mapped = {
      ...a,
      memberId: a.memberId ? (plan.memberIds.get(a.memberId) ?? a.memberId) : undefined,
      recipeId: a.recipeId ? (plan.recipeIds.get(a.recipeId) ?? a.recipeId) : undefined,
    };
    const clean = Object.fromEntries(Object.entries(mapped).filter(([, v]) => v !== undefined && v !== null));
    delete clean.id;
    b.batch.set(doc(db, 'families', fid, 'agenda', a.id), { ...clean, createdAt: serverTimestamp(), createdBy: uid });
  }
  const famPatch: unknown[] = [];
  for (const m of plan.children) famPatch.push(new FieldPath('members', m.id), { ...m, uid: null });
  for (const t of plan.activityTypes) famPatch.push(new FieldPath('activityTypes', t.id), t);
  if (backup.pantry && !family.pantry) famPatch.push(new FieldPath('pantry'), backup.pantry);
  if (famPatch.length) {
    const [first, value, ...rest] = famPatch;
    b.batch.update(recipes, first as FieldPath, value, ...rest);
  }
  // Semaines anciennes remises : badges et graphique recalculés.
  b.batch.set(doc(db, 'families', fid, 'meta', 'badges'), { stale: serverTimestamp() }, { merge: true });
  await b.commit();
}

/* ------------------------------------------------------------------ */
/* Notes Obsidian                                                      */
/* ------------------------------------------------------------------ */

export interface NoteImport {
  added: string[];
  skipped: string[];
  unreadable: string[];
}

/** Crée une recette par note .md ; une recette déjà présente (même nom) n'est pas dupliquée. */
export async function importRecipeNotes(fid: string, uid: string, files: File[], current: Recipe[], aisleMemory?: Record<string, string>): Promise<NoteImport> {
  const names = new Set(current.map((r) => normalizeName(r.name)));
  const out: NoteImport = { added: [], skipped: [], unreadable: [] };
  const b = new Batches();
  let k = current.length;
  for (const f of files) {
    const recipe = parseRecipeNote(await f.text(), f.name, aisleMemory);
    if (!recipe) {
      out.unreadable.push(f.name);
      continue;
    }
    const key = normalizeName(recipe.name);
    if (names.has(key)) {
      out.skipped.push(recipe.name);
      continue;
    }
    names.add(key);
    const color = RECIPE_COLORS[k++ % RECIPE_COLORS.length];
    b.batch.set(doc(collection(db, 'families', fid, 'recipes')), {
      ...recipe,
      color,
      createdBy: uid,
      updatedAt: serverTimestamp(),
    });
    out.added.push(recipe.name);
  }
  await b.commit();
  return out;
}
