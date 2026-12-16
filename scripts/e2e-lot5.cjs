// Lot 5 : autocomplétion des courses (produits courants, historique familial partagé, « souvent achetés »).
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot5.cjs [url] [dossier-captures]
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

(async () => {
  const browser = await chromium.launch();
  const a = await (await browser.newContext(phone)).newPage();
  const b = await (await browser.newContext(phone)).newPage();
  const errors = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));
  const tab = (p, n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const chips = (p) => p.getByRole('group', { name: /Suggestions|Souvent achetés/ }).getByRole('button').allInnerTexts();
  const login = async (p, who) => {
    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(`lot5-${who}-${Date.now()}@test.fr`);
    await p.getByRole('button', { name: 'Connexion de test' }).click();
    await p.getByLabel('Votre prénom').fill(who);
  };

  await login(a, 'Papa');
  await a.getByRole('button', { name: 'Créer la famille' }).click();
  await a.getByRole('button', { name: 'Famille et réglages' }).click();
  const code = (await a.locator('.code').innerText()).trim();
  await a.getByRole('button', { name: 'Fermer' }).click();
  await login(b, 'Maman');
  await b.getByRole('button', { name: 'Rejoindre avec un code' }).click();
  await b.getByLabel('Code reçu (6 caractères)').fill(code);
  await b.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await b.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Suggestions dès les premières lettres
  await tab(a, 'Courses').click();
  const input = a.locator('#new-item');
  await input.click();
  await input.fill('la');
  await a.getByRole('group', { name: 'Suggestions' }).waitFor();
  let list = await chips(a);
  expect(['Lait', 'Laitue', 'Lardons', 'Lasagnes'].every((n) => list.includes(n)), `« la » → ${list}`);
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await a.screenshot({ path: `${SHOTS}/50-suggestions.png` });
  }
  log(`« la » propose : ${list.join(', ')}`);

  // 2. Un appui ajoute, le champ se vide et garde le clavier
  await a.getByRole('group', { name: 'Suggestions' }).getByRole('button', { name: 'Lardons' }).click();
  await a.locator('section[aria-label="Boucherie & charcuterie"]', { hasText: 'Lardons' }).waitFor();
  expect((await input.inputValue()) === '', 'champ vidé');
  expect((await a.evaluate(() => document.activeElement?.id)) === 'new-item', 'le champ garde la main (clavier ouvert)');
  await input.fill('la');
  list = await chips(a);
  expect(!list.includes('Lardons'), 'Lardons, déjà sur la liste, n’est plus proposé');
  log('Un appui sur « Lardons » l’ajoute en boucherie ; le champ reste actif et ne le repropose plus');

  // 3. Quantité ignorée, recettes de la famille proposées en premier
  await input.fill('2 L lai');
  expect((await chips(a)).includes('Lait'), '« 2 L lai » propose Lait');
  await input.fill('sauce t');
  expect((await chips(a))[0] === 'Sauce tomate', 'ingrédient d’une recette en premier');
  log('« 2 L lai » → Lait ; « sauce t » → Sauce tomate (ingrédient de la bolognaise) en premier');

  // 4. Ajout tapé, coché, puis proposé dans « Souvent achetés »
  await input.fill('Pain');
  await input.press('Enter');
  await a.getByRole('button', { name: /^Pain/ }).first().waitFor();
  await a.locator('.item', { has: a.locator('.item-name', { hasText: /^Pain$/ }) }).locator('.item-toggle').click();
  await a.locator('section[aria-label="Dans le panier"]', { hasText: 'Pain' }).waitFor();
  await input.fill('');
  await input.blur();
  await input.click();
  await a.getByRole('group', { name: 'Souvent achetés' }).waitFor();
  list = await chips(a);
  expect(list.includes('Pain') && !list.includes('Lardons'), `souvent achetés : ${list}`);
  log(`Champ vide → « Souvent achetés » : ${list.join(', ')} (Lardons, encore à acheter, n’y est pas)`);

  // 5. L'historique est partagé avec l'autre téléphone
  await tab(b, 'Courses').click();
  await b.locator('#new-item').click();
  await b.getByRole('group', { name: 'Souvent achetés' }).waitFor({ timeout: 10000 });
  const listB = await chips(b);
  expect(listB.includes('Pain'), `historique partagé (${listB})`);
  await b.getByRole('group', { name: 'Souvent achetés' }).getByRole('button', { name: 'Pain' }).click();
  await a.locator('section[aria-label="Boulangerie"]', { hasText: 'Pain' }).waitFor({ timeout: 10000 });
  log('Sur le téléphone de Maman, « Pain » est proposé ; un appui le remet sur la liste de Papa');

  await browser.close();
  if (errors.length) {
    console.log('Erreurs de page :', errors);
    process.exit(1);
  }
  console.log('\nLot 5 : tous les scénarios passent.');
})().catch((e) => {
  console.error(e.stack || e.message);
  process.exit(1);
});
