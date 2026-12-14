export type Unit =
  | ''
  | 'g'
  | 'ml'
  | 'pot'
  | 'boîte'
  | 'sachet'
  | 'brique'
  | 'paquet'
  | 'tranche'
  | 'gousse'
  | 'botte'
  | 'bouteille'
  | 'barquette'
  | 'pincée'
  | 'c. à s.'
  | 'c. à c.';

export interface Ingredient {
  /** 0 = quantité non précisée (« sel », « poivre »). */
  qty: number;
  unit: Unit;
  name: string;
  aisle: string;
}

export type Frequency = 'favori' | 'regulier' | 'occasionnel';

export interface Recipe {
  id: string;
  name: string;
  /** Catégorie libre : Classique, Végé, Rapide… */
  tag: string;
  /** Absent sur les anciennes recettes : « régulier » par défaut. */
  frequency?: Frequency;
  /** Position choisie à la main dans sa section (glisser-déposer). */
  order?: number;
  /** Photo compressée (data URL JPEG, ~40 Ko). */
  photo?: string | null;
  minutes: number | null;
  servings: number;
  color: string;
  ingredients: Ingredient[];
  steps: string[];
  createdBy?: string;
}

export interface Quotas {
  sport: number;
  stretch: number;
}

export interface Member {
  id: string;
  name: string;
  color: string;
  /** Absent pour un profil sans compte (enfant). */
  uid?: string | null;
  quotas: Quotas;
}

export interface Family {
  id: string;
  name: string;
  joinCode: string;
  memberUids: string[];
  members: Record<string, Member>;
  aisleMemory?: Record<string, string>;
}

export interface ShoppingItem {
  id: string;
  key: string;
  name: string;
  unit: Unit;
  qty: number;
  /** Nombre d'ajouts (recettes ou manuels) encore actifs. L'article disparaît à 0. */
  refs: number;
  aisle: string;
  checked: boolean;
  sources: string[];
  gen?: string | null;
}

/** Contribution d'une entrée de menu à la liste de courses, pour pouvoir l'annuler exactement. */
export interface Contribution {
  itemId: string;
  qty: number;
  /** « Génération » de l'article au moment de l'ajout : évite d'annuler sur un article déjà racheté. */
  gen: string | null;
}

export interface MenuEntry {
  id: string;
  week: string;
  recipeId: string;
  recipeName: string;
  servings: number;
  contrib: Contribution[];
}

export type Slot = 'matin' | 'midi' | 'aprem' | 'soir';
export type ActivityKind = 'sport' | 'stretch' | 'date' | 'walk' | 'family' | 'batch' | 'task';
export type AgendaKind = 'meal' | ActivityKind;

export interface AgendaItem {
  id: string;
  week: string;
  date: string;
  slot: Slot;
  kind: AgendaKind;
  menuEntryId?: string;
  recipeId?: string;
  memberId?: string;
  /** Intitulé d'une tâche. */
  text?: string;
  /** Petit commentaire facultatif (« ciné puis resto », « préparer 3 plats »…). */
  note?: string;
  done?: boolean;
}
