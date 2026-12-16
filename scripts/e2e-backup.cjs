// Test de bout en bout de la sauvegarde Dropbox, avec un Dropbox simulé.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-backup.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const { unzipSync, strFromU8 } = require('fflate');
const fs = require('fs');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
const FOLDER = '/Obsidian/Coffre/Notre semaine';

let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, locale: 'fr-FR', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // ---- Dropbox simulé ----
  const uploads = [];
  const deletions = [];
  let authorizeParams = null;
  let tokenBody = null;
  await ctx.route('https://www.dropbox.com/oauth2/authorize**', (route) => {
    const u = new URL(route.request().url());
    authorizeParams = Object.fromEntries(u.searchParams);
    const back = `${u.searchParams.get('redirect_uri')}?code=CODE123&state=${encodeURIComponent(u.searchParams.get('state'))}`;
    route.fulfill({ status: 302, headers: { location: back } });
  });
  await ctx.route('https://api.dropboxapi.com/oauth2/token', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    tokenBody = Object.fromEntries(new URLSearchParams(route.request().postData()));
    route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ access_token: 'AT', expires_in: 14400, refresh_token: 'RT', account_id: 'dbid:test', token_type: 'bearer' }),
    });
  });
  await ctx.route('https://content.dropboxapi.com/2/files/upload', (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const rawArg = req.headers()['dropbox-api-arg'];
    uploads.push({ rawArg, path: JSON.parse(rawArg).path, auth: req.headers()['authorization'], content: req.postDataBuffer().toString('utf8') });
    route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: '{}' });
  });
  await ctx.route('https://api.dropboxapi.com/2/**', (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (req.url().endsWith('/files/delete_v2')) deletions.push(JSON.parse(req.postData()).path);
    route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: '{}' });
  });

  const tab = (name) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${name}`) });
  const openFamily = () => page.getByRole('button', { name: 'Famille et réglages' }).click();

  // 1. Famille, menu et agenda
  await page.goto(URL_APP);
  await page.getByLabel('Compte de test (émulateur)').fill(`sauvegarde${Date.now()}@test.fr`);
  await page.getByRole('button', { name: 'Connexion de test' }).click();
  await page.getByLabel('Votre prénom').fill('Papa');
  await page.getByRole('button', { name: 'Créer la famille' }).click();
  await page.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).click();
  await tab('Semaine').click();
  await page.getByRole('button', { name: /^Mardi \d+ \S+, soir/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Pâtes bolognaise/ }).click();
  await page.getByRole('button', { name: /^Lundi \d+ \S+, matin/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  await page.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'À faire' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fait' }).waitFor();
  await page.getByRole('button', { name: 'Fermer' }).click();
  log('Famille créée, bolognaise placée mardi soir, séance de sport faite lundi matin');

  // 2. Connexion Dropbox
  await openFamily();
  await page.getByText('Aucune sauvegarde Dropbox pour l’instant.').waitFor();
  await page.getByLabel('Dossier dans Dropbox').fill('Obsidian/Coffre/Notre semaine/');
  await page.getByRole('button', { name: 'Connecter Dropbox' }).click();
  await page.getByText(/Sauvegarde Dropbox faite : \d+ fichiers envoyés/).waitFor({ timeout: 20000 });
  expect(authorizeParams.client_id === 'test-key', 'clé d’application');
  expect(authorizeParams.code_challenge_method === 'S256' && authorizeParams.code_challenge.length >= 43, 'PKCE S256');
  expect(authorizeParams.token_access_type === 'offline', 'accès hors ligne (jeton de rafraîchissement)');
  expect(authorizeParams.redirect_uri === URL_APP, `retour vers l’appli (${authorizeParams.redirect_uri})`);
  expect(tokenBody.grant_type === 'authorization_code' && tokenBody.code === 'CODE123' && tokenBody.code_verifier.length >= 43, 'échange du code');
  expect(!new URL(page.url()).search, 'adresse nettoyée après le retour');
  log('Connexion Dropbox (PKCE) : autorisation, échange du code, retour dans l’appli');

  // 3. Contenu envoyé
  const paths = uploads.map((u) => u.path).sort();
  expect(uploads.length === 9, `9 fichiers envoyés (${uploads.length}) : ${paths.join(', ')}`);
  expect(paths.every((p) => p.startsWith(`${FOLDER}/`)), 'tout est dans le dossier choisi');
  expect(uploads.every((u) => u.auth === 'Bearer AT'), 'jeton envoyé');
  const bolo = uploads.find((u) => u.path === `${FOLDER}/Recettes/Pâtes bolognaise.md`);
  expect(bolo, 'note de la bolognaise');
  expect(bolo.rawArg.includes('P\\u00e2tes') && !/[^\x00-\x7f]/.test(bolo.rawArg), 'en-tête ASCII avec accents échappés');
  expect(bolo.content.includes('# Pâtes bolognaise') && bolo.content.includes('- 400 g pâtes'), 'contenu de la recette');
  const week = uploads.find((u) => /\/Semaines\/\d{4}-S\d{2}\.md$/.test(u.path));
  expect(week && week.content.includes('- Soir : [[Pâtes bolognaise]]') && week.content.includes('- [x] Matin : Sport · Papa'), 'note de semaine');
  expect(uploads.some((u) => u.path === `${FOLDER}/Notre semaine.md`), 'note d’accueil');
  expect(uploads.some((u) => u.path === `${FOLDER}/.notre-semaine/sauvegarde.json`), 'JSON complet');
  log('9 fichiers envoyés : 6 recettes, 1 semaine, l’accueil et le JSON, accents bien encodés');

  // 4. Statut partagé, puis sauvegarde sans changement
  await openFamily();
  await page.getByText(/Dernière sauvegarde : .* par Papa \(8 notes\)/).waitFor({ timeout: 10000 });
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.getByText('Sauvegarde Obsidian (Dropbox)').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/10-sauvegarde.png` });
  }
  const before = uploads.length;
  await page.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
  await page.getByText('Sauvegarde Dropbox déjà à jour (8 notes)').waitFor();
  expect(uploads.length === before, 'aucun envoi inutile');
  log('Statut « Dernière sauvegarde … par Papa (8 notes) » ; une 2e sauvegarde sans changement n’envoie rien');

  // 5. Suppression d'une recette
  await page.getByRole('button', { name: 'Fermer' }).click();
  await tab('Recettes').click();
  await page.locator('.tile', { hasText: 'Omelette aux champignons' }).getByRole('button', { name: /Voir la recette/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Vraiment supprimer ?' }).click();
  await page.getByRole('button', { name: /^Ajouter au menu : .*Omelette aux champignons/ }).waitFor({ state: 'detached' });
  await openFamily();
  await page.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
  await page.getByText(/Sauvegarde Dropbox faite : 2 fichiers envoyés, 1 supprimé/).waitFor({ timeout: 10000 });
  expect(deletions.length === 1 && deletions[0] === `${FOLDER}/Recettes/Omelette aux champignons.md`, `note supprimée (${deletions})`);
  log('Recette supprimée → sa note est retirée de Dropbox, l’accueil et le JSON sont mis à jour');

  // 6. Copie .zip
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Télécharger une copie (.zip)' }).click()]);
  const zipPath = await download.path();
  const entries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const names = Object.keys(entries);
  expect(/^notre-semaine-\d{4}-\d{2}-\d{2}\.zip$/.test(download.suggestedFilename()), 'nom du zip');
  expect(names.includes('Notre semaine/Recettes/Pâtes bolognaise.md') && names.length === 8, `contenu du zip (${names.length})`);
  expect(strFromU8(entries['Notre semaine/Recettes/Pâtes bolognaise.md']).includes('## Étapes'), 'note lisible');
  log(`Copie .zip téléchargée : ${names.length} fichiers`);

  // 7. Réouverture : pas de nouvelle sauvegarde automatique le même jour
  const beforeReload = uploads.length;
  await page.reload();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForTimeout(2500);
  expect(uploads.length === beforeReload, 'pas de sauvegarde automatique en double');
  log('Réouverture de l’appli : pas de nouvel envoi (une sauvegarde automatique par jour au plus)');

  // 8. Le lendemain : sauvegarde automatique à l'ouverture
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('dropbox'));
    s.lastRun = Date.now() - 25 * 3600 * 1000;
    localStorage.setItem('dropbox', JSON.stringify(s));
  });
  await tab('Recettes').click();
  await page.getByRole('button', { name: /^Ajouter au menu : .*Quiche lorraine/ }).click();
  await page.getByText('Quiche lorraine au menu').waitFor();
  await page.waitForTimeout(1500);
  const beforeAuto = uploads.length;
  await page.reload();
  await page.getByText(/Sauvegarde Dropbox faite/).waitFor({ timeout: 15000 }).catch(async () => {
    console.log('DEBUG envois :', uploads.slice(beforeAuto).map((u) => u.path));
    console.log('DEBUG état :', await page.evaluate(() => localStorage.getItem('dropbox')));
    throw new Error('pas de sauvegarde automatique');
  });
  const autoPaths = uploads.slice(beforeAuto).map((u) => u.path.replace(`${FOLDER}/`, ''));
  expect(autoPaths.length === 3 && autoPaths.some((p) => p.startsWith('Semaines/')), `envois automatiques : ${autoPaths}`);
  log('Le lendemain, à l’ouverture : sauvegarde automatique de ce qui a changé (semaine, accueil, JSON)');

  // 9. Déconnexion
  await openFamily();
  await page.getByRole('button', { name: 'Déconnecter Dropbox' }).click();
  await page.getByRole('button', { name: 'Confirmer la déconnexion' }).click();
  await page.getByRole('button', { name: 'Connecter Dropbox' }).waitFor();
  expect((await page.evaluate(() => localStorage.getItem('dropbox'))) === null, 'jeton effacé');
  log('Déconnexion : le jeton est effacé du téléphone');

  await browser.close();
  if (errors.length) {
    console.log('Erreurs de page :', errors);
    process.exit(1);
  }
  console.log('\nSauvegarde Dropbox : tous les scénarios passent.');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
