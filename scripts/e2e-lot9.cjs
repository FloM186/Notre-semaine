// Lot 9 : fêtes et badges, restauration d'une sauvegarde (fichier ou Dropbox), import de notes Obsidian.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot9.cjs [url] [dossier-captures]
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
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = async () => {
    const ctx = await browser.newContext({ ...phone, acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const tab = (p, n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const login = async (p, who) => {
    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(`lot9-${who}-${stamp}@test.fr`);
    await p.getByRole('button', { name: 'Connexion de test' }).click();
    await p.getByLabel('Votre prénom').fill(who);
  };
  const settings = async (p) => {
    await p.getByRole('button', { name: 'Famille et réglages' }).click();
    return p.getByRole('dialog', { name: 'Famille et réglages' });
  };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  const papa = await page();
  await login(papa, 'Papa');
  await papa.getByRole('button', { name: 'Créer la famille' }).click();
  await papa.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // Objectif simple pour Papa : 1 séance de sport, rien d'autre.
  let dlg = await settings(papa);
  const code = (await dlg.locator('.code').innerText()).trim();
  await dlg.getByRole('button', { name: 'Moins : Séances de sport de Papa' }).click();
  await dlg.getByRole('button', { name: 'Moins : Séances d’étirements de Papa' }).click();
  await dlg.getByRole('button', { name: 'Moins : Dates de Papa' }).click();
  await dlg.getByRole('button', { name: 'Fermer' }).click();

  const maman = await page();
  await login(maman, 'Maman');
  await maman.getByRole('button', { name: 'Rejoindre avec un code' }).click();
  await maman.getByLabel('Code reçu (6 caractères)').fill(code);
  await maman.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await maman.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Badges visibles dans Activités, rien encore de gagné
  await tab(papa, 'Activités').click();
  const papaBadges = papa.getByRole('list', { name: 'Badges de Papa' });
  await papaBadges.waitFor();
  const first = papaBadges.getByRole('listitem').filter({ hasText: 'Première étoile' });
  expect((await first.innerText()).includes('0 / 1'), 'première étoile à 0 / 1');
  expect((await papaBadges.getByRole('listitem').filter({ hasText: 'étirements' }).count()) === 0, 'pas de badge d’étirements sans objectif');
  log('Activités : section « Badges », les prochains à décrocher (0 / 1), seulement ceux qui concernent Papa');

  // 2. Séance faite → objectifs atteints : fête sur les deux téléphones, badges gagnés
  await tab(maman, 'Activités').click();
  await tab(papa, 'Semaine').click();
  await papa.getByRole('button', { name: /^Lundi \d+ \S+, matin/ }).click();
  await papa.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  await papa.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'À faire' }).click();
  await papa.getByText(/Bravo Papa : objectifs de la semaine atteints ! · Nouveau badge pour Papa : Première étoile, Semaine parfaite/).waitFor();
  await papa.locator('canvas.confetti').waitFor();
  if (SHOTS) {
    await papa.waitForTimeout(500);
    await papa.screenshot({ path: `${SHOTS}/90-fete.png` });
  }
  await maman.getByText(/Bravo Papa : objectifs de la semaine atteints/).waitFor({ timeout: 10000 });
  await papa.locator('canvas.confetti').waitFor({ state: 'detached', timeout: 5000 });
  log('Séance faite : « Bravo Papa… nouveau badge : Première étoile, Semaine parfaite », confettis, aussi chez Maman');

  // 3. Les badges gagnés s'affichent, et ne sont pas refêtés au rechargement
  await papa.getByRole('button', { name: 'Fermer' }).click();
  await papa.reload();
  await tab(papa, 'Activités').click();
  await papaBadges.getByRole('listitem').filter({ hasText: 'Semaine parfaite' }).and(papa.locator('.earned')).waitFor();
  expect((await papaBadges.locator('.badge.earned').count()) === 2, '2 badges gagnés');
  await papa.waitForTimeout(1200);
  expect((await papa.locator('canvas.confetti').count()) === 0, 'pas de nouvelle fête au rechargement');
  if (SHOTS) {
    await papaBadges.scrollIntoViewIfNeeded();
    await papa.screenshot({ path: `${SHOTS}/91-badges.png` });
  }
  log('Badges gagnés affichés (2) ; pas de nouvelle fête au rechargement');

  // 4. Restaurer depuis un fichier : une recette supprimée revient, sans doublon
  dlg = await settings(papa);
  const [download] = await Promise.all([papa.waitForEvent('download'), dlg.getByRole('button', { name: 'Télécharger une copie (.zip)' }).click()]);
  const zipPath = `${SHOTS || '/tmp'}/sauvegarde-lot9-${stamp}.zip`;
  await download.saveAs(zipPath);
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  await tab(papa, 'Recettes').click();
  await papa.locator('.tile', { hasText: 'Quiche lorraine' }).getByRole('button', { name: /Voir la recette/ }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await papa.getByRole('dialog').getByRole('button', { name: 'Vraiment supprimer ?' }).click();
  await papa.locator('.tile', { hasText: 'Quiche lorraine' }).waitFor({ state: 'detached' });
  dlg = await settings(papa);
  await dlg.getByLabel('Restaurer depuis un fichier (.zip, .json)').setInputFiles(zipPath);
  const sheet = papa.getByRole('dialog', { name: 'Restaurer la sauvegarde' });
  await sheet.getByText(/dont 1 absente de l’appli/).waitFor();
  await sheet.getByText('Absente : Quiche lorraine').waitFor();
  expect(/Sauvegarde du \d+ décembre 2026 à \d\d:\d\d par Papa/.test(await sheet.innerText()), 'date et auteur de la sauvegarde');
  if (SHOTS) {
    await papa.waitForTimeout(500);
    await papa.screenshot({ path: `${SHOTS}/92-restaurer.png` });
  }
  await sheet.getByRole('button', { name: 'Ajouter la recette manquante' }).click();
  await papa.getByText('1 recette restaurée').waitFor();
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  await papa.locator('.tile', { hasText: 'Quiche lorraine' }).waitFor();
  expect((await papa.locator('.tile', { hasText: 'Quiche lorraine' }).count()) === 1, 'une seule quiche');
  log('Copie .zip relue : « 1 absente : Quiche lorraine », recette restaurée sans doublon');

  // 5. Tout restaurer : la séance supprimée de l'agenda revient
  await tab(papa, 'Semaine').click();
  await papa.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).click();
  await papa.getByRole('dialog').getByRole('button', { name: /^Enlever Sport/ }).click();
  await papa.getByRole('button', { name: 'Fermer' }).click();
  await papa.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).waitFor({ state: 'detached' });
  dlg = await settings(papa);
  await dlg.getByLabel('Restaurer depuis un fichier (.zip, .json)').setInputFiles(zipPath);
  await sheet.getByRole('button', { name: 'Aucune recette manquante' }).waitFor();
  await sheet.getByRole('button', { name: 'Tout restaurer' }).click();
  await sheet.getByRole('button', { name: 'Confirmer : tout remettre comme dans la sauvegarde' }).click();
  await papa.getByText(/Sauvegarde restaurée : \d+ recettes, 1 semaines?/).waitFor();
  // La séance revient : Papa retrouve ses objectifs, c'est de nouveau la fête.
  await papa.getByText(/Bravo Papa : objectifs de la semaine atteints/).waitFor();
  await papa.locator('canvas.confetti').waitFor({ state: 'detached', timeout: 5000 });
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  await papa.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).waitFor();
  log('« Tout restaurer » : la séance enlevée revient dans l’agenda (et les objectifs sont de nouveau atteints)');

  // 6. Import de notes Obsidian (.md), sans doublon
  const note = `# Gâteau au yaourt\n\n## Ingrédients\n- 1 pot de yaourt\n- 3 œufs\n- 200 g de farine\n\n## Préparation\n1. Tout mélanger.\n2. Cuire 35 min.\n`;
  dlg = await settings(papa);
  const md = (name, text) => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) });
  await dlg.getByLabel('Importer des recettes Obsidian (.md)').setInputFiles([md('gateau.md', note), md('Quiche lorraine.md', '# Quiche lorraine\n- 3 œufs')]);
  await papa.getByText('1 recette importée : Gâteau au yaourt · déjà présente : Quiche lorraine').waitFor();
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  await tab(papa, 'Recettes').click();
  await papa.locator('.tile', { hasText: 'Gâteau au yaourt' }).getByRole('button', { name: /Voir la recette/ }).click();
  const g = papa.getByRole('dialog');
  await g.locator('.ing-row', { hasText: 'Farine' }).waitFor();
  expect((await g.locator('.ing-row', { hasText: 'Farine' }).innerText()).includes('200 g'), 'farine 200 g');
  await g.getByText('Cuire 35 min.').waitFor();
  await g.getByRole('button', { name: 'Fermer' }).click();
  log('Note Obsidian importée (ingrédients et étapes reconnus) ; une recette déjà présente n’est pas dupliquée');

  // 7. Restaurer depuis Dropbox (simulé) : permission manquante expliquée, puis lecture du dossier
  const zipBytes = fs.readFileSync(zipPath);
  let scopeOk = false;
  await papa.context().route('https://content.dropboxapi.com/2/files/download_zip', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (!scopeOk) {
      return route.fulfill({
        status: 401,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ error_summary: 'missing_scope/', error: { '.tag': 'missing_scope', required_scope: 'files.content.read' } }),
      });
    }
    const arg = JSON.parse(route.request().headers()['dropbox-api-arg']);
    expect(arg.path === '/Notre semaine', `dossier demandé : ${arg.path}`);
    route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/zip' }, body: zipBytes });
  });
  await papa.evaluate(() =>
    localStorage.setItem(
      'dropbox',
      JSON.stringify({ refreshToken: 'r', accessToken: 'a', expiresAt: Date.now() + 3600e3, folder: '/Notre semaine', auto: false, lastRun: Date.now() }),
    ),
  );
  await papa.reload();
  dlg = await settings(papa);
  await dlg.getByRole('button', { name: 'Restaurer depuis Dropbox' }).click();
  await papa.getByText(/cochez files\.content\.read/).waitFor();
  scopeOk = true;
  await dlg.getByRole('button', { name: 'Restaurer depuis Dropbox' }).click();
  await sheet.getByText(/Sauvegarde du .* par Papa/).waitFor();
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  log('Dropbox : permission de lecture manquante expliquée, puis dossier lu et sauvegarde proposée');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 9 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
