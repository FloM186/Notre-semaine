// Lot 6 : accès sur invitation (liste d'adresses autorisées) et changement du code d'invitation.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot6.cjs [url] [dossier-captures]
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
const mail = (who) => `lot6-${who}-${stamp}@test.fr`;

(async () => {
  // L'émulateur garde les adresses des passages précédents : on repart d'une liste vide
  // (les règles la limitent à 50 adresses).
  await fetch('http://127.0.0.1:8080/v1/projects/demo-famille/databases/(default)/documents/config/acces', {
    method: 'DELETE',
    headers: { Authorization: 'Bearer owner' },
  });
  const browser = await chromium.launch();
  const page = async () => {
    const p = await (await browser.newContext(phone)).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const errors = [];
  const login = async (p, who, allow = true) => {
    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(mail(who));
    if (!allow) await p.getByRole('checkbox', { name: 'Ajouter à la liste d’accès' }).uncheck();
    await p.getByRole('button', { name: 'Connexion de test' }).click();
  };
  const access = (p) => p.getByRole('list', { name: 'Adresses autorisées' });

  // 1. Papa (autorisé) crée la famille et voit la liste d'accès
  const papa = await page();
  await login(papa, 'papa');
  await papa.getByLabel('Votre prénom').fill('Papa');
  await papa.getByRole('button', { name: 'Créer la famille' }).click();
  await papa.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  await papa.getByRole('button', { name: 'Famille et réglages' }).click();
  await access(papa).getByText(mail('papa')).waitFor();
  expect((await access(papa).getByRole('listitem').filter({ hasText: mail('papa') }).innerText()).includes('vous'), 'sa propre adresse marquée « vous »');
  expect((await access(papa).getByRole('button', { name: `Retirer ${mail('papa')}` }).count()) === 0, 'on ne peut pas se retirer soi-même');
  log('Papa voit la liste d’accès, sans pouvoir s’en retirer');

  // 2. Une adresse inconnue est refusée partout
  const inconnu = await page();
  await login(inconnu, 'inconnu', false);
  await inconnu.getByRole('heading', { name: 'Accès réservé' }).waitFor();
  expect(await inconnu.locator('.lead strong', { hasText: mail('inconnu') }).isVisible(), 'l’adresse refusée est affichée');
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await inconnu.screenshot({ path: `${SHOTS}/60-acces-reserve.png` });
  }
  log('Adresse absente de la liste : écran « Accès réservé »');

  // 3. Papa l'autorise depuis l'appli : elle peut entrer
  await papa.getByLabel('Adresse Google à autoriser').fill(`  ${mail('inconnu').toUpperCase()} `);
  await papa.getByRole('button', { name: 'Autoriser' }).click();
  await access(papa).getByText(mail('inconnu')).waitFor();
  await inconnu.getByRole('button', { name: 'Réessayer' }).click();
  await inconnu.getByLabel('Votre prénom').waitFor();
  log('Papa autorise l’adresse (majuscules et espaces nettoyés) : elle peut créer ou rejoindre une famille');

  // 4. Changer le code d'invitation : l'ancien ne marche plus
  const oldCode = (await papa.locator('.code').innerText()).trim();
  await papa.getByRole('button', { name: 'Changer le code' }).click();
  await papa.getByRole('button', { name: 'Confirmer : l’ancien code ne marchera plus' }).click();
  await papa.waitForFunction((old) => document.querySelector('.code')?.textContent?.trim() !== old, oldCode);
  const newCode = (await papa.locator('.code').innerText()).trim();
  expect(/^[A-Z0-9]{6}$/.test(newCode) && newCode !== oldCode, `nouveau code ${newCode}`);
  if (SHOTS) await papa.screenshot({ path: `${SHOTS}/61-reglages-acces.png`, fullPage: true });

  const maman = await page();
  await login(maman, 'maman');
  await maman.getByLabel('Votre prénom').fill('Maman');
  await maman.getByRole('button', { name: 'Rejoindre avec un code' }).click();
  await maman.getByLabel('Code reçu (6 caractères)').fill(oldCode);
  await maman.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await maman.getByText(/Code inconnu/).waitFor();
  await maman.getByLabel('Code reçu (6 caractères)').fill(newCode);
  await maman.getByRole('button', { name: 'Rejoindre la famille' }).click();
  await maman.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  log(`Code changé (${oldCode} → ${newCode}) : l’ancien est refusé, le nouveau fonctionne`);

  // 5. Retirer une adresse coupe l'accès, même pour une personne déjà membre
  await papa.getByRole('button', { name: `Retirer ${mail('maman')}` }).click();
  await papa.getByRole('button', { name: `Confirmer le retrait de ${mail('maman')}` }).click();
  await access(papa).getByText(mail('maman')).waitFor({ state: 'detached' });
  await maman.reload();
  await maman.getByRole('heading', { name: 'Accès réservé' }).waitFor();
  log('Adresse retirée : Maman, pourtant membre, n’a plus accès');

  // 6. « Changer de compte » ramène à l'écran de connexion
  await maman.getByRole('button', { name: 'Changer de compte' }).click();
  await maman.getByRole('button', { name: 'Se connecter avec Google' }).waitFor();
  log('« Changer de compte » ramène à la connexion');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 6 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
