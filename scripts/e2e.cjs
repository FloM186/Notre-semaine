// Test de bout en bout : deux téléphones (Papa et Maman) sur les émulateurs Firebase.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev` lancés.
// Usage : node scripts/e2e.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');

const URL = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
const phone = { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' };

const errors = [];
let step = 0;
function log(msg) {
  step += 1;
  console.log(`✔ ${step}. ${msg}`);
}
async function shot(page, name) {
  if (!SHOTS) return;
  await page.waitForTimeout(450);
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
function expect(cond, msg) {
  if (!cond) throw new Error(`ÉCHEC : ${msg}`);
}

async function login(page, email, name) {
  await page.goto(URL);
  await page.getByLabel('Compte de test (émulateur)').fill(email);
  await page.getByRole('button', { name: 'Connexion de test' }).click();
  await page.getByLabel('Votre prénom').fill(name);
}

const tab = (page, name) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${name}`) });

(async () => {
  const browser = await chromium.launch();
  const ctxA = await browser.newContext(phone);
  const ctxB = await browser.newContext(phone);
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  for (const [who, p] of [['Papa', a], ['Maman', b]]) {
    p.on('pageerror', (e) => errors.push(`${who} pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errors.push(`${who} console: ${m.text()}`));
    p.on('response', (r) => r.status() >= 400 && errors.push(`${who} HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 160)}`));
  }
  const stamp = Date.now();

  // 1. Papa crée la famille avec les recettes d'exemple
  await login(a, `papa${stamp}@test.fr`, 'Papa');
  await a.getByLabel('Nom de la famille').fill('Famille Test');
  await a.getByRole('button', { name: 'Créer la famille' }).click();
  await a.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await a.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).waitFor();
  log('Papa crée la famille, 6 recettes d’exemple visibles');
  await shot(a, '01-recettes');

  // 2. Code d'invitation
  await a.getByRole('button', { name: 'Famille et réglages' }).click();
  const code = (await a.locator('.code').innerText()).trim();
  expect(/^[A-Z0-9]{6}$/.test(code), `code d’invitation lisible (${code})`);
  await shot(a, '02-famille');
  await a.getByRole('button', { name: 'Fermer' }).click();
  log(`Code d’invitation : ${code}`);

  // 3. Maman rejoint avec un mauvais puis le bon code
  await login(b, `maman${stamp}@test.fr`, 'Maman');
  await b.getByRole('button', { name: 'Rejoindre avec un code' }).click();
  await b.getByLabel('Code reçu (6 caractères)').fill('ZZZZZZ');
  await b.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await b.getByRole('alert').filter({ hasText: 'Code inconnu' }).waitFor();
  await b.getByLabel('Code reçu (6 caractères)').fill(code);
  await b.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await b.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await b.getByRole('button', { name: /^Ajouter au menu : .*Curry de pois chiches/ }).waitFor();
  log('Maman refuse un faux code puis rejoint la famille et voit les recettes');

  // 4. Papa met deux recettes au menu
  await a.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).click();
  await a.getByRole('button', { name: /^Ajouter au menu : .*Curry de pois chiches/ }).click();
  await a.locator('.tile.in-week').nth(1).waitFor();
  log('Papa ajoute Bolognaise et Curry au menu');
  await shot(a, '03-recettes-au-menu');

  // 5. Maman voit les courses fusionnées
  await tab(b, 'Courses').click();
  const oignonB = b.getByRole('button', { name: /^Oignon/ });
  await oignonB.filter({ hasText: 'Pâtes bolognaise, Curry de pois chiches' }).waitFor({ timeout: 10000 });
  expect(!/\d+ ?(g|cl|ml|L)\b|×\d/.test(await b.locator('main').innerText()), 'aucune quantité affichée dans les courses');
  await b.getByRole('button', { name: /^Riz/ }).waitFor();
  await b.getByRole('button', { name: /^Pois chiches/ }).waitFor();
  log('Maman voit la liste sans quantités : oignon (pour les deux recettes), riz, pois chiches…');

  // 6. Maman coche, Papa le voit
  await oignonB.click();
  await tab(a, 'Courses').click();
  await a.locator('.item.checked', { hasText: 'Oignon' }).waitFor({ timeout: 10000 });
  log('Maman coche « Oignon » → coché chez Papa');

  // 7. Ajout manuel
  await b.locator('#new-item').fill('2 L lait');
  await b.locator('#new-item').press('Enter');
  const laitA = a.getByRole('button', { name: 'Lait', exact: true });
  await laitA.waitFor({ timeout: 10000 });
  expect((await a.locator('section[aria-label="Crèmerie & œufs"]').innerText()).includes('Lait'), 'lait rangé en crèmerie');
  log('Maman ajoute « 2 L lait » → Papa le voit, rangé en crèmerie');

  // 8. Hors connexion : Maman coche au magasin sans réseau
  await ctxB.setOffline(true);
  await b.getByRole('button', { name: 'Lait', exact: true }).click();
  await b.locator('.item.checked', { hasText: /^Lait(?! de)/ }).waitFor();
  await b.locator('.sync-badge', { hasText: 'Hors ligne' }).waitFor();
  await shot(b, '04-courses-hors-ligne');
  await a.waitForTimeout(1500);
  expect((await a.locator('.item.checked', { hasText: /^Lait(?! de)/ }).count()) === 0, 'pas encore reçu chez Papa');
  await ctxB.setOffline(false);
  await a.locator('.item.checked', { hasText: /^Lait(?! de)/ }).waitFor({ timeout: 30000 });
  log('Maman coche « Lait » hors connexion → envoyé à Papa au retour du réseau');
  await shot(a, '05-courses');

  // 9. Papa place la bolognaise mardi soir et une séance de sport lundi matin
  await tab(a, 'Semaine').click();
  await a.getByRole('button', { name: /^Mardi \d+ \S+, soir/ }).click();
  await a.getByRole('dialog').getByRole('button', { name: /^Pâtes bolognaise/ }).click();
  await a.getByRole('button', { name: /^Lundi \d+ \S+, matin/ }).click();
  await a.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  await a.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'À faire' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Fait' }).waitFor();
  await a.getByRole('button', { name: 'Fermer' }).click();
  log('Papa place la bolognaise mardi soir et fait sa séance de sport lundi matin');
  await shot(a, '06-semaine');

  // 10. Maman voit l'agenda et les étoiles
  await tab(b, 'Semaine').click();
  await b.getByRole('button', { name: /^Mardi \d+ \S+, soir : Pâtes bolognaise/ }).waitFor({ timeout: 10000 });
  await b.getByRole('button', { name: '1/8 étoile cette semaine' }).waitFor({ timeout: 10000 });
  log('Maman voit la bolognaise mardi soir et 1 étoile sur 8');

  // 11. Écran sport
  await tab(a, 'Activités').click();
  await a.getByRole('img', { name: '1 étoile sur 4' }).waitFor();
  await a.locator('.sync-badge', { hasText: 'À jour' }).waitFor();
  await shot(a, '07-sport');
  log('Onglet Activités : Papa 1 étoile sur 4 (sport, étirements, date) ; indicateur « À jour »');

  // 12. Papa retire le curry : ses ingrédients non achetés disparaissent
  await tab(a, 'Semaine').click();
  await a.getByRole('button', { name: /^Curry de pois chiches, / }).click();
  await a.getByRole('button', { name: 'Retirer Curry de pois chiches du menu' }).click();
  await a.getByRole('button', { name: /^Confirmer : retirer/ }).click();
  await tab(b, 'Courses').click();
  await b.getByRole('button', { name: /^Pois chiches/ }).waitFor({ state: 'detached', timeout: 10000 });
  expect((await b.getByRole('button', { name: /^Riz/ }).count()) === 0, 'riz retiré');
  expect((await b.getByRole('button', { name: /^Pâtes/ }).count()) === 1, 'pâtes toujours là');
  expect((await b.locator('.item.checked', { hasText: 'Oignon' }).count()) === 1, 'oignon déjà acheté conservé');
  log('Papa retire le curry → pois chiches et riz disparaissent chez Maman, les pâtes et l’oignon acheté restent');

  // 13. Nouvelle recette en texte libre
  await tab(a, 'Recettes').click();
  await a.getByRole('button', { name: 'Nouvelle recette' }).click();
  await a.getByLabel('Nom', { exact: true }).fill('Gratin de courgettes');
  await a.getByLabel('Ingrédients, un par ligne').fill('600 g courgettes\n20 cl crème\n100 g gruyère râpé\n1 gousse d’ail\nsel, poivre');
  await a.getByLabel('Étapes courtes, une par ligne').fill('Couper les courgettes\nGratiner 25 min à 200 °C');
  expect((await a.getByLabel('Rayon pour Courgettes').inputValue()) === 'Fruits & légumes', 'rayon deviné');
  await shot(a, '08-nouvelle-recette');
  await a.getByRole('button', { name: 'Enregistrer la recette' }).click();
  await a.getByRole('dialog', { name: 'Gratin de courgettes' }).waitFor();
  await a.getByRole('dialog').getByText('20 cl').waitFor();
  await shot(a, '09-fiche-recette');
  log('Création d’une recette en texte libre : quantités et rayons reconnus');
  await a.getByRole('button', { name: 'Fermer' }).click();
  await b.getByRole('button', { name: /^Recettes/ }).click();
  await b.getByRole('button', { name: /^Ajouter au menu : .*Gratin de courgettes/ }).waitFor({ timeout: 10000 });
  log('La nouvelle recette apparaît chez Maman');

  // 14. Annuler un ajout depuis le message
  const beforeCount = await b.locator('.tile.in-week').count();
  await b.getByRole('button', { name: /^Ajouter au menu : .*Omelette aux champignons/ }).click();
  await b.getByRole('button', { name: 'Annuler' }).click();
  await b.waitForTimeout(800);
  expect((await b.locator('.tile.in-week').count()) === beforeCount, 'ajout annulé');
  log('« Annuler » retire l’ajout par erreur');

  const relevant = errors.filter((e) => !/signInWithPassword|status of 400|favicon|Failed to load resource.*(404|net::ERR_INTERNET_DISCONNECTED)|WebChannelConnection|Could not reach Cloud Firestore|ERR_INTERNET_DISCONNECTED|offline mode/i.test(e));
  if (relevant.length) {
    console.log('\nErreurs console :');
    relevant.forEach((e) => console.log(' - ' + e));
  }
  await browser.close();
  console.log(relevant.length ? '\nTerminé avec des erreurs console.' : '\nTous les scénarios passent, sans erreur console.');
  process.exit(relevant.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e.message);
  if (errors.length) console.error(errors.slice(0, 10).join('\n'));
  process.exit(1);
});
