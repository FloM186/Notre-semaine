import { parseIngredients } from './ingredients';
import type { Recipe } from './types';

export const RECIPE_COLORS = ['#F3D9C6', '#DCE6D3', '#F1E2B8', '#D8E1E6', '#E9DCEB', '#E7D3CC'];
// Couleurs des membres, aussi utilisées pour leurs courbes d'étoiles (palette validée daltonisme).
export const MEMBER_COLORS = ['#3B7FC4', '#C4501A', '#16874A', '#8360C3', '#A8740B', '#C2416B'];
export const RECIPE_TAGS = ['Rapide', 'Végé', 'Classique', 'Four', 'Enfants', 'Batch cooking', 'Été', 'Hiver'];

type Seed = Omit<Recipe, 'id' | 'ingredients'> & { ingredients: string };

const SEEDS: Seed[] = [
  {
    name: 'Pâtes bolognaise',
    tag: 'Classique',
    minutes: 30,
    servings: 4,
    color: RECIPE_COLORS[0],
    ingredients: '400 g pâtes\n400 g viande hachée\n1 pot sauce tomate\n1 oignon\n50 g parmesan',
    steps: ['Faire revenir l’oignon émincé et la viande.', 'Ajouter la sauce, laisser mijoter 15 min.', 'Cuire les pâtes, servir avec le parmesan.'],
  },
  {
    name: 'Curry de pois chiches',
    tag: 'Végé',
    minutes: 25,
    servings: 4,
    color: RECIPE_COLORS[1],
    ingredients: '2 boîtes pois chiches\n40 cl lait de coco\n1 oignon\n200 g épinards\n300 g riz\n2 c. à café curry',
    steps: ['Faire dorer l’oignon avec le curry.', 'Ajouter pois chiches et lait de coco, 10 min.', 'Incorporer les épinards, servir avec le riz.'],
  },
  {
    name: 'Quiche lorraine',
    tag: 'Four',
    minutes: 45,
    servings: 4,
    color: RECIPE_COLORS[2],
    ingredients: '1 pâte brisée\n200 g lardons\n3 œufs\n20 cl crème fraîche\n100 g gruyère râpé',
    steps: ['Étaler la pâte dans le moule.', 'Battre œufs et crème, ajouter lardons et gruyère.', 'Cuire 35 min à 180 °C.'],
  },
  {
    name: 'Saumon, riz et brocoli',
    tag: 'Rapide',
    minutes: 20,
    servings: 4,
    color: RECIPE_COLORS[3],
    ingredients: '4 pavés de saumon\n300 g riz\n1 brocoli\n1 citron',
    steps: ['Cuire le riz et le brocoli à la vapeur.', 'Poêler le saumon 4 min par face.', 'Arroser de citron avant de servir.'],
  },
  {
    name: 'Salade César au poulet',
    tag: 'Rapide',
    minutes: 15,
    servings: 4,
    color: RECIPE_COLORS[5],
    ingredients: '2 blancs de poulet\n1 salade romaine\n50 g parmesan\n1 sachet croûtons',
    steps: ['Griller le poulet, le couper en lamelles.', 'Laver et couper la salade.', 'Mélanger avec sauce, croûtons et parmesan.'],
  },
  {
    name: 'Omelette aux champignons',
    tag: 'Rapide',
    minutes: 10,
    servings: 4,
    color: RECIPE_COLORS[4],
    ingredients: '6 œufs\n250 g champignons\n1 salade',
    steps: ['Faire revenir les champignons.', 'Verser les œufs battus, cuire 3 min.', 'Servir avec la salade.'],
  },
];

export function seedRecipes(): Omit<Recipe, 'id'>[] {
  return SEEDS.map((s) => ({ ...s, ingredients: parseIngredients(s.ingredients) }));
}
