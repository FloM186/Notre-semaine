import { GROCERIES } from './groceries';
import type { Ingredient, Unit } from './types';

export const AISLES = [
  'Fruits & légumes',
  'Boulangerie',
  'Boucherie & charcuterie',
  'Poissonnerie',
  'Crèmerie & œufs',
  'Épicerie',
  'Surgelés',
  'Boissons',
  'Hygiène & maison',
  'Divers',
] as const;

export const DEFAULT_AISLE = 'Divers';

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

/** Minuscules, sans accents ni pluriels simples : « Œufs » et « oeuf » donnent « oeuf ». */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => (w.length > 3 && /[sx]$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w))
    .join(' ');
}

export function itemKey(name: string, unit: Unit): string {
  return `${normalizeName(name)}|${unit}`;
}

/** Identifiant de document Firestore stable pour un article de courses. */
export function itemId(name: string, unit: Unit): string {
  const n = normalizeName(name).replace(/ /g, '-') || 'article';
  const u = unit ? normalizeName(unit).replace(/ /g, '-') : 'u';
  return `${n}--${u}`;
}

export function capitalize(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ------------------------------------------------------------------ */
/* Unités                                                              */
/* ------------------------------------------------------------------ */

const UNIT_ALIASES: Array<[string, Unit, number]> = [
  ['kilogrammes', 'g', 1000],
  ['kilogramme', 'g', 1000],
  ['kilos', 'g', 1000],
  ['kilo', 'g', 1000],
  ['kg', 'g', 1000],
  ['grammes', 'g', 1],
  ['gramme', 'g', 1],
  ['gr', 'g', 1],
  ['g', 'g', 1],
  ['litres', 'ml', 1000],
  ['litre', 'ml', 1000],
  ['l', 'ml', 1000],
  ['dl', 'ml', 100],
  ['cl', 'ml', 10],
  ['ml', 'ml', 1],
  ['cuillères à soupe', 'c. à s.', 1],
  ['cuillère à soupe', 'c. à s.', 1],
  ['cuil. à soupe', 'c. à s.', 1],
  ['c. à soupe', 'c. à s.', 1],
  ['c.à.s.', 'c. à s.', 1],
  ['c.à.s', 'c. à s.', 1],
  ['c. à s.', 'c. à s.', 1],
  ['càs', 'c. à s.', 1],
  ['cs', 'c. à s.', 1],
  ['cuillères à café', 'c. à c.', 1],
  ['cuillère à café', 'c. à c.', 1],
  ['cuil. à café', 'c. à c.', 1],
  ['c. à café', 'c. à c.', 1],
  ['c.à.c.', 'c. à c.', 1],
  ['c.à.c', 'c. à c.', 1],
  ['c. à c.', 'c. à c.', 1],
  ['càc', 'c. à c.', 1],
  ['cc', 'c. à c.', 1],
  ['pots', 'pot', 1],
  ['pot', 'pot', 1],
  ['boîtes', 'boîte', 1],
  ['boîte', 'boîte', 1],
  ['boites', 'boîte', 1],
  ['boite', 'boîte', 1],
  ['sachets', 'sachet', 1],
  ['sachet', 'sachet', 1],
  ['briques', 'brique', 1],
  ['brique', 'brique', 1],
  ['paquets', 'paquet', 1],
  ['paquet', 'paquet', 1],
  ['tranches', 'tranche', 1],
  ['tranche', 'tranche', 1],
  ['gousses', 'gousse', 1],
  ['gousse', 'gousse', 1],
  ['bottes', 'botte', 1],
  ['botte', 'botte', 1],
  ['bouteilles', 'bouteille', 1],
  ['bouteille', 'bouteille', 1],
  ['barquettes', 'barquette', 1],
  ['barquette', 'barquette', 1],
  ['pincées', 'pincée', 1],
  ['pincée', 'pincée', 1],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const UNIT_RE_SRC = [...UNIT_ALIASES]
  .sort((a, b) => b[0].length - a[0].length)
  .map((a) => escapeRe(a[0]))
  .join('|');
const NUM_SRC = String.raw`\d+\/\d+|\d+(?:[.,]\d+)?|[½¼¾⅓⅔]`;

// « 400 g de pâtes », « 2 boîtes pois chiches », « 1/2 citron », « 3 c. à soupe d'huile »
const LEADING_RE = new RegExp(
  String.raw`^(${NUM_SRC})\s*(?:(${UNIT_RE_SRC})(?=[\s'’]|$)\.?)?\s*(?:(?:de|d['’])\s*)?(.+)$`,
  'i',
);
// « lait 1 L », « pâtes 500g »
const TRAILING_RE = new RegExp(String.raw`^(.+?)\s+(${NUM_SRC})\s*(?:(${UNIT_RE_SRC})\.?)?$`, 'i');

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseNumber(raw: string): number {
  if (FRACTIONS[raw] !== undefined) return FRACTIONS[raw];
  if (raw.includes('/')) {
    const [a, b] = raw.split('/').map(Number);
    return b ? a / b : 0;
  }
  return parseFloat(raw.replace(',', '.'));
}

function resolveUnit(raw: string | undefined): [Unit, number] {
  if (!raw) return ['', 1];
  const low = raw.toLowerCase();
  const found = UNIT_ALIASES.find((a) => a[0] === low);
  return found ? [found[1], found[2]] : ['', 1];
}

/**
 * Transforme une ligne libre en ingrédient.
 * Les quantités sont ramenées en g ou ml pour pouvoir les additionner.
 */
export function parseIngredient(line: string, aisleMemory?: Record<string, string>): Ingredient | null {
  const text = line.trim().replace(/\s+/g, ' ').replace(/^[-•*]\s*/, '');
  if (!text) return null;

  let qty = 0;
  let unit: Unit = '';
  let name = text;

  const lead = text.match(LEADING_RE);
  const trail = lead ? null : text.match(TRAILING_RE);
  if (lead) {
    const [u, factor] = resolveUnit(lead[2]);
    qty = parseNumber(lead[1]) * factor;
    unit = u;
    name = lead[3];
  } else if (trail) {
    const [u, factor] = resolveUnit(trail[3]);
    qty = parseNumber(trail[2]) * factor;
    unit = u;
    name = trail[1];
  }

  name = capitalize(name.replace(/^(?:de|d['’])\s*/i, ''));
  if (!name) return null;
  return { qty: roundQty(qty), unit, name, aisle: guessAisle(name, aisleMemory) };
}

export function parseIngredients(text: string, aisleMemory?: Record<string, string>): Ingredient[] {
  return text
    .split('\n')
    .map((l) => parseIngredient(l, aisleMemory))
    .filter((x): x is Ingredient => x !== null);
}

function roundQty(q: number): number {
  return Math.round(q * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/* Affichage                                                           */
/* ------------------------------------------------------------------ */

const PLURALS: Partial<Record<Unit, string>> = {
  pot: 'pots',
  boîte: 'boîtes',
  sachet: 'sachets',
  brique: 'briques',
  paquet: 'paquets',
  tranche: 'tranches',
  gousse: 'gousses',
  botte: 'bottes',
  bouteille: 'bouteilles',
  barquette: 'barquettes',
  pincée: 'pincées',
};

const WHOLE_UNITS: Unit[] = ['', 'pot', 'boîte', 'sachet', 'brique', 'paquet', 'tranche', 'gousse', 'botte', 'bouteille', 'barquette'];

export function fmtNum(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (r === 0.5) return '½';
  if (r === 0.25) return '¼';
  if (r === 0.75) return '¾';
  return String(r).replace('.', ',');
}

/** Quantité exacte, pour une recette : « 400 g », « 20 cl », « ½ », « 2 boîtes ». */
export function formatQty(qty: number, unit: Unit): string {
  if (!qty || qty <= 0) return '';
  switch (unit) {
    case 'g':
      return qty >= 1000 ? `${fmtNum(qty / 1000)} kg` : `${fmtNum(Math.round(qty))} g`;
    case 'ml':
      if (qty >= 1000) return `${fmtNum(qty / 1000)} L`;
      if (qty >= 10 && Math.round(qty) % 10 === 0) return `${fmtNum(qty / 10)} cl`;
      return `${fmtNum(Math.round(qty))} ml`;
    case '':
      return fmtNum(qty);
    default: {
      const label = qty > 1 && PLURALS[unit] ? PLURALS[unit] : unit;
      return `${fmtNum(qty)} ${label}`;
    }
  }
}

/** Quantité à acheter : on arrondit au supérieur ce qui s'achète à l'unité. */
export function formatShoppingQty(qty: number, unit: Unit): string {
  if (!qty || qty <= 0) return '';
  if (WHOLE_UNITS.includes(unit)) {
    const n = Math.ceil(qty - 1e-9);
    if (unit === '') return `×${n}`;
    return formatQty(n, unit);
  }
  return formatQty(qty, unit);
}

/* ------------------------------------------------------------------ */
/* Rayons                                                              */
/* ------------------------------------------------------------------ */

const AISLE_WORDS: Record<string, string[]> = {
  'Fruits & légumes': [
    'pousse de soja', 'pousses de soja', 'aneth', 'oignon nouveau',
    'pomme', 'poire', 'banane', 'orange', 'citron', 'citron vert', 'clémentine', 'mandarine', 'kiwi', 'fraise',
    'framboise', 'myrtille', 'raisin', 'ananas', 'mangue', 'melon', 'pastèque', 'pêche', 'nectarine', 'abricot',
    'cerise', 'prune', 'avocat', 'tomate', 'tomate cerise', 'salade', 'laitue', 'roquette', 'mâche', 'épinard',
    'courgette', 'aubergine', 'poivron', 'concombre', 'carotte', 'poireau', 'oignon', 'échalote', 'ail',
    'pomme de terre', 'patate', 'patate douce', 'chou', 'brocoli', 'chou-fleur', 'haricot vert', 'champignon',
    'radis', 'betterave', 'céleri', 'fenouil', 'navet', 'potiron', 'courge', 'butternut', 'persil', 'basilic',
    'coriandre', 'ciboulette', 'menthe', 'thym', 'romarin', 'gingembre', 'endive', 'artichaut', 'asperge',
    'légume', 'fruit', 'herbes', 'romaine', 'citronnelle', 'petits pois frais',
  ],
  Boulangerie: [
    'chouquette', 'pain burger', 'mini pain burger','pain', 'baguette', 'brioche', 'croissant', 'pain au chocolat', 'viennoiserie', 'pain complet'],
  'Boucherie & charcuterie': [
    'charcuterie', 'émincé de poulet',
    'bœuf', 'steak', 'steak haché', 'viande', 'viande hachée', 'haché', 'poulet', 'blanc de poulet', 'dinde',
    'porc', 'veau', 'agneau', 'canard', 'lardon', 'jambon', 'saucisse', 'chipolata', 'merguez', 'bacon', 'chorizo',
    'saucisson', 'escalope', 'rôti', 'côte', 'filet mignon', 'cuisse', 'magret', 'pilon',
  ],
  Poissonnerie: [
    'surimi',
    'poisson', 'saumon', 'cabillaud', 'colin', 'merlu', 'crevette', 'moule', 'truite', 'lieu', 'dorade', 'bar',
    'fruits de mer', 'pavé de saumon', 'filet de poisson', 'thon frais',
  ],
  'Crèmerie & œufs': [
    'cheddar',
    'galette', 'houmous',
    'lait', 'beurre', 'crème', 'crème fraîche', 'fromage', 'gruyère', 'emmental', 'comté', 'parmesan', 'mozzarella',
    'feta', 'chèvre', 'ricotta', 'mascarpone', 'raclette', 'reblochon', 'camembert', 'yaourt', 'yogourt', 'skyr',
    'fromage blanc', 'œuf', 'pâte brisée', 'pâte feuilletée', 'pâte à pizza', 'pâte sablée', 'petit suisse',
    'fromage râpé', 'gruyère râpé', 'dessert lacté',
  ],
  Épicerie: [
    'muesli', 'granola', 'corn flakes', "flocons d'avoine", 'flocons d’avoine', 'sauce burger',
    'badiane', 'nuoc-mâm', 'nuoc mam', 'bouquet garni', 'nouilles de riz',
    'pâtes', 'spaghetti', 'tagliatelle', 'coquillette', 'penne', 'fusilli', 'macaroni', 'lasagne', 'riz', 'semoule',
    'quinoa', 'boulgour', 'lentille', 'pois chiche', 'haricot rouge', 'haricot blanc', 'farine', 'sucre', 'sel',
    'poivre', 'huile', "huile d'olive", 'vinaigre', 'moutarde', 'mayonnaise', 'ketchup', 'sauce', 'sauce tomate',
    'concentré de tomate', 'coulis de tomate', 'tomates pelées', 'épice', 'curry', 'cumin', 'paprika', 'cannelle',
    'muscade', 'bouillon', 'conserve', 'thon', 'sardine', 'maïs', 'lait de coco', 'crème de coco', 'chocolat',
    'café', 'thé', 'tisane', 'céréale', 'biscuit', 'confiture', 'miel', 'compote', 'levure', 'chapelure', 'croûton',
    'olive', 'cornichon', 'noix', 'amande', 'noisette', 'raisin sec', 'pain de mie', 'tortilla', 'wrap', 'nouille',
    'vermicelle', 'purée en flocons', 'chips', 'gâteau', 'bonbon', 'cacao', 'sirop d’érable', 'pâte à tartiner',
    'petits pois', 'flageolet', 'sauce soja', 'pesto', 'cube', 'fond de veau', 'maïzena',
  ],
  Surgelés: ['surgelé', 'glace', 'frite', 'poêlée', 'pizza surgelée', 'légumes surgelés', 'crème glacée'],
  Boissons: [
    'smoothie','eau', 'eau gazeuse', 'jus', "jus d'orange", 'soda', 'bière', 'vin', 'sirop', 'limonade', 'coca', 'lait végétal'],
  'Hygiène & maison': [
    'papier toilette', 'essuie-tout', 'sopalin', 'lessive', 'liquide vaisselle', 'pastille lave-vaisselle',
    'tablette lave-vaisselle', 'éponge', 'sac poubelle', 'savon', 'gel douche', 'shampoing', 'dentifrice',
    'brosse à dents', 'coton', 'couche', 'lingette', 'mouchoir', 'déodorant', 'produit ménager', 'aluminium',
    'film alimentaire', 'papier cuisson', 'adoucissant', 'javel',
  ],
};

const AISLE_INDEX: Array<[string, string]> = Object.entries(AISLE_WORDS).flatMap(([aisle, words]) =>
  words.map((w) => [normalizeName(w), aisle] as [string, string]),
);

/**
 * Devine le rayon : le mot-clé trouvé le plus tôt dans le nom l'emporte,
 * puis le plus long (« lait de coco » → Épicerie, « sauce tomate » → Épicerie).
 * Les choix déjà faits par la famille (aisleMemory) sont prioritaires.
 */
let CORPUS: Map<string, string> | null = null;

/** Rayon d'un produit courant connu tel quel (« Lardons », « Papier toilette »…). */
function corpusAisle(n: string): string | undefined {
  if (!CORPUS) {
    CORPUS = new Map();
    for (const [aisle, names] of Object.entries(GROCERIES)) for (const name of names) CORPUS.set(normalizeName(name), aisle);
  }
  return CORPUS.get(n);
}

export function guessAisle(name: string, aisleMemory?: Record<string, string>): string {
  const n = normalizeName(name);
  if (aisleMemory?.[n]) return aisleMemory[n];
  const known = corpusAisle(n);
  if (known) return known;
  const padded = ` ${n} `;
  let best: { pos: number; len: number; aisle: string } | null = null;
  for (const [kw, aisle] of AISLE_INDEX) {
    const pos = padded.indexOf(` ${kw} `);
    if (pos === -1) continue;
    if (!best || pos < best.pos || (pos === best.pos && kw.length > best.len)) {
      best = { pos, len: kw.length, aisle };
    }
  }
  return best ? best.aisle : DEFAULT_AISLE;
}

/* ------------------------------------------------------------------ */
/* Agrégation                                                          */
/* ------------------------------------------------------------------ */

export interface AggregatedIngredient {
  id: string;
  key: string;
  name: string;
  unit: Unit;
  qty: number;
  aisle: string;
}

/** Met les ingrédients à l'échelle et regroupe ceux qui tombent sur le même article. */
export function aggregateIngredients(ings: Ingredient[], factor = 1): AggregatedIngredient[] {
  const map = new Map<string, AggregatedIngredient>();
  for (const ing of ings) {
    const id = itemId(ing.name, ing.unit);
    const prev = map.get(id);
    const qty = roundQty(ing.qty * factor);
    if (prev) prev.qty = roundQty(prev.qty + qty);
    else map.set(id, { id, key: itemKey(ing.name, ing.unit), name: ing.name, unit: ing.unit, qty, aisle: ing.aisle });
  }
  return [...map.values()];
}

/** Texte éditable à partir d'ingrédients (inverse de parseIngredients). */
export function ingredientsToText(ings: Ingredient[]): string {
  return ings
    .map((i) => {
      const q = formatQty(i.qty, i.unit);
      return q ? `${q} ${i.name.charAt(0).toLowerCase()}${i.name.slice(1)}` : i.name;
    })
    .join('\n');
}
