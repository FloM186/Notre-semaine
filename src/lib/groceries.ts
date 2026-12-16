/**
 * Produits courants d'un supermarché, par rayon, pour l'autocomplétion de la liste de courses.
 * Noms tels qu'on les écrit sur une liste (souvent au pluriel). Données seules : aucun import.
 */
export const GROCERIES: Record<string, string[]> = {
  'Fruits & légumes': [
    'Abricots', 'Ail', 'Ananas', 'Artichauts', 'Asperges', 'Aubergines', 'Avocats', 'Bananes', 'Basilic', 'Betteraves',
    'Brocolis', 'Carottes', 'Céleri', 'Cerises', 'Champignons', 'Chou', 'Chou-fleur', 'Choux de Bruxelles', 'Ciboulette',
    'Citrons', 'Citrons verts', 'Clémentines', 'Concombre', 'Coriandre', 'Courge butternut', 'Courgettes', 'Échalotes',
    'Endives', 'Épinards', 'Fenouil', 'Fraises', 'Framboises', 'Gingembre', 'Haricots verts', 'Kiwis', 'Laitue', 'Mâche',
    'Mandarines', 'Mangues', 'Melon', 'Menthe', 'Myrtilles', 'Navets', 'Nectarines', 'Oignons', 'Oignons rouges', 'Oranges',
    'Pamplemousse', 'Pastèque', 'Patates douces', 'Persil', 'Pêches', 'Poireaux', 'Poires', 'Poivrons', 'Pommes',
    'Pommes de terre', 'Potiron', 'Prunes', 'Radis', 'Raisin', 'Roquette', 'Salade', 'Thym', 'Tomates', 'Tomates cerises',
  ],
  Boulangerie: ['Baguette', 'Brioche', 'Chouquettes', 'Croissants', 'Pain', 'Pain aux céréales', 'Pain complet', 'Pain de campagne', 'Pains au chocolat'],
  'Boucherie & charcuterie': [
    'Bacon', 'Blancs de poulet', 'Bœuf haché', 'Chipolatas', 'Chorizo', 'Côtes de porc', 'Cuisses de poulet', 'Dinde',
    'Escalopes de dinde', 'Jambon', 'Jambon cru', 'Lardons', 'Merguez', 'Poulet', 'Rôti de porc', 'Saucisses',
    'Saucisses de Strasbourg', 'Saucisson', 'Steaks hachés', 'Viande hachée',
  ],
  Poissonnerie: ['Cabillaud', 'Colin', 'Crevettes', 'Filets de poisson', 'Moules', 'Pavés de saumon', 'Saumon fumé', 'Surimi', 'Truite'],
  'Crèmerie & œufs': [
    'Beurre', 'Beurre demi-sel', 'Camembert', 'Cheddar', 'Chèvre', 'Comté', 'Crème fraîche', 'Crème liquide', 'Crèmes dessert',
    'Emmental râpé', 'Feta', 'Fromage blanc', 'Fromage râpé', 'Galettes de sarrasin', 'Gruyère', 'Houmous', 'Lait',
    'Lait demi-écrémé', 'Mascarpone', 'Mozzarella', 'Œufs', 'Parmesan', 'Pâte à pizza', 'Pâte brisée', 'Pâte feuilletée',
    'Petits suisses', 'Raclette', 'Reblochon', 'Ricotta', 'Skyr', 'Yaourts', 'Yaourts aux fruits', 'Yaourts nature',
  ],
  Épicerie: [
    'Amandes', 'Biscuits', 'Bonbons', 'Bouillon cube', 'Cacahuètes', 'Cacao', 'Café', 'Café moulu', 'Capsules de café',
    'Cannelle', 'Céréales', 'Céréales au chocolat', 'Chips', 'Chocolat', 'Chocolat noir', 'Compotes', 'Concentré de tomate',
    'Confiture', 'Coquillettes', 'Cornichons', 'Coulis de tomate', 'Cumin', 'Curry', 'Farine', 'Flocons d’avoine', 'Gâteaux',
    'Granola', 'Herbes de Provence', 'Huile de tournesol', 'Huile d’olive', 'Ketchup', 'Lait de coco', 'Lasagnes', 'Lentilles',
    'Levure', 'Maïs', 'Mayonnaise', 'Miel', 'Moutarde', 'Muesli', 'Noisettes', 'Noix', 'Nouilles', 'Olives', 'Pain de mie',
    'Paprika', 'Pâte à tartiner', 'Pâtes', 'Penne', 'Pesto', 'Petits pois', 'Pois chiches', 'Poivre', 'Purée en flocons',
    'Quinoa', 'Raisins secs', 'Raviolis', 'Riz', 'Riz basmati', 'Sardines', 'Sauce soja', 'Sauce tomate', 'Sel', 'Semoule',
    'Soupe', 'Spaghetti', 'Sucre', 'Thé', 'Thon en boîte', 'Tortillas', 'Vinaigre', 'Vinaigre balsamique',
  ],
  Surgelés: [
    'Crème glacée', 'Épinards surgelés', 'Frites', 'Glaces', 'Haricots verts surgelés', 'Légumes surgelés', 'Nuggets',
    'Petits pois surgelés', 'Pizza surgelée', 'Poêlée de légumes', 'Poisson pané',
  ],
  Boissons: [
    'Bière', 'Coca', 'Eau', 'Eau gazeuse', 'Jus d’orange', 'Jus de pomme', 'Lait d’amande', 'Lait d’avoine', 'Limonade',
    'Sirop', 'Soda', 'Thé glacé', 'Vin blanc', 'Vin rouge',
  ],
  'Hygiène & maison': [
    'Adoucissant', 'Brosses à dents', 'Coton-tiges', 'Couches', 'Dentifrice', 'Déodorant', 'Éponges', 'Essuie-tout',
    'Film alimentaire', 'Gel douche', 'Javel', 'Lessive', 'Lingettes', 'Liquide vaisselle', 'Mouchoirs', 'Nettoyant multi-usage',
    'Papier aluminium', 'Papier cuisson', 'Papier toilette', 'Pastilles lave-vaisselle', 'Rasoirs', 'Sacs poubelle', 'Savon',
    'Serviettes hygiéniques', 'Shampoing',
  ],
};
