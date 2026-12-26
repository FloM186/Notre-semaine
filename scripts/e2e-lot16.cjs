// Lot 16 : courses compactes (nombre de lignes à l'écran, rien de flottant), sorties de l'année, soirée sans écran.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot16.cjs [url] [dossier-captures]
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
const stamp = Date.now();
// 20 articles dans 6 rayons ; écran d'un S21, barres d'Android déduites.
const ITEMS = ['Lait', 'Beurre', 'Œufs', 'Yaourts', 'Pommes', 'Carottes', 'Poireaux', 'Bananes', 'Poulet', 'Saumon', 'Riz', 'Pâtes', 'Farine', 'Pain', 'Éponges', 'Café', 'Tomates', 'Jambon', 'Lessive', 'Chocolat'];
const phone = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' };
const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (who) => {
    const p = await (await browser.newContext(phone)).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(`lot16-${who.toLowerCase()}-${stamp}@test.fr`);
    await p.getByRole('button', { name: 'Connexion de test' }).click();
    await p.getByLabel('Votre prénom').fill(who);
    return p;
  };
  const p = await open('Papa');
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const shot = (n) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${n}.png` }) : null);
  const axe = async (where) => {
    await p.waitForTimeout(400);
    await p.addScriptTag({ path: AXE });
    const bad = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => `${v.id} : ${v.nodes[0].html.slice(0, 120)}`)));
    expect(bad.length === 0, `accessibilité (${where}) : ${bad.join(' | ')}`);
  };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Courses : au moins 11 lignes entières à l'écran (6 avant), confirmation d'ajout sans message flottant
  await tab('Courses').click();
  for (const i of ITEMS) {
    await p.locator('#new-item').fill(i);
    await p.locator('#new-item').press('Enter');
    await p.locator('.shop-count, .empty').first().waitFor();
  }
  await p.locator('.shop-count', { hasText: 'Chocolat ajouté' }).waitFor();
  expect((await p.locator('.toast').count()) === 0, 'pas de message flottant après un ajout');
  await p.locator('#new-item').blur();
  await p.getByText('20 articles à acheter').waitFor();
  const visible = () =>
    p.evaluate(() => {
      const box = document.querySelector('main').getBoundingClientRect();
      const inside = [...document.querySelectorAll('.item')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      });
      // Une ligne recouverte par autre chose (barre flottante) ne compte pas.
      return inside.filter((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }).length;
    });
  await p.waitForTimeout(300);
  const normal = await visible();
  expect(normal >= 11, `mode normal : ${normal} lignes visibles`);
  await shot('160-courses');
  await axe('courses');
  await p.getByRole('button', { name: 'Mode magasin' }).click();
  await p.locator('.store-mode').waitFor();
  await p.waitForTimeout(300);
  const store = await visible();
  expect(store >= 12, `mode magasin : ${store} lignes visibles`);
  await p.evaluate(() => (document.querySelector('main').scrollTop = 200));
  const scrolled = await visible();
  expect(scrolled >= 12, `mode magasin, liste défilée : ${scrolled} lignes visibles`);
  const sticky = await p.evaluate(() => [...document.querySelectorAll('.shop, .shop *')].filter((e) => ['sticky', 'fixed'].includes(getComputedStyle(e).position)).length);
  expect(sticky === 0, 'rien de flottant sur la liste');
  await shot('161-magasin');
  log(`Courses sur S21 : ${normal} lignes visibles en mode normal, ${store} en magasin (6 et 5 avant), rien de flottant`);

  // 2. En magasin, « + » ouvre le champ ; l'article s'ajoute
  await p.evaluate(() => (document.querySelector('main').scrollTop = 0));
  await p.getByRole('button', { name: 'Ajouter un article' }).click();
  await p.locator('#new-item').fill('Moutarde');
  await p.locator('#new-item').press('Enter');
  await p.locator('.item-name', { hasText: /^Moutarde/ }).waitFor();
  await axe('mode magasin');
  await p.getByRole('button', { name: 'Ajouter un article' }).click();
  await p.locator('#new-item').waitFor({ state: 'detached' });
  await p.locator('.item', { hasText: 'Bananes' }).locator('.item-toggle').click();
  await p.locator('.shop-count', { hasText: '1 / 21 pris' }).waitFor();
  await p.getByRole('button', { name: 'Mode magasin' }).click();
  log('Mode magasin : « + » ouvre le champ puis le range, compteur « 1 / 21 pris »');

  // 3. Une recette longue reste sur une ligne, l'origine à droite
  await tab('Recettes').click();
  await p.getByRole('button', { name: /^Ajouter au menu : .*Quiche lorraine/ }).click();
  await tab('Courses').click();
  const lardons = p.locator('.item', { hasText: 'Quiche lorraine' }).first();
  await lardons.waitFor();
  expect((await lardons.boundingBox()).height <= 40, 'article d’une recette : une seule ligne');
  await shot('162-courses-recette');
  log('Article venu d’une recette : une seule ligne, recette indiquée à droite');

  // 4. Sorties de l'année : compteur à part, étoiles de la semaine inchangées
  await tab('Activités').click();
  const card = p.getByRole('region', { name: 'Sorties de l’année' });
  await card.getByText('0 / 9').waitFor();
  const weekStars = await p.locator('.stars-pill').innerText();
  await card.getByRole('button', { name: /^Zoo/ }).click();
  let sheet = p.getByRole('dialog', { name: 'Zoo' });
  await sheet.getByLabel('Commentaire (facultatif)').fill('Avec les cousins');
  await axe('fiche sortie');
  await shot('163-fiche-sortie');
  await sheet.getByRole('button', { name: 'C’est fait !' }).click();
  await card.getByText('1 / 9').waitFor();
  await card.getByRole('button', { name: /^Zoo ?Faite le / }).waitFor();
  expect((await p.locator('.stars-pill').innerText()) === weekStars, 'étoiles de la semaine inchangées');
  // Prévue l'an prochain : ne compte pas encore.
  const next = new Date(new Date().getFullYear() + 1, 1, 10);
  await card.getByRole('button', { name: /^Ballet ou spectacle/ }).click();
  sheet = p.getByRole('dialog', { name: 'Ballet ou spectacle' });
  await sheet.getByLabel('Date').fill(key(next));
  await sheet.getByRole('button', { name: 'Prévoir à cette date' }).click();
  await card.getByRole('button', { name: new RegExp(`Ballet ou spectacle ?Prévue le 10 févr. ${next.getFullYear()}`) }).waitFor();
  await card.getByText('1 / 9').waitFor();
  await card.scrollIntoViewIfNeeded();
  await p.waitForTimeout(3000);
  await axe('activités');
  await shot('164-sorties');
  log('Sorties de l’année : zoo fait (1 / 9), ballet prévu l’an prochain, étoiles de la semaine inchangées');

  // La mer : 5 fois dans l'année, une étoile à chaque fois ; vacances avec toute la famille.
  await card.getByRole('button', { name: /^Voir la mer ?À faire 5 fois/ }).click();
  sheet = p.getByRole('dialog', { name: 'Voir la mer' });
  await sheet.getByText('Objectif : 5 fois dans l’année').waitFor();
  await sheet.getByRole('button', { name: 'C’est fait !' }).click();
  await card.getByRole('button', { name: /^Voir la mer ?1 fois sur 5/ }).waitFor();
  await card.getByText('2 / 9').waitFor();
  await card.getByRole('button', { name: /^Vacances avec toute la famille ?À faire/ }).waitFor();
  await axe('activités, mer');
  await shot('166-mer');
  // Objectif réglable, puis remis comme avant ; la mer du jour est enlevée (avec sa fiche).
  await card.getByRole('button', { name: /^Voir la mer/ }).click();
  await sheet.getByRole('button', { name: /^Enlever Voir la mer/ }).click();
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  await card.getByText('1 / 9').waitFor();
  const goals = p.locator('.card', { has: p.getByLabel('Activité', { exact: true }) });
  await goals.getByLabel('Activité', { exact: true }).selectOption('sea');
  await goals.getByRole('button', { name: 'Moins : Fois par an' }).click();
  await goals.getByRole('button', { name: 'Enregistrer' }).click();
  await card.getByText('1 / 8').waitFor();
  await goals.getByRole('button', { name: 'Plus : Fois par an' }).click();
  await goals.getByRole('button', { name: 'Enregistrer' }).click();
  await card.getByText('1 / 9').waitFor();
  await goals.getByLabel('Activité', { exact: true }).selectOption('new');
  log('Voir la mer : 1 fois sur 5, objectif réglable ; vacances avec toute la famille à faire');

  // 5. Sortie personnalisée, puis soirée sans écran depuis un créneau
  const manager = p.locator('.card', { has: p.getByLabel('Activité', { exact: true }) });
  await manager.getByLabel('Nom de l’activité').fill('Musée');
  await manager.getByLabel(/^Sortie de l’année/).check();
  await manager.getByRole('button', { name: 'Créer l’activité' }).click();
  await card.getByText('1 / 10').waitFor();
  await tab('Semaine').click();
  const day = DAYS[new Date().getDay()];
  await p.getByRole('button', { name: new RegExp(`^${day} \\d+ \\S+, après-midi : .*Zoo`) }).waitFor();
  await p.getByRole('button', { name: new RegExp(`^${day} \\d+ \\S+, soir`) }).click();
  sheet = p.getByRole('dialog');
  await sheet.getByText('Sorties de l’année', { exact: true }).waitFor();
  await sheet.getByRole('radio', { name: 'Musée' }).waitFor();
  await sheet.getByRole('radio', { name: 'Soirée sans écran' }).click();
  expect((await sheet.getByLabel('Commentaire (facultatif)').getAttribute('placeholder')).includes('modélisme'), 'exemples de loisirs');
  await axe('créneau');
  await shot('165-creneau');
  await sheet.getByLabel('Commentaire (facultatif)').fill('Peinture');
  await sheet.getByRole('button', { name: 'Ajouter « Soirée sans écran »' }).click();
  await p.getByRole('button', { name: new RegExp(`^${day} \\d+ \\S+, soir : .*Soirée sans écran`) }).waitFor();
  await p.getByRole('button', { name: new RegExp(`^${day} \\d+ \\S+, soir : .*Soirée sans écran`) }).click();
  sheet = p.getByRole('dialog');
  await sheet.getByRole('radio', { name: 'Tâche' }).click();
  const planned = await sheet.locator('.list-card').first().evaluate((e) => [e.clientHeight, e.scrollHeight]);
  expect(planned[0] >= planned[1] && planned[0] > 40, `créneau : liste du haut écrasée (${planned})`);
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  log('Sortie créée « Musée » (1 / 10) ; « Soirée sans écran » ajoutée depuis un créneau');

  // 6. Accueil : compteur, et la sortie décochée ne compte plus
  await tab('Accueil').click();
  const stars = p.getByRole('button', { name: /^Étoiles de la semaine/ });
  await stars.getByText('1/10', { exact: true }).waitFor();
  await p.getByRole('button', { name: 'Zoo : fait' }).click();
  await stars.getByText('0/10', { exact: true }).waitFor();
  log('Accueil : « Sorties de l’année 1/10 », puis 0/10 si on décoche le zoo');

  // 7. Balade : objectif de la semaine, une balade tous ensemble donne son étoile
  await tab('Activités').click();
  const papa = p.locator('.card', { hasText: 'Papa' }).first();
  expect((await papa.locator('.progress-head', { hasText: 'Balade' }).innerText()).includes('0 / 1'), 'objectif balade 0 / 1');
  await tab('Semaine').click();
  await p.getByRole('button', { name: new RegExp(`^${day} \\d+ \\S+, matin`) }).click();
  sheet = p.getByRole('dialog');
  await sheet.getByRole('radio', { name: 'Balade' }).click();
  await sheet.getByRole('button', { name: 'Ajouter « Balade »' }).click();
  await tab('Accueil').click();
  await p.getByRole('button', { name: 'Balade : à faire' }).click();
  await tab('Activités').click();
  await papa.locator('.progress-head', { hasText: 'Balade' }).getByText('1 / 1').waitFor();
  await papa.getByRole('img', { name: '1 étoile sur 5' }).waitFor();
  await p.evaluate(() => (document.querySelector('main').scrollTop = 0));
  await shot('167-balade');
  log('Balade : objectif de la semaine (1 / 1), une étoile sur 5 pour Papa');

  // 8. Supprimer « Balade » retire aussi son objectif ; « Annuler » remet tout
  await goals.getByLabel('Activité', { exact: true }).selectOption('walk');
  await goals.getByRole('button', { name: 'Supprimer cette activité' }).click();
  await papa.getByRole('img', { name: '0 étoile sur 4' }).waitFor();
  await p.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
  await papa.getByRole('img', { name: '1 étoile sur 5' }).waitFor();
  log('Supprimer « Balade » retire son objectif, « Annuler » le remet');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
