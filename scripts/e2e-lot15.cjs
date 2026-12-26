// Lot 15 : espace enfants (petites tâches, grandes étoiles, « J'ai fini ! », badges).
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot15.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
const AXE = require.resolve('axe-core/axe.min.js', { paths: [path.join(__dirname, '..')] });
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
  const p = await (await browser.newContext(phone)).newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  await p.goto(URL_APP);
  await p.getByLabel('Compte de test (émulateur)').fill(`lot15-papa-${stamp}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Profil enfant avec un objectif de petites tâches
  await p.getByRole('button', { name: 'Famille et réglages' }).click();
  const dlg = p.getByRole('dialog', { name: 'Famille et réglages' });
  await dlg.getByLabel('Ajouter un enfant (profil sans compte)').fill('Lina');
  await dlg.getByRole('button', { name: 'Ajouter le profil' }).click();
  const plus = dlg.getByRole('button', { name: 'Plus : Petites tâches de Lina' });
  // Deux appuis instantanés : aucun ne doit se perdre.
  await plus.evaluate((el) => {
    el.click();
    el.click();
  });
  await dlg.getByRole('group', { name: 'Petites tâches de Lina' }).getByText('2', { exact: true }).waitFor();
  expect((await dlg.getByRole('button', { name: 'Plus : Petites tâches de Papa' }).count()) === 0, 'objectif réservé aux enfants');
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  log('Profil « Lina » : objectif de 2 petites tâches par semaine (réglage propre aux enfants)');

  // 2. Deux tâches confiées à Lina aujourd'hui
  await tab('Semaine').click();
  for (const [slot, text] of [
    ['matin', 'Ranger sa chambre'],
    ['soir', 'Mettre la table'],
  ]) {
    await p.getByRole('button', { name: new RegExp(`^${todayName} \\d+ \\S+, ${slot}`) }).first().click();
    const sheet = p.getByRole('dialog');
    await sheet.getByRole('radio', { name: 'Tâche' }).click();
    await sheet.getByRole('radiogroup', { name: 'Pour qui' }).getByRole('radio', { name: 'Lina' }).click();
    await sheet.getByLabel('Intitulé de la tâche').fill(text);
    await sheet.getByRole('button', { name: 'Ajouter la tâche' }).click();
  }
  await tab('Activités').click();
  const linaCard = p.locator('.card', { has: p.getByText('Lina', { exact: true }) }).filter({ hasText: 'Petites tâches' });
  await linaCard.getByText(/0 \/ 2/).waitFor();
  log('Deux tâches pour Lina aujourd’hui ; Activités : « Petites tâches 0 / 2 »');

  // 3. Espace de Lina : grandes étoiles, « J'ai fini ! », fête quand tout est fait
  await tab('Accueil').click();
  await p.getByRole('button', { name: 'Ouvrir l’espace de Lina' }).click();
  const kid = p.getByRole('dialog', { name: 'Espace de Lina' });
  await kid.getByRole('heading', { name: 'Bonjour Lina !' }).waitFor();
  await kid.getByRole('img', { name: '0 étoile sur 2' }).waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/150-espace-enfant.png` });
  await kid.getByRole('button', { name: 'Ranger sa chambre : pas encore fini' }).click();
  await kid.getByText('Bravo Lina ! ⭐').waitFor();
  await kid.getByRole('img', { name: '1 étoile sur 2' }).waitFor();
  await kid.getByRole('button', { name: 'Mettre la table : pas encore fini' }).click();
  await kid.getByRole('img', { name: '2 étoiles sur 2' }).waitFor();
  await kid.getByText('Tous tes objectifs sont atteints, bravo !').waitFor();
  await p.getByText(/Bravo Lina : objectifs de la semaine atteints/).waitFor();
  await kid.getByRole('list').filter({ hasText: 'Première étoile' }).waitFor();
  if (SHOTS) {
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${SHOTS}/151-lina-bravo.png` });
  }
  log('Espace de Lina : « J’ai fini ! » allume les grandes étoiles (2/2), fête et badges « Première étoile », « Semaine parfaite »');

  // 4. Accessibilité de l'espace enfant
  await p.addScriptTag({ path: AXE });
  const res = await p.evaluate(() =>
    window.axe.run(document.querySelector('.kid-view'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }),
  );
  expect(res.violations.length === 0, `accessibilité : ${res.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(',')}`).join(' | ')}`);
  log('Espace enfant conforme au contrôle d’accessibilité (WCAG 2.1 AA)');

  // 5. Retour à l'appli des parents
  await kid.getByRole('button', { name: '← Retour' }).click();
  await kid.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Ouvrir l’espace de Lina' }).getByText('2/2').waitFor();
  log('Retour à l’accueil des parents (Lina : 2/2)');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 15 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
