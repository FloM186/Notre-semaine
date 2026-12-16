import { normalizeName, parseIngredients } from './ingredients';
import { RECIPE_COLORS } from './seed';
import type { ComposeGroup, Frequency, Recipe } from './types';

/** Change à chaque ajout de recettes au catalogue : le bandeau « nouvelles recettes » réapparaît. */
export const CATALOG_VERSION = 3;

/** Groupes par défaut du « Miam composé ». */
export const DEFAULT_COMPOSE: ComposeGroup[] = [
  { id: 'feculents', label: 'Féculents', options: ['Riz', 'Pâtes', 'Lentilles', 'Quinoa', 'Semoule', 'Pommes de terre', 'Patate douce'] },
  { id: 'legumes', label: 'Légumes', options: ['Épinards', 'Brocolis', 'Petits pois', 'Haricots verts', 'Asperges', 'Maïs', 'Courgettes'] },
  { id: 'proteines', label: 'Protéines', options: ['Crevettes', 'Jambon', 'Œufs', 'Thon', 'Poulet', 'Saumon fumé', 'Feta'] },
  { id: 'sauces', label: 'Sauces', options: ['Vinaigrette moutarde', 'Sauce soja-sésame', 'Pesto', 'Sauce yaourt-citron', 'Sauce teriyaki', 'Houmous'] },
];

/** Groupes du « Petit-déj composé ». */
export const BREAKFAST_COMPOSE: ComposeGroup[] = [
  { id: 'cereales', label: 'Céréales', options: ['Muesli', 'Flocons d’avoine', 'Granola', 'Corn flakes', 'Céréales au chocolat', 'Pain complet'] },
  { id: 'viennoiseries', label: 'Viennoiseries', options: ['Croissants', 'Pains au chocolat', 'Brioche', 'Pains aux raisins', 'Chouquettes', 'Baguette'] },
  { id: 'fruits', label: 'Fruits', options: ['Bananes', 'Pommes', 'Oranges', 'Clémentines', 'Kiwis', 'Fraises', 'Myrtilles'] },
  { id: 'boissons', label: 'Boissons', options: ['Café', 'Thé', 'Jus d’orange', 'Lait', 'Chocolat en poudre', 'Smoothie'] },
];

interface CatalogEntry {
  name: string;
  tags: string[];
  frequency?: Frequency;
  minutes: number;
  ingredients: string;
  steps: string[];
  compose?: ComposeGroup[];
}

const ENTRIES: CatalogEntry[] = [
  {
    name: 'Miam composé',
    tags: ['Rapide', 'Frigo'],
    minutes: 15,
    ingredients: '',
    compose: DEFAULT_COMPOSE,
    steps: ['Cuire le féculent choisi.', 'Poêler ou réchauffer les légumes.', 'Assembler dans les assiettes avec la protéine et la sauce.'],
  },
  {
    name: 'Petits sandwichs bacon',
    tags: ['Petit-déj'],
    minutes: 15,
    ingredients: '8 mini pains burger\n8 tranches bacon\n4 œufs\n8 tranches cheddar\n4 c. à soupe sauce burger',
    steps: [
      'Toaster les petits pains coupés en deux.',
      'Griller le bacon, cuire les œufs au plat.',
      'Monter : pain, sauce, cheddar, œuf, bacon, puis refermer.',
    ],
  },
  {
    name: 'Petit-déj composé',
    tags: ['Petit-déj'],
    minutes: 10,
    ingredients: '',
    compose: BREAKFAST_COMPOSE,
    steps: ['Choisir une céréale ou une viennoiserie.', 'Ajouter un fruit.', 'Servir avec une boisson chaude ou un jus.'],
  },
  {
    name: 'Galette de sarrasin',
    tags: ['Rapide', 'Classique'],
    minutes: 20,
    ingredients: '4 galettes de sarrasin\n4 tranches jambon\n4 œufs\n150 g emmental râpé\n20 g beurre\n1 salade',
    steps: [
      'Faire fondre un peu de beurre dans une poêle chaude, y poser une galette.',
      'Garnir d’emmental et de jambon, casser un œuf au centre.',
      'Replier les bords quand le blanc est pris, servir avec la salade.',
    ],
  },
  {
    name: 'Phở au saté',
    tags: ['Asiatique', 'Soupe'],
    minutes: 40,
    ingredients:
      '300 g nouilles de riz\n400 g bœuf en fines tranches\n1,5 L bouillon de bœuf\n2 c. à soupe sauce saté\n2 c. à soupe nuoc-mâm\n1 oignon\n30 g gingembre\n2 étoiles de badiane\n200 g pousses de soja\n1 botte coriandre\n1 citron vert',
    steps: [
      'Faire mijoter 20 min le bouillon avec l’oignon, le gingembre et la badiane.',
      'Ajouter la sauce saté et le nuoc-mâm.',
      'Cuire les nouilles, les répartir dans les bols avec le bœuf cru.',
      'Verser le bouillon bouillant, garnir de soja, coriandre et citron vert.',
    ],
  },
  {
    name: 'Poulet sauce champignons',
    tags: ['Classique'],
    minutes: 30,
    ingredients: '4 blancs de poulet\n300 g champignons\n20 cl crème fraîche\n1 échalote\n15 g beurre\n300 g riz',
    steps: [
      'Dorer les blancs de poulet au beurre, réserver.',
      'Faire revenir l’échalote et les champignons émincés.',
      'Ajouter la crème, remettre le poulet et laisser mijoter 10 min. Servir avec le riz.',
    ],
  },
  {
    name: 'Soupe au potiron',
    tags: ['Soupe', 'Hiver', 'Végé'],
    minutes: 40,
    ingredients: '1 kg potiron\n2 pommes de terre\n1 oignon\n1 cube de bouillon\n20 cl crème fraîche',
    steps: [
      'Éplucher et couper le potiron, les pommes de terre et l’oignon.',
      'Couvrir d’eau avec le cube de bouillon, cuire 25 min.',
      'Mixer avec la crème, saler et poivrer.',
    ],
  },
  {
    name: 'Tartiflette',
    tags: ['Hiver', 'Four'],
    frequency: 'occasionnel',
    minutes: 60,
    ingredients: '1 kg pommes de terre\n1 reblochon\n200 g lardons\n2 oignons\n10 cl crème fraîche\n10 cl vin blanc',
    steps: [
      'Cuire les pommes de terre à l’eau 15 min, les couper en rondelles.',
      'Faire revenir oignons et lardons, déglacer au vin blanc.',
      'Alterner dans un plat pommes de terre, lardons et crème, poser le reblochon coupé en deux.',
      'Cuire 25 min à 200 °C.',
    ],
  },
  {
    name: 'Raclette',
    tags: ['Hiver', 'Convivial'],
    frequency: 'occasionnel',
    minutes: 20,
    ingredients: '800 g fromage à raclette\n1,5 kg pommes de terre\n400 g charcuterie\n1 pot cornichons\n1 salade',
    steps: ['Cuire les pommes de terre en robe des champs.', 'Préchauffer l’appareil à raclette.', 'Servir avec la charcuterie, les cornichons et la salade.'],
  },
  {
    name: 'Yakisoba',
    tags: ['Asiatique', 'Rapide'],
    minutes: 25,
    ingredients: '400 g nouilles yakisoba\n300 g émincé de poulet\n¼ chou\n2 carottes\n1 oignon\n4 c. à soupe sauce yakisoba\n2 c. à soupe sauce soja',
    steps: [
      'Cuire les nouilles selon le paquet, égoutter.',
      'Faire sauter le poulet puis les légumes émincés à feu vif.',
      'Ajouter les nouilles et les sauces, mélanger 2 min.',
    ],
  },
  {
    name: 'Pâtes de Papa Lapin',
    tags: ['Enfants', 'Rapide'],
    minutes: 15,
    ingredients: '400 g pâtes\nSauce de Maman Lapin\n100 g fromage râpé',
    steps: ['Cuire les pâtes.', 'Napper de sauce de Maman Lapin.', 'Parsemer de fromage râpé.'],
  },
  {
    name: 'Saumon grillé',
    tags: ['Rapide', 'Poisson'],
    minutes: 20,
    ingredients: '4 pavés de saumon\n1 citron\n2 c. à soupe huile d’olive\n1 botte aneth\n500 g haricots verts',
    steps: [
      'Huiler et saler les pavés de saumon.',
      'Griller 4 min côté peau, puis 2 min de l’autre côté.',
      'Servir avec le citron, l’aneth et les haricots verts.',
    ],
  },
  {
    name: 'Lentilles saucisses',
    tags: ['Hiver', 'Classique'],
    minutes: 45,
    ingredients: '4 saucisses fumées\n300 g lentilles vertes\n2 carottes\n1 oignon\n1 bouquet garni',
    steps: [
      'Faire revenir l’oignon et les carottes en rondelles.',
      'Ajouter les lentilles, le bouquet garni et 3 fois leur volume d’eau, cuire 25 min.',
      'Ajouter les saucisses 15 min avant la fin.',
    ],
  },
  {
    name: 'Riz cantonais',
    tags: ['Asiatique', 'Rapide'],
    minutes: 25,
    ingredients: '300 g riz\n3 œufs\n150 g dés de jambon\n150 g petits pois\n150 g crevettes décortiquées\n2 oignons nouveaux\n2 c. à soupe sauce soja',
    steps: [
      'Cuire le riz (la veille si possible) et le laisser refroidir.',
      'Faire une omelette fine, la couper en lanières.',
      'Faire sauter au wok riz, jambon, petits pois et crevettes, ajouter l’omelette et la sauce soja.',
    ],
  },
  {
    name: 'Salade de pâtes au surimi',
    tags: ['Été', 'Rapide'],
    minutes: 20,
    ingredients: '300 g fusilli\n200 g surimi\n1 boîte maïs\n2 tomates\n½ concombre\n3 c. à soupe mayonnaise',
    steps: [
      'Cuire les pâtes, les refroidir sous l’eau froide.',
      'Couper le surimi, les tomates et le concombre en dés.',
      'Mélanger avec le maïs et la mayonnaise, servir frais.',
    ],
  },
];

export function catalogRecipes(): Omit<Recipe, 'id'>[] {
  return ENTRIES.map((e, i) => ({
    name: e.name,
    tag: e.tags[0] ?? '',
    tags: e.tags,
    frequency: e.frequency ?? 'regulier',
    minutes: e.minutes,
    servings: 4,
    color: RECIPE_COLORS[i % RECIPE_COLORS.length],
    ingredients: parseIngredients(e.ingredients),
    steps: e.steps,
    compose: e.compose ?? null,
  }));
}

/** Recettes du catalogue que la famille n'a pas encore (comparaison par nom). */
export function missingFromCatalog(existing: Array<{ name: string }>): Omit<Recipe, 'id'>[] {
  const have = new Set(existing.map((r) => normalizeName(r.name)));
  return catalogRecipes().filter((r) => !have.has(normalizeName(r.name)));
}
