// Lot 14 : « Préparer la semaine » (menu, placement des repas, séances), depuis l'accueil et l'onglet Semaine.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot14.cjs [url] [dossier-captures]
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
  const p = await (await browser.newContext(phone)).newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  await p.goto(URL_APP);
  await p.getByLabel('Compte de test (émulateur)').fill(`lot14-papa-${stamp}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Depuis l'accueil : la semaine prochaine (vendredi à dimanche) ou celle en cours
  await tab('Accueil').click();
  const card = p.getByRole('button', { name: /^Préparer (la semaine prochaine|cette semaine)/ });
  await card.click();
  const sheet = p.getByRole('dialog', { name: 'Préparer la semaine' });
  await sheet.waitFor();
  const subtitle = (await sheet.locator('.sheet-head').innerText()).match(/Semaine (\d+)/)[1];
  await sheet.getByRole('list', { name: 'Étape 1 sur 3' }).waitFor();
  for (const r of ['Pâtes bolognaise', 'Curry de pois chiches', 'Quiche lorraine']) await sheet.getByRole('button', { name: r, exact: true }).click();
  await sheet.getByText('3 repas au menu').waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/140-menu.png` });
  await sheet.getByRole('button', { name: 'Ajouter 3 recettes' }).click();
  log(`Accueil → « Préparer la semaine » (semaine ${subtitle}) : 3 recettes choisies et mises au menu`);

  // 2. Repas : créneaux libres proposés d'office, modifiables
  await sheet.getByRole('list', { name: 'Étape 2 sur 3' }).waitFor();
  const selects = sheet.locator('.plan-list select');
  expect((await selects.count()) === 3, '3 repas à placer');
  const values = await selects.evaluateAll((els) => els.map((e) => e.value));
  expect(values.every((v) => /\|(soir|midi)$/.test(v)) && new Set(values).size === 3, `créneaux proposés distincts : ${values}`);
  await selects.nth(1).selectOption('');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/141-repas.png` });
  await sheet.getByRole('button', { name: 'Placer les repas' }).click();
  log('Repas : un créneau libre proposé pour chacun (les soirs d’abord), l’un gardé « Plus tard »');

  // 3. Séances : jours à cocher, objectif rappelé
  await sheet.getByRole('list', { name: 'Étape 3 sur 3' }).waitFor();
  await sheet.getByLabel('Créneau des séances').selectOption('matin');
  const sport = sheet.getByRole('group', { name: 'Jours : Sport · Papa' });
  const dayChips = sport.getByRole('button');
  await dayChips.nth(0).click();
  await dayChips.nth(1).click();
  await sheet.getByText(/objectif 2, prévu 2/).waitFor();
  await sheet.getByRole('group', { name: /^Jours : Date/ }).getByRole('button').first().click();
  await sheet.getByRole('group', { name: 'Jours : Balade · tout le monde' }).waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/142-seances.png` });
  await sheet.getByRole('button', { name: 'Ajouter les séances' }).click();
  log('Séances : sport deux jours (objectif 2, prévu 2) et un date, le matin');

  // 4. Récapitulatif, puis la semaine
  const done = sheet.getByRole('status');
  await done.getByText(`La semaine ${subtitle} est prête !`).waitFor();
  const recap = await done.innerText();
  expect(/3 repas au menu, dont 2 placés/.test(recap) && /3 séances ajoutées/.test(recap) && /\d+ articles? à acheter/.test(recap), `récap : ${recap}`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/143-prete.png` });
  await sheet.getByRole('button', { name: 'Voir la semaine' }).click();
  await p.getByRole('heading', { name: 'Ma semaine', level: 1 }).waitFor();
  expect((await p.locator('.week-label strong').innerText()).startsWith(`S${subtitle}`), 'la semaine préparée est affichée');
  const cells = await p.getByRole('button', { name: /, (soir|midi) : (?!vide)/ }).allInnerTexts();
  expect(cells.length === 2, `2 repas placés (${cells.length})`);
  const sportCells = p.getByRole('button', { name: /, matin : .*Sport · Papa/ });
  for (let k = 0; k < 20 && (await sportCells.count()) !== 2; k++) await p.waitForTimeout(250);
  const names = await p.getByRole('button', { name: /, matin : (?!vide)/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect((await sportCells.count()) === 2, `2 séances de sport le matin : ${names.join(' | ')}`);
  log('Récapitulatif (3 repas dont 2 placés, 3 séances, courses), puis la semaine : repas et séances à leur place');

  // 5. Depuis l'onglet Semaine : les recettes déjà au menu sont signalées
  await p.getByRole('button', { name: 'Préparer la semaine (menu, repas, séances)' }).click();
  await sheet.getByRole('button', { name: 'Quiche lorraine · déjà au menu' }).waitFor();
  expect(await sheet.getByRole('button', { name: 'Quiche lorraine · déjà au menu' }).isDisabled(), 'déjà au menu : non sélectionnable');
  await sheet.getByRole('button', { name: 'Suivant' }).click();
  await sheet.locator('.plan-list select').first().waitFor();
  expect((await sheet.locator('.plan-list select').count()) === 1, 'reste le repas gardé « Plus tard »');
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  log('Depuis la semaine : recettes déjà au menu signalées, seul le repas « Plus tard » reste à placer');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 14 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
