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

export interface ComposeGroup {
  id: string;
  label: string;
  options: string[];
}

export interface Recipe {
  id: string;
  name: string;
  /** Ancienne étiquette unique (conservée pour compatibilité) : voir tags. */
  tag: string;
  /** Étiquettes libres : Classique, Four, Hiver… */
  tags?: string[];
  /** Absent sur les anciennes recettes : « régulier » par défaut. */
  frequency?: Frequency;
  /** Position choisie à la main dans sa section (glisser-déposer). */
  order?: number;
  /** Photo compressée (data URL JPEG, ~40 Ko). */
  photo?: string | null;
  /** Recette « à composer » : on choisit dans chaque groupe au moment de l'ajouter au menu. */
  compose?: ComposeGroup[] | null;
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
  /** Absent sur les anciens profils : 1 pour un compte, 0 pour un enfant. */
  date?: number;
  /** Balades. Absent : 1 pour un compte, 0 pour un enfant. */
  walk?: number;
  /** Petites tâches (ranger, mettre la table…), surtout pour les enfants. Absent : 0. */
  tasks?: number;
}

/** Réglages d'une activité de base (« Date », « Balade »…) : nom, couleur, masquée. */
export interface ActivityOverride {
  label?: string;
  /** Index dans CUSTOM_COLORS ; absent = couleur d'origine. */
  color?: number;
  hidden?: boolean;
  /** Sortie de l'année : nombre de fois par an, si la famille l'a changé. */
  yearlyGoal?: number;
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
  activityTypes?: Record<string, ActivityType>;
  activityOverrides?: Record<string, ActivityOverride>;
  /** Ingrédients toujours à la maison (absent : liste de départ). */
  pantry?: string[];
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
  /** Heure de la coche (ms, horloge du téléphone : juste aussi hors connexion) ; range le panier. */
  checkedAt?: number | null;
  sources: string[];
  gen?: string | null;
  /** Dernière modification (Timestamp Firestore) et son auteur. */
  updatedAt?: { toDate: () => Date } | null;
  updatedBy?: string;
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
  /** Composition choisie pour une recette à composer (« Riz · Brocolis · Crevettes »). */
  detail?: string;
  servings: number;
  contrib: Contribution[];
}

export type Slot = 'matin' | 'midi' | 'aprem' | 'soir';
export type ActivityKind = 'sport' | 'stretch' | 'date' | 'walk' | 'family' | 'hobby' | 'batch' | 'task' | 'show' | 'zoo' | 'park' | 'holiday' | 'sea' | 'custom';

/** Type d'activité créé par la famille (« Piscine », « Jardinage »…). */
export interface ActivityType {
  id: string;
  label: string;
  /** Index dans la palette CUSTOM_COLORS. */
  color: number;
  /** « Sortie de l'année » : à faire au moins une fois par an. */
  yearly?: boolean;
  /** Nombre de fois par an (absent : 1). */
  yearlyGoal?: number;
}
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
  /** Activité personnalisée : son type, et son nom au moment de l'ajout (si le type est supprimé). */
  activityId?: string;
  label?: string;
  /** Petit commentaire facultatif (« ciné puis resto », « préparer 3 plats »…). */
  note?: string;
  done?: boolean;
}
