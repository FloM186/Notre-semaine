// Lot 13 : écran « Aujourd'hui », « Je pars faire les courses », bilan de la semaine et de l'année.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot13.cjs [url] [dossier-captures]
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
const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const todayName = DAYS[new Date().getDay()];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctxA = await browser.newContext(phone);
  const page = async (ctx) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const tab = (p, n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const login = async (p, who) => {
    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(`lot13-${who}-${stamp}@test.fr`);
    await p.getByRole('button', { name: 'Connexion de test' }).click();
    await p.getByLabel('Votre prénom').fill(who);
  };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  // 1. Après la création : les recettes ; à chaque nouveau lancement : « Aujourd'hui »
  const papa = await page(ctxA);
  await login(papa, 'Papa');
  await papa.getByRole('button', { name: 'Créer la famille' }).click();
  await papa.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await papa.reload();
  await papa.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  const papa2 = await page(ctxA);
  await papa2.goto(URL_APP);
  await papa2.getByRole('heading', { name: 'Aujourd’hui', level: 1 }).waitFor();
  expect((await papa2.getByRole('navigation', { name: 'Choix de la semaine' }).count()) === 0, 'pas de choix de semaine sur Aujourd’hui');
  await papa2.getByText('Aucun repas placé aujourd’hui.').waitFor();
  await papa2.getByText('Rien de prévu aujourd’hui.').waitFor();
  await papa2.close();
  log('Création : on arrive sur les recettes (gardé au rechargement) ; nouveau lancement : « Aujourd’hui »');

  // 2. Repas et activité du jour, cochable depuis Aujourd'hui
  await tab(papa, 'Semaine').click();
  const cell = (slot) => papa.getByRole('button', { name: new RegExp(`^${todayName} \\d+ \\S+, ${slot}`) }).first();
  await cell('midi').click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Autre recette du catalogue…' }).click();
  await papa.getByRole('dialog').getByRole('button', { name: /^Pâtes bolognaise/ }).click();
  await cell('soir').click();
  await papa.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  // Une séance faite la semaine dernière, pour le bilan.
  await papa.getByRole('button', { name: 'Semaine précédente' }).click();
  await papa.getByRole('button', { name: /^Mardi \d+ \S+, matin/ }).click();
  await papa.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  await papa.getByRole('button', { name: /^Mardi \d+ \S+, matin : Sport/ }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'À faire' }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Fait' }).waitFor();
  await papa.getByRole('button', { name: 'Fermer' }).click();
  await tab(papa, 'Accueil').click();
  await papa.getByRole('heading', { name: 'Aujourd’hui', level: 1 }).waitFor();
  const meals = papa.locator('section[aria-labelledby="today-meals"]');
  await meals.getByText('Pâtes bolognaise').waitFor();
  expect((await meals.innerText()).includes('Midi'), 'créneau du repas');
  const act = papa.getByRole('button', { name: 'Sport · Papa : à faire' });
  await act.click();
  await papa.getByRole('button', { name: 'Sport · Papa : fait' }).waitFor();
  log('Aujourd’hui : repas du midi et séance du soir, cochée « Fait » sans changer d’onglet');

  // 3. Bilan de la semaine dernière : affiché jusqu'à « C'est noté »
  const recap = papa.locator('section.recap');
  await recap.getByText('Semaine dernière').waitFor();
  // 4 étoiles possibles avant la semaine 52 de 2026, 5 ensuite (objectif « balade »).
  expect(/Papa : 1\/[45]/.test(await recap.innerText()), `bilan : ${await recap.innerText()}`);
  if (SHOTS) await papa.screenshot({ path: `${SHOTS}/130-aujourdhui.png` });
  await recap.getByRole('button', { name: 'C’est noté' }).click();
  await recap.waitFor({ state: 'detached' });
  await papa.reload();
  await papa.getByRole('heading', { name: 'Aujourd’hui', level: 1 }).waitFor();
  await papa.waitForTimeout(800);
  expect((await recap.count()) === 0, 'bilan vu, plus affiché');
  log('Bilan « Semaine dernière » (Papa : 1 étoile), fermé une fois pour toutes');

  // 4. « Je pars faire les courses » : bandeau chez Maman, qui ajoute un oubli
  await tab(papa, 'Courses').click();
  await papa.locator('#new-item').fill('Pain');
  await papa.locator('#new-item').press('Enter');
  await papa.locator('.item-name', { hasText: /^Pain/ }).waitFor();
  await papa.getByRole('button', { name: 'Famille et réglages' }).click();
  const code = (await papa.locator('.code').innerText()).trim();
  await papa.getByRole('button', { name: 'Fermer' }).click();
  const maman = await page(await browser.newContext(phone));
  await login(maman, 'Maman');
  await maman.getByRole('button', { name: 'Rejoindre avec un code' }).click();
  await maman.getByLabel('Code reçu (6 caractères)').fill(code);
  await maman.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await maman.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await tab(papa, 'Accueil').click();
  const shop = papa.locator('section[aria-labelledby="today-shopping"]');
  await shop.getByText(/\d+ articles? à acheter/).waitFor();
  await shop.getByRole('button', { name: 'Je pars faire les courses' }).click();
  await papa.locator('.store-mode').waitFor();
  const notice = maman.locator('.shopping-notice');
  await notice.getByText(/Papa fait les courses (à l’instant|depuis \d+ min)\./).waitFor({ timeout: 10000 });
  expect((await papa.locator('.shopping-notice').count()) === 0, 'pas de bandeau chez celui qui fait les courses');
  if (SHOTS) await maman.screenshot({ path: `${SHOTS}/131-papa-fait-les-courses.png` });
  await notice.getByRole('button', { name: 'Ajouter un article' }).click();
  await maman.getByRole('heading', { name: 'Courses', level: 1 }).waitFor();
  await maman.waitForFunction(() => document.activeElement?.id === 'new-item');
  await maman.locator('#new-item').fill('Beurre');
  await maman.locator('#new-item').press('Enter');
  await papa.locator('.item-name', { hasText: /^Beurre/ }).waitFor({ timeout: 10000 });
  await papa.getByRole('button', { name: 'Mode magasin' }).click();
  await notice.waitFor({ state: 'detached', timeout: 10000 });
  log('« Je pars faire les courses » : mode magasin chez Papa, bandeau chez Maman qui ajoute « Beurre », bandeau retiré à la fin');

  // 5. Bilan de l'année (du 15 décembre au 15 janvier)
  const now = new Date();
  const inWindow = (now.getMonth() === 11 && now.getDate() >= 15) || (now.getMonth() === 0 && now.getDate() <= 15);
  await tab(papa, 'Accueil').click();
  const year = papa.getByRole('button', { name: /^Votre année \d{4} en chiffres/ });
  if (inWindow) {
    await year.click();
    const sheet = papa.getByRole('dialog', { name: /^Votre année/ });
    await sheet.getByText('étoiles en famille').waitFor();
    await sheet.getByText('Recettes préférées').waitFor();
    await sheet.getByText(/Pâtes bolognaise \(1 fois\)/).waitFor();
    if (SHOTS) await papa.screenshot({ path: `${SHOTS}/132-bilan-annee.png` });
    await sheet.getByRole('button', { name: 'Fermer' }).click();
    log('Bilan de l’année : étoiles, repas, semaines parfaites, recettes préférées');
  } else {
    expect((await year.count()) === 0, 'pas de bilan de l’année hors saison');
    log('Bilan de l’année : absent hors de la période du 15 décembre au 15 janvier');
  }

  // 6. Cinq onglets lisibles, même avec un texte agrandi à 130 %
  await papa.evaluate(() =>
    document.querySelectorAll('.tab, .tab *').forEach((el) => {
      el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * 1.3}px`;
    }),
  );
  const tabs = await papa.evaluate(() =>
    [...document.querySelectorAll('.tab')].map((t) => ({ text: t.textContent.trim(), over: t.scrollWidth > t.clientWidth + 1, left: t.getBoundingClientRect().left, right: t.getBoundingClientRect().right })),
  );
  expect(tabs.length === 5 && tabs.every((t) => !t.over && t.left >= 0 && t.right <= 360), `onglets : ${JSON.stringify(tabs)}`);
  if (SHOTS) await papa.screenshot({ path: `${SHOTS}/133-onglets-130.png` });
  log('Cinq onglets, sans débordement à 130 %');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 13 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
