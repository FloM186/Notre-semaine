import { FREQUENCIES } from './activities';
import { normalizeName, parseIngredient } from './ingredients';
import { JSON_FILE, PHOTOS_DIR, recipeFileNames } from './markdown';
import type { ActivityType, AgendaItem, ComposeGroup, Frequency, Ingredient, Member, MenuEntry, Recipe } from './types';

/* ------------------------------------------------------------------ */
/* Sauvegarde JSON                                                     */
/* ------------------------------------------------------------------ */

export type BackupRecipe = Omit<Recipe, 'tag' | 'createdBy'> & { tags: string[] };

/** Contenu de `.notre-semaine/sauvegarde.json`, tel qu'écrit par buildBackup. */
export interface Backup {
  savedAt: Date | null;
  savedBy: string;
  familyName: string;
  members: Member[];
  activityTypes: ActivityType[];
  pantry: string[] | null;
  recipes: BackupRecipe[];
  menu: Array<Omit<MenuEntry, 'contrib'>>;
  agenda: AgendaItem[];
  /** Photos trouvées à côté du JSON (zip), par identifiant de recette : data URL JPEG. */
  photos: Map<string, string>;
}

export class RestoreError extends Error {}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export function readBackupJson(text: string): Backup {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new RestoreError('Ce fichier n’est pas une sauvegarde lisible.');
  }
  if (raw?.format !== 'notre-semaine') throw new RestoreError('Ce fichier n’est pas une sauvegarde de Notre semaine.');
  const fam = (raw.famille ?? {}) as Record<string, unknown>;
  const recipes = arr<Record<string, unknown>>(raw.recettes)
    .filter((r) => typeof r?.id === 'string' && typeof r?.name === 'string' && r.name)
    .map(
      (r): BackupRecipe => ({
        id: r.id as string,
        name: r.name as string,
        tags: arr<string>(r.tags).filter((t) => typeof t === 'string'),
        frequency: (FREQUENCIES.some((f) => f.id === r.frequency) ? r.frequency : 'regulier') as Frequency,
        order: typeof r.order === 'number' ? r.order : undefined,
        minutes: typeof r.minutes === 'number' ? r.minutes : null,
        servings: typeof r.servings === 'number' && r.servings > 0 ? r.servings : 4,
        color: typeof r.color === 'string' ? r.color : '#F3D9C6',
        ingredients: arr<Ingredient>(r.ingredients).filter((i) => i && typeof i.name === 'string'),
        compose: Array.isArray(r.compose) ? (r.compose as ComposeGroup[]) : null,
        steps: arr<string>(r.steps).filter((s) => typeof s === 'string'),
      }),
    );
  const saved = typeof raw.sauvegarde === 'string' ? new Date(raw.sauvegarde) : null;
  return {
    savedAt: saved && !Number.isNaN(saved.getTime()) ? saved : null,
    savedBy: typeof raw.par === 'string' ? raw.par : '',
    familyName: typeof fam.nom === 'string' ? fam.nom : '',
    members: arr<Member>(fam.membres).filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string'),
    activityTypes: arr<ActivityType>(fam.activites).filter((t) => t && typeof t.id === 'string' && typeof t.label === 'string'),
    pantry: Array.isArray(fam.placard) ? (fam.placard as string[]) : null,
    recipes,
    menu: arr<Omit<MenuEntry, 'contrib'>>(raw.menu).filter((e) => e && typeof e.id === 'string' && typeof e.week === 'string'),
    agenda: arr<AgendaItem>(raw.agenda).filter((a) => a && typeof a.id === 'string' && typeof a.week === 'string' && typeof a.date === 'string'),
    photos: new Map(),
  };
}

function bytesToDataUrl(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(bin)}`;
}

/**
 * Sauvegarde trouvée dans un zip (copie téléchargée, ou dossier Dropbox entier) :
 * le JSON, et les photos des recettes rangées à côté.
 */
export function readBackupZip(files: Record<string, Uint8Array>): Backup {
  const jsonPath = Object.keys(files).find((p) => p === JSON_FILE || p.endsWith(`/${JSON_FILE}`));
  if (!jsonPath) throw new RestoreError('Aucune sauvegarde (.notre-semaine/sauvegarde.json) dans ce fichier.');
  const prefix = jsonPath.slice(0, jsonPath.length - JSON_FILE.length);
  const backup = readBackupJson(new TextDecoder().decode(files[jsonPath]));
  const names = recipeFileNames(backup.recipes as Recipe[]);
  for (const r of backup.recipes) {
    const bytes = files[`${prefix}${PHOTOS_DIR}/${names.get(r.id)}.jpg`];
    if (bytes?.length) backup.photos.set(r.id, bytesToDataUrl(bytes));
  }
  return backup;
}

/* ------------------------------------------------------------------ */
/* Ce que la restauration va faire                                     */
/* ------------------------------------------------------------------ */

export interface RestorePlan {
  /** Recettes absentes de l'appli (ni même identifiant, ni même nom). */
  missing: BackupRecipe[];
  /** Recettes de la sauvegarde qui existent encore (même identifiant) : remises dans leur état sauvegardé. */
  existing: BackupRecipe[];
  /** Identifiant de recette dans la sauvegarde → identifiant dans l'appli. */
  recipeIds: Map<string, string>;
  /** Identifiant de membre dans la sauvegarde → identifiant dans l'appli (même id, sinon même prénom). */
  memberIds: Map<string, string>;
  /** Profils sans compte absents de l'appli. */
  children: Member[];
  /** Types d'activités absents de l'appli. */
  activityTypes: ActivityType[];
  weeks: number;
}

export function planRestore(
  backup: Backup,
  current: { recipes: Pick<Recipe, 'id' | 'name'>[]; members: Member[]; activityTypes?: Record<string, ActivityType> },
): RestorePlan {
  const byId = new Map(current.recipes.map((r) => [r.id, r]));
  const byName = new Map(current.recipes.map((r) => [normalizeName(r.name), r]));
  const recipeIds = new Map<string, string>();
  const missing: BackupRecipe[] = [];
  const existing: BackupRecipe[] = [];
  for (const r of backup.recipes) {
    if (byId.has(r.id)) {
      recipeIds.set(r.id, r.id);
      existing.push(r);
      continue;
    }
    const same = byName.get(normalizeName(r.name));
    if (same) recipeIds.set(r.id, same.id);
    else {
      recipeIds.set(r.id, r.id);
      missing.push(r);
    }
  }

  const memberIds = new Map<string, string>();
  const children: Member[] = [];
  const currentById = new Map(current.members.map((m) => [m.id, m]));
  const currentByName = new Map(current.members.map((m) => [normalizeName(m.name), m]));
  for (const m of backup.members) {
    const found = currentById.get(m.id) ?? currentByName.get(normalizeName(m.name));
    if (found) memberIds.set(m.id, found.id);
    else if (!m.uid) {
      memberIds.set(m.id, m.id);
      children.push(m);
    }
  }

  return {
    missing,
    existing,
    recipeIds,
    memberIds,
    children,
    activityTypes: backup.activityTypes.filter((t) => !current.activityTypes?.[t.id]),
    weeks: new Set([...backup.menu.map((e) => e.week), ...backup.agenda.map((a) => a.week)]).size,
  };
}

/* ------------------------------------------------------------------ */
/* Note Obsidian → recette                                             */
/* ------------------------------------------------------------------ */

const FOOTER_RE = /^\*Note générée par l’appli/;

function frontmatterOf(md: string): { fields: Record<string, string | string[]>; body: string } {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { fields: {}, body: md };
  const fields: Record<string, string | string[]> = {};
  let listKey = '';
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && listKey) {
      (fields[listKey] as string[]).push(unquote(item[1]));
      continue;
    }
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    listKey = '';
    if (kv[2] === '') {
      listKey = kv[1];
      fields[listKey] = [];
    } else if (/^\[.*\]$/.test(kv[2])) {
      fields[kv[1]] = kv[2].slice(1, -1).split(',').map(unquote).filter(Boolean);
    } else fields[kv[1]] = unquote(kv[2]);
  }
  return { fields, body: md.slice(m[0].length) };
}

function unquote(s: string): string {
  const t = s.trim();
  if (/^".*"$/.test(t)) {
    try {
      return JSON.parse(t);
    } catch {
      return t.slice(1, -1);
    }
  }
  return t.replace(/^'(.*)'$/, '$1');
}

const LIST_RE = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/;

/**
 * Lit une recette écrite dans Obsidian : celle produite par la sauvegarde, ou une note
 * libre avec un titre, une section « Ingrédients » et une section « Étapes » (ou « Préparation »).
 */
export function parseRecipeNote(md: string, fileName: string, aisleMemory?: Record<string, string>): Omit<Recipe, 'id' | 'color'> | null {
  const { fields, body } = frontmatterOf(md.replace(/^﻿/, ''));
  let title = '';
  let section: 'intro' | 'ing' | 'steps' | 'compose' | 'other' = 'intro';
  let servingsFromHeading: number | null = null;
  const ingLines: string[] = [];
  const steps: string[] = [];
  const compose: ComposeGroup[] = [];
  const loose: string[] = [];

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line === '---' || FOOTER_RE.test(line) || /^!\[\[.*\]\]$/.test(line) || /^!\[.*\]\(.*\)$/.test(line)) continue;
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      if (!title) title = h1[1].trim();
      continue;
    }
    const h = line.match(/^#{2,6}\s+(.+)$/);
    if (h) {
      const n = normalizeName(h[1]);
      if (/ingredient/.test(n)) {
        section = 'ing';
        const s = h[1].match(/(\d+)\s*pers/i);
        if (s) servingsFromHeading = Number(s[1]);
      } else if (/etape|preparation|instruction|recette/.test(n)) section = 'steps';
      else if (/compose/.test(n)) section = 'compose';
      else section = 'other';
      continue;
    }
    const isList = LIST_RE.test(line);
    const text = line.replace(LIST_RE, '').trim();
    if (!text) continue;
    if (section === 'ing') {
      if (!/^_.*_$/.test(text)) ingLines.push(text);
    } else if (section === 'steps') steps.push(text);
    else if (section === 'compose') {
      const g = text.match(/^\*\*(.+?)\*\*\s*:?\s*(.*)$/) ?? text.match(/^(.+?)\s*:\s*(.*)$/);
      if (g) {
        const options = g[2] === '—' ? [] : g[2].split(',').map((o) => o.trim()).filter(Boolean);
        compose.push({ id: `g${compose.length + 1}`, label: g[1].trim(), options });
      }
    } else if (section === 'intro' && isList) loose.push(line);
  }

  // Note sans sections : les puces sont des ingrédients, les lignes numérotées des étapes.
  if (!ingLines.length && !steps.length && !compose.length) {
    for (const l of loose) {
      const text = l.replace(LIST_RE, '').trim();
      if (/^\s*\d+[.)]/.test(l)) steps.push(text);
      else ingLines.push(text);
    }
  }

  const name = (title || fileName.replace(/\.md$/i, '')).trim();
  if (!name) return null;
  const ingredients = ingLines.map((l) => parseIngredient(l, aisleMemory)).filter((x): x is Ingredient => x !== null);
  const freqField = typeof fields.frequence === 'string' ? normalizeName(fields.frequence) : '';
  const frequency = FREQUENCIES.find((f) => normalizeName(f.label) === freqField || f.id === freqField)?.id ?? 'regulier';
  const tags = Array.isArray(fields.etiquettes) ? fields.etiquettes.filter(Boolean) : [];
  const minutes = Number(fields.duree_min);
  const servings = Number(fields.personnes) || servingsFromHeading || 4;
  return {
    name,
    tag: tags[0] ?? '',
    tags,
    frequency,
    minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
    servings,
    ingredients,
    compose: compose.length ? compose : null,
    steps,
  };
}
