// Lot 2 : catalogue d'idées de recettes, « Miam composé », courses regroupées.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot2.cjs [url] [dossier-captures]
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
  const dialog = () => page.getByRole('dialog').last();
  const row = (name) => page.locator('.item', { has: page.locator('.item-name', { hasText: new RegExp(`^${name}$`) }) });

  await page.goto(URL_APP);
  await page.getByLabel('Compte de test (émulateur)').fill(`lot2-${Date.now()}@test.fr`);
  await page.getByRole('button', { name: 'Connexion de test' }).click();
  await page.getByLabel('Votre prénom').fill('Papa');
  await page.getByRole('button', { name: 'Créer la famille' }).click();
  await page.locator('section[aria-label="Réguliers"]').waitFor();

  // 1. Catalogue
  await page.getByText('15 idées de recettes à ajouter').waitFor();
  await shot('40-bandeau');
  await page.getByRole('button', { name: 'Voir les idées' }).click();
  await dialog().getByRole('checkbox', { name: /Raclette/ }).uncheck();
  await shot('41-catalogue');
  await dialog().getByRole('button', { name: 'Ajouter 14 recettes' }).click();
  await page.locator('.tile', { hasText: 'Phở au saté' }).waitFor();
  expect((await page.locator('.tile .tile-name').count()) === 20, '6 + 14 recettes');
  const bacon = page.locator('.tile', { hasText: 'Petits sandwichs bacon' });
  expect((await bacon.locator('.tile-tag').innerText()).trim() === 'Petit-déj', 'sandwichs : seul tag Petit-déj');
  expect((await bacon.locator('.tile-meta').innerText()).startsWith('Régulier'), 'sandwichs en régulier');
  expect((await page.getByText('idées de recettes à ajouter').count()) === 0, 'bandeau masqué');
  await page.getByRole('button', { name: 'Idées de recettes (1)' }).waitFor();
  expect((await page.locator('section[aria-label="Occasionnels"] .tile-name').allInnerTexts()).includes('Tartiflette'), 'Tartiflette en occasionnel');
  log('Catalogue : 14 recettes ajoutées (dont petits sandwichs bacon et petit-déj composé), Raclette décochée reste proposée');

  // 2. Fiche d'une nouvelle recette
  await page.locator('.tile', { hasText: 'Pâtes de Papa Lapin' }).getByRole('button', { name: /Voir la recette/ }).click();
  await dialog().getByText('Sauce de Maman Lapin', { exact: true }).waitFor();
  await dialog().getByText('Napper de sauce de Maman Lapin.').waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  log('Pâtes de Papa Lapin : pâtes, sauce de Maman Lapin, fromage râpé');

  // 3. Miam composé
  await page.getByRole('button', { name: /^Ajouter au menu : .*Miam composé/ }).click();
  for (const o of ['Riz', 'Brocolis', 'Crevettes', 'Pesto']) await dialog().getByRole('button', { name: o, exact: true }).click();
  await dialog().getByText('Votre assiette : Riz, Brocolis, Crevettes, Pesto').waitFor();
  await shot('42-miam-compose');
  await dialog().getByRole('button', { name: 'Ajouter au menu' }).click();
  await page.getByRole('button', { name: /^Ajouter au menu : .*Poulet sauce champignons/ }).click();
  await tab('Courses').click();
  for (const n of ['Brocolis', 'Crevettes', 'Pesto']) await row(n).waitFor();
  expect((await row('Riz').count()) === 1, 'une seule ligne « Riz »');
  const rizText = await row('Riz').innerText();
  expect(rizText.includes('Miam composé') && rizText.includes('Poulet sauce champignons'), `Riz pour les deux recettes (${rizText})`);
  await row('Riz').locator('.item-toggle').click();
  await page.locator('section[aria-label="Dans le panier"]', { hasText: 'Riz' }).waitFor();
  await shot('43-courses');
  log('Miam composé (riz, brocolis, crevettes, pesto) → courses ; « Riz » des deux recettes sur une seule ligne, cochée d’un geste');

  // 4. Semaine : composition affichée, et composition depuis un créneau
  await tab('Semaine').click();
  await page.locator('.menu-strip').getByRole('button', { name: /^Miam composé/ }).first().click();
  await dialog().getByText('Riz · Brocolis · Crevettes · Pesto').waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: /^Jeudi \d+ \S+, soir/ }).click();
  await dialog().getByRole('button', { name: 'Autre recette du catalogue…' }).click();
  await dialog().getByRole('button', { name: 'Miam composé à composer' }).click();
  await dialog().getByRole('button', { name: 'Pâtes', exact: true }).click();
  await dialog().getByRole('button', { name: 'Thon', exact: true }).click();
  await dialog().getByRole('button', { name: 'Ajouter au menu' }).click();
  await page.getByRole('button', { name: /^Jeudi \d+ \S+, soir : Miam composé/ }).waitFor();
  await page.getByRole('button', { name: /^Jeudi \d+ \S+, soir : Miam composé/ }).click();
  await dialog().locator('.agenda-row', { hasText: 'Pâtes · Thon' }).waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  log('Semaine : composition visible dans le menu ; Miam composé (pâtes, thon) composé et placé directement jeudi soir');

  // 5. Modifier les choix du Miam composé
  await tab('Recettes').click();
  await page.locator('.tile', { hasText: 'Miam composé' }).getByRole('button', { name: /Voir la recette/ }).click();
  await dialog().getByRole('button', { name: 'Modifier' }).click();
  const fec = dialog().getByLabel('Féculents, un choix par ligne');
  await fec.fill((await fec.inputValue()) + '\nGnocchis');
  await dialog().getByRole('button', { name: 'Enregistrer la recette' }).click();
  await dialog().getByText(/Riz, Pâtes, .*Gnocchis/).waitFor();
  await dialog().getByRole('button', { name: 'Composer et ajouter au menu' }).click();
  await dialog().getByRole('button', { name: 'Gnocchis', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  log('Choix modifiables : « Gnocchis » ajouté aux féculents');

  await browser.close();
  if (errors.length) {
    console.log('Erreurs de page :', errors);
    process.exit(1);
  }
  console.log('\nLot 2 : tous les scénarios passent.');
})().catch((e) => {
  console.error(e.stack || e.message);
  process.exit(1);
});
