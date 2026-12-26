import { FREQUENCIES, activityLabel, compareRecipes, frequencyLabel, frequencyOf, recipeTags, type ActivityConfig } from './activities';
import { ingredientsToText, normalizeName } from './ingredients';
import { photoBytes } from './photo';
import { memberProgress } from './stars';
import type { AgendaItem, Family, Member, MenuEntry, Recipe } from './types';
import { SLOTS, parseWeekId, weekDays, weekRangeLabel } from './week';

/** Un fichier de la sauvegarde, chemin relatif au dossier choisi dans Dropbox. */
export interface BackupFile {
  path: string;
  /** Texte (notes, JSON) ou octets (photos). */
  content: string | Uint8Array;
}

export interface BackupInput {
  family: Pick<Family, 'name' | 'members' | 'activityTypes' | 'activityOverrides' | 'pantry'>;
  recipes: Recipe[];
  menu: MenuEntry[];
  agenda: AgendaItem[];
  exportedAt: Date;
  exportedBy: string;
}

export const INDEX_FILE = 'Notre semaine.md';
export const JSON_FILE = '.notre-semaine/sauvegarde.json';
export const RECIPES_DIR = 'Recettes';
export const WEEKS_DIR = 'Semaines';
export const PHOTOS_DIR = 'Recettes/photos';

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const FOOTER =
  '\n---\n*Note générée par l’appli Notre semaine. Modifiez-la dans l’appli : ce fichier est réécrit à chaque sauvegarde.*\n';

/* ------------------------------------------------------------------ */
/* Outils                                                              */
/* ------------------------------------------------------------------ */

/** Nom de fichier compatible Dropbox, Android et liens Obsidian. */
export function safeFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|#^[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
  return cleaned || 'Sans titre';
}

type FmValue = string | number | string[] | null | undefined;

function frontmatter(fields: Record<string, FmValue>): string {
  const lines = ['---'];
  for (const [k, v] of Object.entries(fields)) {
    if (v === null || v === undefined || v === '') continue;
    if (Array.isArray(v)) {
      if (!v.length) continue;
      lines.push(`${k}:`);
      v.forEach((x) => lines.push(`  - ${JSON.stringify(x)}`));
    } else if (typeof v === 'number') lines.push(`${k}: ${v}`);
    else lines.push(`${k}: ${JSON.stringify(v)}`);
  }
  lines.push('---');
  return lines.join('\n');
}

const tagOf = (s: string) => normalizeName(s).replace(/ /g, '-');

function weekFileBase(weekId: string): string {
  const { year, week } = parseWeekId(weekId);
  return `${year}-S${String(week).padStart(2, '0')}`;
}

function dateLabel(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()} à ${hh}:${mm}`;
}

/** Noms de fichiers uniques pour les recettes (deux recettes homonymes ne s'écrasent pas). */
export function recipeFileNames(recipes: Recipe[]): Map<string, string> {
  const used = new Map<string, number>();
  const out = new Map<string, string>();
  const sorted = [...recipes].sort((a, b) => a.id.localeCompare(b.id));
  for (const r of sorted) {
    const base = safeFileName(r.name);
    const key = base.toLowerCase();
    const n = (used.get(key) ?? 0) + 1;
    used.set(key, n);
    out.set(r.id, n === 1 ? base : `${base} (${n})`);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Notes                                                               */
/* ------------------------------------------------------------------ */

export function recipeToMarkdown(r: Recipe, photoFile?: string): string {
  const parts = [
    frontmatter({
      etiquettes: recipeTags(r),
      frequence: frequencyLabel(frequencyOf(r)),
      duree_min: r.minutes ?? null,
      personnes: r.servings,
      tags: ['recette', ...recipeTags(r).map(tagOf), tagOf(frequencyLabel(frequencyOf(r)))],
    }),
    '',
    `# ${r.name}`,
    '',
    ...(photoFile ? [`![[${photoFile}]]`, ''] : []),
    ...(r.compose?.length
      ? ['## À composer', '', ...r.compose.map((g) => `- **${g.label}** : ${g.options.join(', ') || '—'}`)]
      : [
          `## Ingrédients (${r.servings} personne${r.servings > 1 ? 's' : ''})`,
          '',
          ...(r.ingredients.length
            ? ingredientsToText(r.ingredients)
                .split('\n')
                .map((l) => `- ${l}`)
            : ['_Aucun ingrédient._']),
        ]),
  ];
  if (r.steps.length) {
    parts.push('', '## Étapes', '', ...r.steps.map((s, i) => `${i + 1}. ${s}`));
  }
  return parts.join('\n') + '\n' + FOOTER;
}

export function weekToMarkdown(
  weekId: string,
  menu: MenuEntry[],
  agenda: AgendaItem[],
  members: Member[],
  recipeLink: (recipeId: string, fallbackName: string) => string,
  activities?: ActivityConfig,
): string {
  const days = weekDays(weekId);
  const { year, week } = parseWeekId(weekId);
  const membersById = new Map(members.map((m) => [m.id, m]));
  const who = (id?: string) => (id ? membersById.get(id)?.name : undefined);

  const lines = [
    frontmatter({ semaine: weekId, du: days[0].key, au: days[6].key, tags: ['semaine'] }),
    '',
    `# Semaine ${week} · ${weekRangeLabel(weekId)} ${year}`,
    '',
    '## Menu',
    '',
  ];
  if (menu.length) {
    for (const e of [...menu].sort((a, b) => a.recipeName.localeCompare(b.recipeName, 'fr'))) {
      lines.push(`- ${recipeLink(e.recipeId, e.recipeName)}${e.detail ? ` : ${e.detail}` : ` · ${e.servings} pers.`}`);
    }
  } else lines.push('_Aucun repas au menu._');

  lines.push('', '## Agenda', '');
  let any = false;
  for (const d of days) {
    const items = agenda
      .filter((a) => a.date === d.key)
      .sort((a, b) => SLOTS.findIndex((s) => s.id === a.slot) - SLOTS.findIndex((s) => s.id === b.slot));
    if (!items.length) continue;
    any = true;
    lines.push(`### ${d.long} ${d.dayOfMonth} ${MONTHS_LONG[d.month]}`, '');
    for (const i of items) {
      const slot = SLOTS.find((s) => s.id === i.slot)?.label ?? i.slot;
      if (i.kind === 'meal') {
        const entry = menu.find((e) => e.id === i.menuEntryId);
        lines.push(`- ${slot} : ${recipeLink(i.recipeId ?? '', entry?.recipeName ?? 'Repas')}`);
      } else {
        const note = i.note ? ` — ${i.note}` : '';
        lines.push(`- [${i.done ? 'x' : ' '}] ${slot} : ${activityLabel(i, who(i.memberId), activities)}${note}`);
      }
    }
    lines.push('');
  }
  if (!any) lines.push('_Rien de prévu._', '');

  const progress = members.map((m) => memberProgress(m, agenda)).filter((p) => p.maxStars > 0);
  if (progress.length) {
    lines.push('## Objectifs de la semaine', '');
    for (const p of progress) {
      const q = p.quotas;
      const parts = [
        q.sport ? `sport ${p.sportDone}/${q.sport}` : '',
        q.stretch ? `étirements ${p.stretchDone}/${q.stretch}` : '',
        q.date ? `dates ${p.dateDone}/${q.date}` : '',
        q.walk ? `balades ${p.walkDone}/${q.walk}` : '',
        q.tasks ? `petites tâches ${p.tasksDone}/${q.tasks}` : '',
      ].filter(Boolean);
      lines.push(`- ${p.member.name} : ${'★'.repeat(p.stars)}${'☆'.repeat(p.maxStars - p.stars)} (${p.stars}/${p.maxStars}) · ${parts.join(', ')}`);
    }
    const stars = progress.reduce((a, p) => a + p.stars, 0);
    const max = progress.reduce((a, p) => a + p.maxStars, 0);
    lines.push(`- Famille : ${stars}/${max}`, '');
  }
  return lines.join('\n') + FOOTER;
}

function indexMarkdown(input: BackupInput, names: Map<string, string>, weekIds: string[]): string {
  const members = Object.values(input.family.members ?? {}).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const lines = [
    frontmatter({ famille: input.family.name, sauvegarde: input.exportedAt.toISOString(), par: input.exportedBy }),
    '',
    `# ${input.family.name}`,
    '',
    `Sauvegarde du ${dateLabel(input.exportedAt)} par ${input.exportedBy}. Ces notes sont générées par l’appli Notre semaine : modifiez les recettes dans l’appli.`,
    '',
    '## Membres et objectifs',
    '',
    ...members.map((m) => `- ${m.name} : ${m.quotas?.sport ?? 0} sport, ${m.quotas?.stretch ?? 0} étirements par semaine`),
    '',
    `## Recettes (${input.recipes.length})`,
    '',
  ];
  for (const f of FREQUENCIES) {
    const list = input.recipes.filter((r) => frequencyOf(r) === f.id).sort(compareRecipes);
    if (!list.length) continue;
    lines.push(`### ${f.plural}`, '');
    list.forEach((r) => lines.push(`- [[${names.get(r.id)}]]${recipeTags(r).length ? ` · ${recipeTags(r).join(', ')}` : ''}`));
    lines.push('');
  }
  if (weekIds.length) {
    lines.push('## Semaines', '');
    [...weekIds]
      .sort()
      .reverse()
      .forEach((w) => lines.push(`- [[${weekFileBase(w)}]] · ${weekRangeLabel(w)} ${parseWeekId(w).year}`));
    lines.push('');
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Sauvegarde complète                                                 */
/* ------------------------------------------------------------------ */

/**
 * Produit tous les fichiers de la sauvegarde :
 * une note par recette, une note par semaine, une note d'accueil
 * et un fichier JSON complet (pour une restauration future).
 */
export function buildBackup(input: BackupInput): BackupFile[] {
  const names = recipeFileNames(input.recipes);
  const byId = new Map(input.recipes.map((r) => [r.id, r]));
  const link = (id: string, fallback: string) => {
    const n = names.get(id);
    if (!n) return fallback;
    const r = byId.get(id)!;
    return n === r.name ? `[[${n}]]` : `[[${n}|${r.name}]]`;
  };
  const members = Object.values(input.family.members ?? {});

  const files: BackupFile[] = [];
  for (const r of input.recipes) {
    const bytes = r.photo ? photoBytes(r.photo) : null;
    const photoFile = bytes ? `${names.get(r.id)}.jpg` : undefined;
    files.push({ path: `${RECIPES_DIR}/${names.get(r.id)}.md`, content: recipeToMarkdown(r, photoFile) });
    if (bytes && photoFile) files.push({ path: `${PHOTOS_DIR}/${photoFile}`, content: bytes });
  }

  const weekIds = [...new Set([...input.menu.map((m) => m.week), ...input.agenda.map((a) => a.week)])].filter((w) =>
    /^\d{4}-W\d{2}$/.test(w),
  );
  for (const w of weekIds) {
    files.push({
      path: `${WEEKS_DIR}/${weekFileBase(w)}.md`,
      content: weekToMarkdown(
        w,
        input.menu.filter((m) => m.week === w),
        input.agenda.filter((a) => a.week === w),
        members,
        link,
        input.family,
      ),
    });
  }

  // On ne garde que les champs utiles (pas d'horodatages Firestore).
  const recipe = (r: Recipe) => ({
    id: r.id,
    name: r.name,
    tags: recipeTags(r),
    frequency: frequencyOf(r),
    order: r.order ?? null,
    minutes: r.minutes,
    servings: r.servings,
    color: r.color,
    ingredients: r.ingredients,
    compose: r.compose ?? null,
    steps: r.steps,
  });
  const entry = ({ id, week, recipeId, recipeName, detail, servings }: MenuEntry) => ({ id, week, recipeId, recipeName, detail, servings });
  const item = ({ id, week, date, slot, kind, menuEntryId, recipeId, memberId, text, note, activityId, label, done }: AgendaItem) =>
    ({ id, week, date, slot, kind, menuEntryId, recipeId, memberId, text, note, activityId, label, done });
  files.push({
    path: JSON_FILE,
    content: JSON.stringify(
      {
        format: 'notre-semaine',
        version: 1,
        sauvegarde: input.exportedAt.toISOString(),
        par: input.exportedBy,
        famille: {
          nom: input.family.name,
          membres: members,
          activites: Object.values(input.family.activityTypes ?? {}),
          ...(input.family.pantry ? { placard: input.family.pantry } : {}),
        },
        recettes: input.recipes.map(recipe),
        menu: input.menu.map(entry),
        agenda: input.agenda.map(item),
      },
      null,
      2,
    ),
  });
  files.push({ path: INDEX_FILE, content: indexMarkdown(input, names, weekIds) });
  return files;
}
