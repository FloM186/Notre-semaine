// Lot 8 : ingrédients « placard », quantités dans les courses, retrait d'un membre.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot8.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};
const phone = { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' };
const stamp = Date.now();

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = async () => {
    const p = await (await browser.newContext(phone)).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const tab = (p, n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const login = async (p, who) => {
    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(`lot8-${who}-${stamp}@test.fr`);
    await p.getByRole('button', { name: 'Connexion de test' }).click();
    await p.getByLabel('Votre prénom').fill(who);
  };
  const openRecipe = async (p, name) => {
    await tab(p, 'Recettes').click();
    await p.locator('.tile', { hasText: name }).getByRole('button', { name: /Voir la recette/ }).click();
  };
  const shopNames = (p) => p.locator('.item-name').allInnerTexts();
  const settings = async (p) => {
    await p.getByRole('button', { name: 'Famille et réglages' }).click();
    return p.getByRole('dialog');
  };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  const papa = await page();
  await login(papa, 'Papa');
  await papa.getByRole('button', { name: 'Créer la famille' }).click();
  await papa.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Le curry est marqué « placard » dans la recette et ne part pas dans les courses
  await openRecipe(papa, 'Curry de pois chiches');
  const sheet = papa.getByRole('dialog');
  const curryRow = sheet.locator('.ing-row', { hasText: 'Curry' });
  expect((await curryRow.locator('.pantry-tag').innerText()).trim() === 'placard', 'curry marqué « placard »');
  expect((await sheet.locator('.ing-row', { hasText: 'Riz' }).locator('.pantry-tag').count()) === 0, 'riz non marqué');
  if (SHOTS) await papa.screenshot({ path: `${SHOTS}/80-recette-placard.png` });
  await sheet.getByRole('button', { name: /^Ajouter au menu/ }).click();
  await papa.getByText(/Curry de pois chiches au menu · 5 articles en courses\. Placard à vérifier : curry/).waitFor();
  if (SHOTS) await papa.screenshot({ path: `${SHOTS}/81-rappel-placard.png` });
  await tab(papa, 'Courses').click();
  await papa.locator('.item-name', { hasText: 'Riz' }).waitFor();
  let names = await shopNames(papa);
  expect(!names.some((n) => /^Curry/.test(n)), `pas de curry dans les courses : ${names}`);
  log('Curry marqué « placard » ; ajouté au menu : 5 articles en courses, rappel « Placard à vérifier : curry »');

  // 2. Une recette sans ingrédient du placard : pas de rappel ; un ajout à la main reste possible
  await openRecipe(papa, 'Saumon, riz et brocoli');
  await papa.getByRole('dialog').getByRole('button', { name: /^Ajouter au menu/ }).click();
  await papa.getByText(/^Saumon, riz et brocoli au menu · 4 articles en courses$/).waitFor();
  await tab(papa, 'Courses').click();
  await papa.locator('#new-item').fill('Huile d’olive');
  await papa.locator('#new-item').press('Enter');
  await papa.locator('.item-name', { hasText: 'Huile d’olive' }).waitFor();
  log('Saumon : 4 articles, pas de rappel ; « Huile d’olive » s’ajoute toujours à la main');

  // 3. Le placard se règle dans les réglages : retirer le curry, ajouter le riz
  let dlg = await settings(papa);
  const pantry = dlg.getByRole('list', { name: 'Ingrédients du placard' });
  await pantry.getByText('Curry', { exact: true }).waitFor();
  await dlg.getByRole('button', { name: 'Retirer Curry du placard' }).click();
  await pantry.getByText('Curry', { exact: true }).waitFor({ state: 'detached' });
  await dlg.getByLabel('Ingrédient à ajouter au placard').fill('riz, sel');
  await dlg.getByRole('button', { name: 'Ajouter', exact: true }).last().click();
  await pantry.getByText('Riz', { exact: true }).waitFor();
  expect((await pantry.getByText('Sel', { exact: true }).count()) === 1, 'pas de doublon pour « sel »');
  await dlg.getByRole('button', { name: 'Revenir à la liste de départ' }).waitFor();
  if (SHOTS) {
    await dlg.locator('.card', { hasText: 'Placard' }).scrollIntoViewIfNeeded();
    await papa.screenshot({ path: `${SHOTS}/82-reglages-placard.png` });
  }
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  // Une deuxième fois le curry : cette fois le curry part en courses, le riz non.
  await tab(papa, 'Courses').click();
  await openRecipe(papa, 'Curry de pois chiches');
  expect((await papa.getByRole('dialog').locator('.ing-row', { hasText: 'Riz' }).locator('.pantry-tag').count()) === 1, 'riz marqué « placard »');
  await papa.getByRole('dialog').getByRole('button', { name: /^Ajouter au menu/ }).click();
  await papa.getByText(/Placard à vérifier : riz/).waitFor();
  await tab(papa, 'Courses').click();
  await papa.locator('.item-name', { hasText: 'Curry' }).waitFor();
  log('Placard modifié (− curry, + riz, « sel » en double ignoré) : partagé, appliqué au prochain ajout');

  // 4. Quantités : masquées par défaut, cumulées quand on les affiche, réglage retenu sur ce téléphone
  const riz = papa.locator('.item-name', { hasText: /^Riz/ });
  expect(!(await riz.innerText()).includes('·'), 'quantités masquées par défaut');
  await papa.getByRole('button', { name: 'Quantités', pressed: false }).click();
  await papa.locator('.item-name', { hasText: /^Riz · 600 g$/ }).waitFor();
  await papa.locator('.item-name', { hasText: /^Pois chiches · 4 boîtes$/ }).waitFor();
  await papa.locator('.item-name', { hasText: /^Lait de coco · 80 cl$/ }).waitFor();
  if (SHOTS) await papa.screenshot({ path: `${SHOTS}/83-courses-quantites.png` });
  await papa.reload();
  await tab(papa, 'Courses').click();
  await papa.getByRole('button', { name: 'Quantités', pressed: true }).waitFor();
  await papa.locator('.item-name', { hasText: /^Pois chiches · 4 boîtes$/ }).waitFor();
  log('Quantités affichées sur demande et additionnées (riz 600 g, pois chiches 4 boîtes, lait de coco 80 cl) ; réglage retenu');

  // 5. Retirer un membre qui a un compte : il perd l'accès tout de suite
  dlg = await settings(papa);
  const code = (await dlg.locator('.code').innerText()).trim();
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  const maman = await page();
  await login(maman, 'Maman');
  await maman.getByRole('button', { name: 'Rejoindre avec un code' }).click();
  await maman.getByLabel('Code reçu (6 caractères)').fill(code);
  await maman.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await maman.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  dlg = await settings(papa);
  expect((await dlg.getByRole('button', { name: /^Retirer Papa de la famille/ }).count()) === 0, 'on ne peut pas se retirer soi-même');
  await dlg.getByRole('button', { name: 'Retirer Maman de la famille' }).click();
  await dlg.getByRole('button', { name: 'Confirmer : Maman n’aura plus accès' }).click();
  await papa.getByText('Maman ne fait plus partie de la famille').waitFor();
  await maman.getByText(/Vous n’avez plus accès à votre ancienne famille/).waitFor({ timeout: 10000 });
  log('Papa retire Maman : sa fiche disparaît, Maman revient à l’écran d’accueil (« plus accès »)');

  // 6. Aide sur l'écran « Accès réservé »
  const intrus = await page();
  await intrus.goto(URL_APP);
  await intrus.getByLabel('Compte de test (émulateur)').fill(`Lot8-Intrus-${stamp}@test.fr`);
  await intrus.getByRole('checkbox', { name: 'Ajouter à la liste d’accès' }).uncheck();
  await intrus.getByRole('button', { name: 'Connexion de test' }).click();
  await intrus.getByRole('heading', { name: 'Accès réservé' }).waitFor();
  await intrus.getByText('C’est vous qui avez installé l’appli ?').click();
  await intrus.locator('.access-help code', { hasText: `lot8-intrus-${stamp}@test.fr` }).waitFor();
  if (SHOTS) await intrus.screenshot({ path: `${SHOTS}/84-acces-aide.png` });
  log('« Accès réservé » : aide dépliable (config/acces, type array, adresse en minuscules)');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 8 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
