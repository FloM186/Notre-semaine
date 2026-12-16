// Lot 1 : courses sans quantités, filtres fréquence + étiquettes, activités personnalisées, graphique des étoiles.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot1.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  const tab = (name) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${name}`) });
  const dialog = () => page.getByRole('dialog');
  const visibleTiles = () => page.locator('.tile .tile-name').allInnerTexts();

  await page.goto(URL_APP);
  await page.getByLabel('Compte de test (émulateur)').fill(`lot1-${Date.now()}@test.fr`);
  await page.getByRole('button', { name: 'Connexion de test' }).click();
  await page.getByLabel('Votre prénom').fill('Papa');
  await page.getByRole('button', { name: 'Créer la famille' }).click();
  await page.locator('section[aria-label="Réguliers"]').waitFor();

  // 1. Courses sans quantités
  await page.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).click();
  await tab('Courses').click();
  await page.getByRole('button', { name: /^Viande hachée/ }).waitFor();
  const shopText = await page.locator('main').innerText();
  expect(!/\b\d+ ?(g|kg|cl|ml|L)\b|×\d/.test(shopText), 'aucune quantité dans la liste');
  expect(shopText.includes('Pour : Pâtes bolognaise'), 'la recette d’origine reste indiquée');
  await page.locator('#new-item').fill('2 L lait');
  await page.locator('#new-item').press('Enter');
  await page.getByRole('button', { name: 'Lait', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Modifier Lait' }).click();
  expect((await dialog().getByLabel('Quantité').count()) === 0, 'plus de champ quantité dans la fiche article');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await shot('30-courses');
  log('Courses : plus aucune quantité, juste l’article et la recette ; « 2 L lait » devient « Lait »');

  // 2. Étiquettes multiples et fréquence
  await tab('Recettes').click();
  await page.locator('.tile', { hasText: 'Quiche lorraine' }).getByRole('button', { name: /Voir la recette/ }).click();
  await dialog().getByRole('button', { name: 'Modifier' }).click();
  await dialog().getByRole('textbox', { name: 'Étiquettes' }).fill('Hiver');
  await dialog().getByRole('textbox', { name: 'Étiquettes' }).press('Enter');
  await dialog().getByRole('textbox', { name: 'Étiquettes' }).fill('enfants,');
  await dialog().getByRole('button', { name: 'Retirer l’étiquette Enfants' }).waitFor();
  await shot('31-etiquettes');
  await dialog().getByRole('button', { name: 'Enregistrer la recette' }).click();
  await dialog().getByText('Four, Hiver, Enfants').waitFor();
  await dialog().getByRole('radio', { name: 'Favori' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  const quiche = page.locator('.tile', { hasText: 'Quiche lorraine' });
  expect((await quiche.locator('.tile-tag').innerText()).trim() === 'Four +2', 'pastille « Four +2 » sur la tuile');
  expect((await quiche.locator('.tile-meta').innerText()).startsWith('Favori'), 'fréquence affichée sur la tuile');
  log('Quiche : 3 étiquettes (Four, Hiver, Enfants) et « Favori », visibles sur la tuile');

  const tagFilters = page.getByRole('group', { name: 'Filtrer par étiquette' });
  await tagFilters.getByRole('button', { name: 'Hiver' }).click();
  expect(JSON.stringify(await visibleTiles()) === JSON.stringify(['Quiche lorraine']), 'filtre étiquette Hiver');
  await tagFilters.getByRole('button', { name: 'Toutes' }).click();
  const freqFilters = page.getByRole('group', { name: 'Filtrer par fréquence' });
  await freqFilters.getByRole('button', { name: 'Réguliers' }).click();
  let names = await visibleTiles();
  expect(names.length === 5 && !names.includes('Quiche lorraine'), `filtre Réguliers (${names})`);
  await tagFilters.getByRole('button', { name: 'Rapide' }).click();
  names = await visibleTiles();
  expect(names.length === 3 && names.every((n) => ['Omelette aux champignons', 'Salade César au poulet', 'Saumon, riz et brocoli'].includes(n)), `Réguliers + Rapide (${names})`);
  await shot('32-filtres');
  await page.getByRole('button', { name: 'Effacer les filtres' }).click();
  expect((await visibleTiles()).length === 6, 'filtres effacés');
  log('Deux filtres combinables : fréquence (Réguliers) et étiquette (Rapide) → 3 recettes ; « Effacer les filtres »');

  // 3. Activités personnalisées
  await tab('Activités').click();
  const manager = page.locator('.card', { has: page.getByLabel('Activité', { exact: true }) });
  const pick = (label) => manager.getByLabel('Activité', { exact: true }).selectOption({ label });
  await manager.getByLabel('Nom de l’activité').fill('Piscine');
  await manager.getByRole('radio', { name: 'Couleur 1' }).click();
  await manager.getByRole('button', { name: 'Créer l’activité' }).click();
  await manager.getByRole('button', { name: 'Supprimer cette activité' }).waitFor();
  expect((await manager.getByLabel('Nom de l’activité').inputValue()) === 'Piscine', 'Piscine sélectionnée après création');
  log('Gérer les activités : « Piscine » créée, puis sélectionnée dans la liste déroulante');

  await tab('Semaine').click();
  await page.getByRole('button', { name: /^Mercredi \d+ \S+, après-midi/ }).click();
  await dialog().getByRole('radio', { name: 'Piscine' }).click();
  await dialog().getByRole('radio', { name: 'Papa' }).click();
  await dialog().getByLabel('Commentaire (facultatif)').fill('Bassin olympique');
  await dialog().getByRole('button', { name: 'Ajouter « Piscine »' }).click();
  await page.getByRole('button', { name: /^Mercredi \d+ \S+, après-midi : Piscine · Papa/ }).waitFor();
  await page.getByRole('button', { name: /^Samedi \d+ \S+, matin/ }).click();
  await dialog().getByRole('button', { name: '+ Nouvelle' }).click();
  await dialog().getByLabel('Nom de l’activité').fill('Jardinage');
  await dialog().getByRole('button', { name: 'Créer et choisir' }).click();
  expect((await dialog().getByRole('radio', { name: 'Jardinage' }).getAttribute('aria-checked')) === 'true', 'nouvelle activité déjà choisie');
  await dialog().getByRole('button', { name: 'Ajouter « Jardinage »' }).click();
  await page.getByRole('button', { name: /^Samedi \d+ \S+, matin : Jardinage/ }).waitFor();
  log('Semaine : Piscine pour Papa (avec commentaire), et « Jardinage » créée directement depuis un créneau');

  await tab('Activités').click();
  await pick('Piscine');
  await manager.getByLabel('Nom de l’activité').fill('Piscine municipale');
  await manager.getByRole('button', { name: 'Enregistrer' }).click();
  await pick('Jardinage');
  await manager.getByRole('button', { name: 'Supprimer cette activité' }).click();
  await manager.getByRole('button', { name: 'Confirmer la suppression' }).click();
  await manager.locator('option', { hasText: 'Jardinage' }).waitFor({ state: 'detached' });
  await pick('Balade');
  await manager.getByRole('button', { name: 'Supprimer cette activité' }).click();
  await manager.getByRole('button', { name: 'Confirmer la suppression' }).click();
  await manager.locator('option', { hasText: 'Balade (supprimée)' }).waitFor({ state: 'attached' });
  await pick('Date ❤️');
  await manager.getByLabel('Nom de l’activité').fill('Soirée à deux');
  await manager.getByRole('button', { name: 'Enregistrer' }).click();
  await tab('Semaine').click();
  await page.getByRole('button', { name: /^Mercredi \d+ \S+, après-midi : Piscine municipale · Papa/ }).waitFor();
  await page.getByRole('button', { name: /^Samedi \d+ \S+, matin : Jardinage/ }).waitFor();
  await page.getByRole('button', { name: /^Vendredi \d+ \S+, soir/ }).click();
  const radios = await dialog().getByRole('radio').allInnerTexts();
  expect(!radios.includes('Balade'), `Balade supprimée des choix (${radios})`);
  await dialog().getByRole('radio', { name: 'Soirée à deux' }).waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await tab('Activités').click();
  await pick('Balade (supprimée)');
  await manager.getByRole('button', { name: 'Rétablir cette activité' }).click();
  await manager.locator('option', { hasText: 'Balade (supprimée)' }).waitFor({ state: 'detached' });
  log('Liste déroulante : renommer (Piscine municipale, Date → Soirée à deux), supprimer Jardinage et Balade, rétablir Balade ; les activités déjà prévues restent');

  // 4. Graphique des étoiles : séances faites sur plusieurs semaines
  const addSport = async (cellRe, done) => {
    await page.getByRole('button', { name: cellRe }).first().click();
    await dialog().getByRole('radio', { name: 'Sport' }).click();
    await dialog().getByRole('button', { name: 'Ajouter « Sport »' }).click();
    if (done) {
      await page.getByRole('button', { name: new RegExp(cellRe.source + '.*Sport') }).first().click();
      await dialog().getByRole('button', { name: 'À faire' }).first().click();
      await dialog().getByRole('button', { name: 'Fait' }).first().waitFor();
      await page.getByRole('button', { name: 'Fermer' }).click();
    }
  };
  await tab('Semaine').click();
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await addSport(/^Mardi \d+ \S+, matin/, true);
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await addSport(/^Mardi \d+ \S+, matin/, true);
  await addSport(/^Jeudi \d+ \S+, matin/, true);
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await addSport(/^Lundi \d+ \S+, matin/, true);
  await tab('Activités').click();
  const chart = page.locator('.chart-card');
  await chart.waitFor();
  await chart.scrollIntoViewIfNeeded();
  const labels = await chart.locator('.chart-label').allTextContents();
  expect(labels.some((l) => /^Papa\s+1$/.test(l.trim())), `étiquette de fin « Papa 1 » (${labels})`);
  await chart.locator('summary').click();
  const rows = await chart.locator('tbody tr').allInnerTexts();
  const vals = rows.slice(0, 3).map((r) => r.trim().split(/\s+/).at(-1));
  expect(JSON.stringify(vals) === JSON.stringify(['1', '2', '1']), `valeurs des 3 dernières semaines (${vals})`);
  const box = await chart.locator('svg').boundingBox();
  await page.mouse.click(box.x + box.width - 90, box.y + 80);
  await chart.locator('.chart-tooltip').waitFor();
  await chart.getByRole('radio', { name: '6 mois' }).click();
  expect((await chart.locator('tbody tr').count()) === 26, '6 mois = 26 semaines');
  await chart.getByRole('radio', { name: '3 mois' }).click();
  expect((await chart.locator('tbody tr').count()) === 13, '3 mois = 13 semaines');
  await chart.locator('summary').click();
  await page.mouse.click(box.x + box.width - 74, box.y + 60);
  await shot('33-graphique');
  log('Graphique : 1, 2 puis 1 étoile sur les 3 dernières semaines, détail au toucher, bascule 3 / 6 mois, tableau des valeurs');

  await browser.close();
  if (errors.length) {
    console.log('Erreurs de page :', errors);
    process.exit(1);
  }
  console.log('\nLot 1 : tous les scénarios passent.');
})().catch((e) => {
  console.error(e.stack || e.message);
  process.exit(1);
});
