// Nouveautés V1.2 : fréquence, réorganisation à l'appui long, photo, activités avec commentaire, semaine compacte.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-v12.cjs [url] [dossier-captures]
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
  // 360 × 720 : écran d'un S21 dans Chrome, barre d'adresse comprise.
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
  const sectionNames = async (label) =>
    page.locator(`section[aria-label="${label}"] .tile-name`).allInnerTexts();

  await page.goto(URL_APP);
  await page.getByLabel('Compte de test (émulateur)').fill(`v12-${Date.now()}@test.fr`);
  await page.getByRole('button', { name: 'Connexion de test' }).click();
  await page.getByLabel('Votre prénom').fill('Papa');
  await page.getByRole('button', { name: 'Créer la famille' }).click();
  await page.locator('section[aria-label="Réguliers"]').waitFor();
  expect((await sectionNames('Réguliers')).length === 6, 'les 6 recettes d’exemple sont « régulières »');
  log('Recettes rangées par fréquence (anciennes recettes : « Réguliers »)');

  // 1. Fréquence depuis la fiche
  await page.locator('.tile', { hasText: 'Quiche lorraine' }).getByRole('button', { name: /Voir la recette/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Favori' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('section[aria-label="Favoris"]', { hasText: 'Quiche lorraine' }).waitFor();
  await page.locator('.tile', { hasText: 'Omelette aux champignons' }).getByRole('button', { name: /Voir la recette/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Occasionnel' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('section[aria-label="Occasionnels"]', { hasText: 'Omelette' }).waitFor();
  log('Quiche → Favoris, Omelette → Occasionnels');

  // 2. Appui long puis glisser, au doigt
  let names = await sectionNames('Réguliers');
  expect(names[0] === 'Curry de pois chiches' && names.at(-1) === 'Saumon, riz et brocoli', `ordre initial ${names}`);
  const saumon = page.locator('.tile', { hasText: 'Saumon, riz et brocoli' });
  const curry = page.locator('.tile', { hasText: 'Curry de pois chiches' });
  await page.evaluate(() => {
    const main = document.querySelector('.main');
    const sec = document.querySelector('section[aria-label="Réguliers"]');
    main.scrollBy(0, sec.getBoundingClientRect().top - main.getBoundingClientRect().top - 8);
  });
  await page.waitForTimeout(200);
  const from = await saumon.boundingBox();
  const to = await curry.boundingBox();
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const fx = from.x + from.width / 2;
  const fy = from.y + 40;
  await touch('touchStart', fx, fy);
  await page.waitForTimeout(500);
  const tx = to.x + to.width / 2 - 10;
  const ty = to.y + 70;
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', fx + ((tx - fx) * i) / 12, fy + ((ty - fy) * i) / 12);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(250);
  await touch('touchEnd');
  await page.waitForTimeout(800);
  names = await sectionNames('Réguliers');
  expect(names[0] === 'Saumon, riz et brocoli', `Saumon en tête après glisser-déposer (${names})`);
  expect((await page.locator('.tile.in-week').count()) === 0, 'l’appui long n’a pas ajouté la recette au menu');
  await page.reload();
  await page.locator('section[aria-label="Réguliers"]').waitFor();
  names = await sectionNames('Réguliers');
  expect(names[0] === 'Saumon, riz et brocoli', `ordre conservé après rechargement (${names})`);
  log(`Appui long + glisser au doigt : Saumon passe en tête des réguliers, ordre conservé (${names.join(' › ')})`);

  // 3. Boutons Avant / Après (accessibles au clavier)
  await page.locator('.tile', { hasText: 'Curry de pois chiches' }).getByRole('button', { name: /Voir la recette/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Après' }).click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.waitForTimeout(400);
  names = await sectionNames('Réguliers');
  expect(names.indexOf('Curry de pois chiches') === 2, `Curry descend d’un cran (${names})`);
  log('Bouton « Après » dans la fiche : la recette descend d’un cran');

  // 4. Photo
  const photoPage = await ctx.newPage();
  await photoPage.setViewportSize({ width: 800, height: 600 });
  await photoPage.setContent(
    '<div style="width:800px;height:600px;background:radial-gradient(circle at 40% 45%,#f4d03f 0 18%,#c0392b 19% 34%,#7b241c 35% 48%,#f5f0e1 49%)"></div>',
  );
  const jpeg = await photoPage.screenshot({ type: 'jpeg', quality: 90 });
  await photoPage.close();
  await page.locator('.tile', { hasText: 'Pâtes bolognaise' }).getByRole('button', { name: /Voir la recette/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Modifier' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'bolo.jpg', mimeType: 'image/jpeg', buffer: jpeg });
  await page.getByRole('img', { name: 'Aperçu de la photo' }).waitFor();
  await page.getByRole('button', { name: 'Enregistrer la recette' }).click();
  await page.getByRole('img', { name: 'Photo : Pâtes bolognaise' }).waitFor();
  const size = await page.getByRole('img', { name: 'Photo : Pâtes bolognaise' }).evaluate((img) => [img.src.length, img.naturalWidth, img.naturalHeight]);
  expect(size[0] < 100_000 && size[1] === 480 && size[2] === 360, `photo compressée 480×360 (${size})`);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.locator('.tile.has-photo', { hasText: 'Pâtes bolognaise' }).locator('img.tile-photo').waitFor();
  log(`Photo ajoutée depuis la galerie : réduite à 480×360, ${Math.round((size[0] * 3) / 4 / 1024)} Ko, affichée sur la tuile`);
  await page.evaluate(() => document.querySelector('.main').scrollTo(0, 0));
  await shot('20-recettes');

  // 5. Menu en bandeau et semaine compacte
  await page.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).click();
  await tab('Semaine').click();
  await page.locator('.menu-strip').getByRole('button', { name: 'Pâtes bolognaise, à placer' }).waitFor();
  const fits = await page.evaluate(() => {
    const main = document.querySelector('.main').getBoundingClientRect();
    const rows = document.querySelectorAll('.day-row');
    return { mainBottom: Math.round(main.bottom), sundayBottom: Math.round(rows[6].getBoundingClientRect().bottom) };
  });
  expect(fits.sundayBottom <= fits.mainBottom, `dimanche visible sans défiler (${JSON.stringify(fits)})`);
  log(`Semaine entière visible sur un écran de 360 × 720 (dimanche à ${fits.sundayBottom} px, zone visible jusqu’à ${fits.mainBottom} px)`);

  // 6. Nouvelles activités avec commentaire
  await page.getByRole('button', { name: /^Samedi \d+ \S+, soir/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Date' }).click();
  expect((await page.getByRole('dialog').getByRole('radio', { name: 'Tout le monde' }).getAttribute('aria-checked')) === 'true', 'date pour tout le monde par défaut');
  await page.getByRole('dialog').getByLabel('Commentaire (facultatif)').fill('Ciné puis resto');
  await shot('21-activite');
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter « Date ❤️ »' }).click();
  await page.getByRole('button', { name: /^Samedi \d+ \S+, soir : Date/ }).waitFor();
  await page.getByRole('button', { name: /^Dimanche \d+ \S+, matin/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Batch cooking' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Papa' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter « Batch cooking »' }).click();
  await page.getByRole('button', { name: /^Dimanche \d+ \S+, matin : Batch cooking · Papa/ }).waitFor();
  await page.getByRole('button', { name: /^Mercredi \d+ \S+, après-midi/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Balade' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter « Balade »' }).click();
  await page.getByRole('button', { name: /^Mercredi \d+ \S+, après-midi : Balade/ }).waitFor();
  log('Date (avec commentaire), Batch cooking pour Papa et Balade placés dans l’agenda');

  // 7. Modifier un commentaire
  await page.getByRole('button', { name: /^Samedi \d+ \S+, soir : Date/ }).click();
  await page.getByRole('dialog').getByText('Ciné puis resto').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Commentaire de Date ❤️' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'À faire' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fait' }).waitFor();
  await page.getByRole('dialog').getByLabel('Commentaire', { exact: true }).fill('Resto italien');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await page.getByRole('dialog').getByText('Resto italien').waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  log('Commentaire modifié : « Ciné puis resto » → « Resto italien »');

  // 8. En-tête figé
  await page.evaluate(() => document.querySelector('.main').scrollTo(0, 0));
  await shot('22-semaine');
  // Sur un écran plus petit, la semaine dépasse : l'en-tête doit rester visible.
  await page.setViewportSize({ width: 360, height: 560 });
  await page.waitForTimeout(200);
  const sticky = await page.evaluate(() => {
    const main = document.querySelector('.main');
    main.scrollTo(0, 260);
    return new Promise((r) =>
      requestAnimationFrame(() =>
        r({ head: Math.round(document.querySelector('.week-head').getBoundingClientRect().top), main: Math.round(main.getBoundingClientRect().top), scrolled: main.scrollTop }),
      ),
    );
  });
  expect(sticky.scrolled > 100 && Math.abs(sticky.head - sticky.main) <= 4, `en-tête collé en haut (${JSON.stringify(sticky)})`);
  await shot('24-semaine-defilee');
  await page.setViewportSize({ width: 360, height: 720 });
  log('En-tête Matin / Midi / Aprèm / Soir figé en haut pendant le défilement');

  // 9. Onglet Activités
  await tab('Activités').click();
  await page.getByRole('heading', { name: 'Activités', level: 1 }).waitFor();
  const papa = page.locator('.card', { hasText: 'Papa' }).first();
  await papa.getByText('Date ❤️').waitFor();
  expect((await papa.locator('.progress-head', { hasText: 'Date' }).innerText()).includes('1 / 1'), 'date fait compté pour Papa');
  await papa.getByRole('img', { name: '1 étoile sur 4' }).waitFor();
  expect((await page.getByText('Au programme').count()) === 0, 'plus de liste « Au programme »');
  await shot('23-activites');
  log('Onglet Activités épuré : le date « fait » pour tout le monde rapporte une étoile à Papa (1 / 4)');

  // 10. Retirer du menu depuis le bandeau
  await tab('Semaine').click();
  await page.locator('.menu-strip').getByRole('button', { name: /^Pâtes bolognaise, / }).click();
  await page.getByRole('button', { name: 'Retirer Pâtes bolognaise du menu' }).click();
  await page.getByRole('button', { name: /^Confirmer : retirer/ }).click();
  await page.locator('.menu-strip').getByRole('button', { name: 'Choisir des recettes' }).waitFor();
  log('Retrait du menu depuis le bandeau « Au menu »');

  await browser.close();
  if (errors.length) {
    console.log('Erreurs de page :', errors);
    process.exit(1);
  }
  console.log('\nV1.2 : tous les scénarios passent.');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
