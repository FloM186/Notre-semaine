/** Nouveautés montrées une fois après une mise à jour (la plus récente en premier). */
export interface ChangeEntry {
  id: string;
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangeEntry[] = [
  {
    id: '2027-01-01-b',
    date: '1er janvier 2027',
    title: 'Courses : le panier dans l’ordre des coches',
    items: ['« Dans le panier » montre en premier le dernier article coché.'],
  },
  {
    id: '2027-01-01',
    date: '1er janvier 2027',
    title: 'Courses : l’article que vous venez de cocher',
    items: [
      'Un message gris rappelle pendant 10 secondes l’article coché. « Annuler » le remet dans la liste, la croix ferme le message.',
    ],
  },
  {
    id: '2026-12-26-b',
    date: '26 décembre 2026',
    title: 'Balade, mer et vacances',
    items: [
      'Balade : nouvel objectif de la semaine, avec son étoile. Une balade tous ensemble compte pour chacun (réglable dans Famille).',
      'Sorties de l’année : « Vacances avec toute la famille » et « Voir la mer », à faire 5 fois.',
      'Le nombre de fois par an se règle pour chaque sortie, dans « Gérer les activités ».',
    ],
  },
  {
    id: '2026-12-26',
    date: '26 décembre 2026',
    title: 'Courses plus compactes, sorties de l’année',
    items: [
      'Courses : deux fois plus d’articles à l’écran, en mode normal comme en magasin.',
      'En magasin, plus de barre d’ajout posée sur la liste : le bouton « + » ouvre le champ.',
      'Courses : le décor du thème (sapins…) ne cache plus la dernière ligne.',
      'Activités : « Sorties de l’année » (ballet ou spectacle, zoo, parc d’attractions), à faire au moins une fois par an.',
      'Vous pouvez créer vos propres sorties de l’année dans « Gérer les activités ».',
      'Nouvelle activité « Soirée sans écran » : lecture, peinture, modélisme…',
    ],
  },
  {
    id: '2026-12-20',
    date: '20 décembre 2026',
    title: 'Aujourd’hui',
    items: [
      'Nouvel onglet « Accueil » à l’ouverture : repas et activités du jour (à cocher directement), courses, étoiles.',
      '« Je pars faire les courses » : l’autre téléphone affiche un bandeau pour ajouter ses oublis à temps.',
      'Le lundi, le bilan de la semaine dernière ; en fin d’année, votre année en chiffres.',
      '« Préparer la semaine » (accueil ou onglet Semaine) : menu, repas placés, séances, en trois étapes.',
      'Espace enfants (accueil) : grandes étoiles, « J’ai fini ! » et badges ; objectif de petites tâches dans Réglages.',
    ],
  },
  {
    id: '2026-12-19',
    date: '19 décembre 2026',
    title: 'Plus pratique',
    items: [
      'Courses : « Mode magasin » (écran allumé, gros caractères, panier replié, champ d’ajout en bas).',
      'Courses : glisser un article vers la droite pour le cocher, vers la gauche pour le retirer.',
      'Supprimer ne demande plus de confirmer : un bouton « Annuler » apparaît quelques secondes.',
      'Petites vibrations à la coche et à l’étoile (désactivables).',
      'Réglages rangés en rubriques : Famille, Courses, Apparence, Sauvegarde, Appli.',
      'Appui long sur l’icône de l’appli : « Ajouter aux courses » ou « Ma semaine ».',
    ],
  },
  {
    id: '2026-12-18',
    date: '18 décembre 2026',
    title: 'Plus fiable',
    items: [
      'Le graphique des étoiles s’affiche plus vite et use moins le quota gratuit.',
      'Un rappel quand la dernière sauvegarde Dropbox a plus de 7 jours.',
      'Les erreurs éventuelles sont notées : Réglages, « Journal d’erreurs ».',
      'Cette fenêtre « Quoi de neuf », après chaque mise à jour.',
    ],
  },
  {
    id: '2026-12-16',
    date: '16 décembre 2026',
    title: 'Placard, badges et restauration',
    items: [
      'Placard : sel, huile, épices… ne partent plus dans les courses (liste dans Réglages).',
      'Bouton « Quantités » dans les courses.',
      'Badges, et une fête quand les objectifs de la semaine sont atteints.',
      'Restaurer une sauvegarde, importer des recettes écrites dans Obsidian.',
      'Thème Noël : des grelots à chaque bouton.',
    ],
  },
];

export const SEEN_KEY = 'nouveautes-vues';

/** Nouveautés pas encore vues sur ce téléphone (les deux dernières si l'on ne sait pas). */
export function unseenEntries(seen: string | null): ChangeEntry[] {
  if (seen === CHANGELOG[0].id) return [];
  const i = seen ? CHANGELOG.findIndex((e) => e.id === seen) : -1;
  return i === -1 ? CHANGELOG.slice(0, 2) : CHANGELOG.slice(0, i);
}
