// Lot 11 : « Quoi de neuf », rappel de sauvegarde, journal d'erreurs, version.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot11.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
const FS = 'http://127.0.0.1:8080/v1/projects/demo-famille/databases/(default)/documents';
let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};
const phone = { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' };
const stamp = Date.now();
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await (await browser.newContext(phone)).newPage();
  p.on('pageerror', (e) => {
    if (!e.message.includes('Test du journal')) errors.push(e.message);
  });
  const settings = async () => {
    await p.getByRole('button', { name: 'Famille et réglages' }).click();
    return p.getByRole('dialog', { name: 'Famille et réglages' });
  };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  await p.goto(URL_APP);
  await p.getByLabel('Compte de test (émulateur)').fill(`lot11-papa-${stamp}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Nouvelle famille : pas de « Quoi de neuf » ; après une mise à jour, seulement ce qui est nouveau
  await p.waitForTimeout(800);
  expect((await p.getByRole('dialog', { name: 'Quoi de neuf' }).count()) === 0, 'pas de nouveautés à l’arrivée');
  await p.evaluate(() => localStorage.setItem('nouveautes-vues', '2026-12-16'));
  await p.reload();
  const news = p.getByRole('dialog', { name: 'Quoi de neuf' });
  await news.getByText('Plus fiable').waitFor();
  expect((await news.getByText('Placard, badges et restauration').count()) === 0, 'les nouveautés déjà vues ne reviennent pas');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/110-quoi-de-neuf.png` });
  await news.getByRole('button', { name: 'C’est noté' }).click();
  await p.reload();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await p.waitForTimeout(800);
  expect((await news.count()) === 0, 'vu une fois, plus affiché');
  log('« Quoi de neuf » : rien à l’arrivée, puis seulement les nouveautés pas encore vues, une seule fois');

  // 2. Rappel de sauvegarde : dernière sauvegarde il y a 9 jours, faite par un autre téléphone
  let dlg = await settings();
  const code = (await dlg.locator('.code').innerText()).trim();
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  const invite = await (await fetch(`${FS}/invites/${code}`, { headers: owner })).json();
  const fid = invite.fields.familyId.stringValue;
  const at = new Date(Date.now() - 9 * 24 * 3600 * 1000).toISOString();
  const res = await fetch(`${FS}/families/${fid}/meta/backup`, {
    method: 'PATCH',
    headers: owner,
    body: JSON.stringify({ fields: { at: { timestampValue: at }, by: { stringValue: 'Maman' }, notes: { integerValue: '12' } } }),
  });
  expect(res.ok, `sauvegarde simulée (${res.status})`);
  const notice = p.locator('.notice');
  await notice.getByText('Dernière sauvegarde il y a 9 jours.').waitFor();
  await notice.getByText(/depuis le téléphone de Maman/).waitFor();
  expect((await notice.getByRole('button', { name: 'Sauvegarder' }).count()) === 0, 'pas de bouton sans Dropbox sur ce téléphone');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/111-rappel-sauvegarde.png` });
  // Sur le téléphone relié à Dropbox : bouton « Sauvegarder ».
  await p.evaluate(() =>
    localStorage.setItem('dropbox', JSON.stringify({ refreshToken: 'r', accessToken: 'a', expiresAt: Date.now() + 3600e3, folder: '/Notre semaine', auto: false, lastRun: Date.now() })),
  );
  await p.reload();
  await notice.getByRole('button', { name: 'Sauvegarder' }).waitFor();
  await notice.getByRole('button', { name: 'Plus tard' }).click();
  await notice.waitFor({ state: 'detached' });
  await p.reload();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await p.waitForTimeout(800);
  expect((await notice.count()) === 0, '« Plus tard » : rappel repoussé de 3 jours');
  await p.evaluate(() => localStorage.removeItem('dropbox'));
  log('Rappel « Dernière sauvegarde il y a 9 jours » (qui la fait, bouton seulement sur le téléphone relié), « Plus tard » le repousse');

  // 3. Journal d'erreurs : une erreur du téléphone apparaît dans les réglages, puis se vide
  await p.evaluate(() => {
    setTimeout(() => {
      throw new Error('Test du journal');
    });
    Promise.reject(new Error('Test du journal (promesse)'));
  });
  dlg = await settings();
  const list = dlg.getByRole('list', { name: 'Erreurs notées' });
  await list.getByText('Test du journal', { exact: true }).waitFor();
  await list.getByText('Test du journal (promesse)').waitFor();
  const meta = await list.locator('li', { hasText: 'Test du journal' }).first().locator('.sub').innerText();
  // Version : « dev » en local, début du numéro de commit sur GitHub.
  expect(meta.includes('Papa') && /version (dev|[0-9a-f]{7})/.test(meta), `détails : ${meta}`);
  await dlg.getByText(/^Version (dev|[0-9a-f]{7}) du \d\d\/\d\d\/\d{4}/).waitFor();
  if (SHOTS) {
    await list.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${SHOTS}/112-journal.png` });
  }
  await dlg.getByRole('button', { name: 'Vider le journal' }).click();
  await dlg.getByRole('button', { name: 'Confirmer : vider le journal' }).click();
  await dlg.getByText('Aucune erreur notée. Tout va bien.').waitFor();
  await dlg.getByRole('button', { name: 'Voir les nouveautés' }).click();
  await p.getByRole('dialog', { name: 'Nouveautés' }).getByText('Placard, badges et restauration').waitFor();
  log('Journal d’erreurs : erreur et promesse rejetée notées (qui, version), vidage ; version et nouveautés dans « À propos »');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune autre erreur JavaScript');
  await browser.close();
  console.log('\nLot 11 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
