// Lot 12 : glisser pour cocher ou retirer, « Annuler » au lieu des confirmations, mode magasin,
// vibrations, rubriques des réglages, raccourcis de l'icône, texte agrandi à 130 %.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-lot12.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};
const phone = { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' };
const stamp = Date.now();

// Vibrations et écran allumé : on enregistre les appels.
const stubs = () => {
  window.__vibrations = [];
  navigator.vibrate = (p) => {
    window.__vibrations.push(p);
    return true;
  };
  window.__wakeLocks = 0;
  Object.defineProperty(navigator, 'wakeLock', {
    value: {
      request: async () => {
        window.__wakeLocks++;
        return { release: async () => {} };
      },
    },
  });
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(phone);
  await ctx.addInitScript(stubs);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const row = (name) => p.locator('.item-swipe', { has: p.locator('.item-name', { hasText: new RegExp(`^${name}`) }) });
  const swipe = async (name, dx) => {
    const box = await row(name).locator('.item').boundingBox();
    const y = box.y + box.height / 2;
    const x = box.x + box.width / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y, { steps: 10 });
    await p.mouse.up();
  };
  // Retire un article comme le ferait l'autre téléphone (directement dans la base de l'émulateur).
  const DB = 'http://127.0.0.1:8080/v1/projects/demo-famille/databases/(default)/documents';
  const admin = { headers: { Authorization: 'Bearer owner' } };
  const removeEverywhere = async (name) => {
    const query = { structuredQuery: { from: [{ collectionId: 'shopping', allDescendants: true }], where: { fieldFilter: { field: { fieldPath: 'updatedBy' }, op: 'EQUAL', value: { stringValue: await myUid() } } } } };
    const res = await (await fetch(`${DB}:runQuery`, { ...admin, method: 'POST', body: JSON.stringify(query) })).json();
    const found = res.filter((r) => r.document?.fields.name.stringValue === name);
    expect(found.length === 1, `${name} trouvé ${found.length} fois dans la base`);
    await fetch(`http://127.0.0.1:8080/v1/${found[0].document.name}`, { ...admin, method: 'DELETE' });
  };
  const myUid = async () => {
    return p.evaluate(
      () =>
        new Promise((ok, ko) => {
          const r = indexedDB.open('firebaseLocalStorageDb');
          r.onerror = ko;
          r.onsuccess = () => {
            const all = r.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
            all.onsuccess = () => ok(all.result.map((x) => x.value?.uid).find(Boolean));
          };
        }),
    );
  };
  const toastAction = () => p.locator('.toast').getByRole('button', { name: 'Annuler' });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  await p.goto(URL_APP);
  await p.getByLabel('Compte de test (émulateur)').fill(`lot12-papa-${stamp}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Glisser : vers la droite pour cocher, vers la gauche pour retirer (avec « Annuler »)
  await tab('Courses').click();
  for (const a of ['Lait', 'Pain', 'Pommes']) {
    await p.locator('#new-item').fill(a);
    await p.locator('#new-item').press('Enter');
    await row(a).waitFor();
  }
  await swipe('Lait', 130);
  await p.locator('section[aria-label="Dans le panier"]').locator('.item-name', { hasText: /^Lait/ }).waitFor();
  expect((await p.evaluate(() => window.__vibrations)).length >= 2, 'vibration au seuil et à la coche');
  await swipe('Pain', -130);
  await row('Pain').waitFor({ state: 'detached' });
  await p.getByText('Pain retiré de la liste').waitFor();
  await toastAction().click();
  await row('Pain').waitFor();
  // Un petit déplacement ne fait rien.
  await swipe('Pommes', 40);
  await p.waitForTimeout(300);
  expect((await row('Pommes').locator('.item-toggle').getAttribute('aria-pressed')) === 'false', 'petit glissement ignoré');
  log('Glisser à droite coche (avec vibration), à gauche retire avec « Annuler » ; un petit glissement ne fait rien');

  // Article coché : rappelé 10 secondes en bas de l'écran, avec « Annuler » et une croix
  const note = p.locator('.toast.quiet');
  const isChecked = (name) => row(name).locator('.item-toggle').getAttribute('aria-pressed');
  await row('Pain').locator('.item-toggle').click();
  await note.getByText('Coché : Pain', { exact: true }).waitFor();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/121-coche.png` });
  await note.getByRole('button', { name: 'Annuler' }).click();
  await note.waitFor({ state: 'detached' });
  await p.waitForFunction(() => ![...document.querySelectorAll('.item.checked .item-name')].some((n) => n.textContent.startsWith('Pain')));
  // Deux articles de suite : le message suit le dernier. La croix le ferme sans rien décocher.
  await row('Pain').locator('.item-toggle').click();
  await row('Pommes').locator('.item-toggle').click();
  await note.getByText('Coché : Pommes', { exact: true }).waitFor();
  const shownAt = Date.now();
  await p.waitForTimeout(6000);
  expect((await note.count()) === 1, 'message encore là après 6 secondes');
  await note.waitFor({ state: 'detached', timeout: 6000 });
  const lasted = Date.now() - shownAt;
  expect(lasted > 9000 && lasted < 11500, `message affiché ${lasted} ms au lieu de 10 s`);
  expect((await isChecked('Pommes')) === 'true', 'article toujours coché quand le message disparaît');
  // Panier : le dernier coché en premier, aussi après un rechargement (Lait, puis Pain, puis Pommes).
  const basketNames = async () => (await p.locator('section[aria-label="Dans le panier"] .item-name').allInnerTexts()).join(', ');
  const basketIs = async (names, when) => {
    for (let i = 0; i < 20 && (await basketNames()) !== names; i++) await p.waitForTimeout(100);
    expect((await basketNames()) === names, `ordre du panier ${when} : ${await basketNames()}`);
  };
  await basketIs('Pommes, Pain, Lait', 'après trois coches');
  await p.reload();
  await tab('Courses').click();
  await row('Lait').waitFor();
  await basketIs('Pommes, Pain, Lait', 'après rechargement');
  await row('Lait').locator('.item-toggle').click();
  await row('Lait').locator('.item-toggle').click();
  await note.getByText('Coché : Lait', { exact: true }).waitFor();
  await basketIs('Lait, Pommes, Pain', 'avec Lait recoché');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/122-panier.png` });
  // Décocher à la main ferme le message, devenu faux.
  await row('Pommes').locator('.item-toggle').click();
  await row('Pommes').locator('.item-toggle').click();
  await note.getByText('Coché : Pommes', { exact: true }).waitFor();
  await row('Pommes').locator('.item-toggle').click();
  await note.waitFor({ state: 'detached', timeout: 2000 });
  await row('Pommes').locator('.item-toggle').click();
  await note.getByRole('button', { name: 'Fermer le message' }).click();
  await note.waitFor({ state: 'detached', timeout: 2000 });
  expect((await isChecked('Pommes')) === 'true', 'la croix ferme le message sans décocher');
  // Changer d'onglet le ferme aussi.
  await row('Pommes').locator('.item-toggle').click();
  await row('Pommes').locator('.item-toggle').click();
  await note.waitFor();
  await tab('Semaine').click();
  await note.waitFor({ state: 'detached', timeout: 2000 });
  await tab('Courses').click();
  expect((await isChecked('Pommes')) === 'true', 'article toujours coché au retour');
  // Article retiré entre-temps : « Annuler » le remet en entier.
  await row('Pommes').locator('.item-toggle').click();
  await row('Pommes').locator('.item-toggle').click();
  await note.getByText('Coché : Pommes', { exact: true }).waitFor();
  await removeEverywhere('Pommes');
  await row('Pommes').waitFor({ state: 'detached' });
  await note.getByRole('button', { name: 'Annuler' }).click();
  await row('Pommes').waitFor();
  expect((await isChecked('Pommes')) === 'false', 'article remis, à acheter');
  await row('Pain').locator('.item-toggle').click();
  await note.waitFor({ state: 'detached', timeout: 2000 });
  log('Cocher : « Coché : Pain » 10 secondes, « Annuler », croix, suit le dernier article, et remet un article retiré entre-temps ; panier : dernier coché en premier');

  // 2. Mode magasin
  await p.getByRole('button', { name: 'Mode magasin' }).click();
  await p.locator('.store-mode').waitFor();
  const bar = p.getByRole('progressbar', { name: 'Dans le panier' });
  expect((await bar.getAttribute('aria-valuenow')) === '1' && (await bar.getAttribute('aria-valuemax')) === '3', 'progression 1 / 3');
  expect((await p.evaluate(() => window.__wakeLocks)) >= 1, 'écran gardé allumé');
  const basket = p.getByRole('button', { name: 'Dans le panier (1)' });
  expect((await basket.getAttribute('aria-expanded')) === 'false', 'panier replié');
  expect((await p.locator('section[aria-label="Dans le panier"] .item').count()) === 0, 'articles cochés masqués');
  expect((await p.locator('#new-item').count()) === 0, 'pas de champ d’ajout posé sur la liste');
  await p.getByRole('button', { name: 'Ajouter un article' }).click();
  expect(await p.evaluate(() => document.activeElement?.id === 'new-item'), 'le bouton « + » ouvre le champ, prêt à écrire');
  await p.getByRole('button', { name: 'Ajouter un article' }).click();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/120-mode-magasin.png` });
  await p.reload();
  await tab('Courses').click();
  await p.locator('.store-mode').waitFor();
  await row('Pain').locator('.item-toggle').click();
  await row('Pommes').locator('.item-toggle').click();
  await p.getByText('Tout est dans le panier !').waitFor();
  await p.getByRole('button', { name: 'Terminer les courses' }).click();
  await p.getByText('La liste est vide').waitFor();
  expect((await p.locator('.store-mode').count()) === 0, 'mode magasin quitté');
  await toastAction().click();
  await row('Pain').waitFor();
  log('Mode magasin : progression, écran allumé, panier replié, ajout derrière « + », retenu au rechargement ; « Terminer les courses » vide la liste (annulable)');

  // 3. « Annuler » : recette supprimée, créneau enlevé, repas retiré du menu
  await tab('Recettes').click();
  await p.locator('.tile', { hasText: 'Quiche lorraine' }).getByRole('button', { name: /Voir la recette/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await p.locator('.tile', { hasText: 'Quiche lorraine' }).waitFor({ state: 'detached' });
  await toastAction().click();
  await p.locator('.tile', { hasText: 'Quiche lorraine' }).waitFor();
  await p.getByRole('button', { name: /^Ajouter au menu : .*Curry de pois chiches/ }).click();
  await tab('Semaine').click();
  await p.getByRole('button', { name: /^Mardi \d+ \S+, soir/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: /^Curry de pois chiches/ }).click();
  await p.getByRole('button', { name: /^Mardi \d+ \S+, soir : Curry/ }).waitFor();
  await p.locator('.menu-strip').getByRole('button', { name: /^Curry de pois chiches, / }).click();
  await p.getByRole('button', { name: 'Retirer Curry de pois chiches du menu' }).click();
  await p.getByRole('button', { name: /^Mardi \d+ \S+, soir : Curry/ }).waitFor({ state: 'detached' });
  await toastAction().click();
  await p.getByRole('button', { name: /^Mardi \d+ \S+, soir : Curry/ }).waitFor();
  await tab('Courses').click();
  await row('Pois chiches').waitFor();
  await tab('Semaine').click();
  await p.getByRole('button', { name: /^Mercredi \d+ \S+, matin/ }).click();
  await p.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  await p.getByRole('button', { name: /^Mercredi \d+ \S+, matin : Sport/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: /^Enlever Sport/ }).click();
  await toastAction().click();
  await p.getByRole('dialog').getByRole('button', { name: /^Enlever Sport/ }).waitFor();
  await p.getByRole('button', { name: 'Fermer' }).click();
  log('« Annuler » : recette supprimée, repas retiré du menu (créneau et courses reviennent), séance enlevée');

  // 4. Réglages en rubriques, vibrations désactivables
  await p.getByRole('button', { name: 'Famille et réglages' }).click();
  const dlg = p.getByRole('dialog', { name: 'Famille et réglages' });
  const nav = dlg.getByRole('navigation', { name: 'Rubriques des réglages' });
  expect((await nav.getByRole('button').allInnerTexts()).join(',') === 'Famille,Courses,Apparence,Sauvegarde,Appli', 'cinq rubriques');
  await nav.getByRole('button', { name: 'Sauvegarde' }).click();
  await p.waitForFunction(() => document.activeElement?.id === 'reglages-sauvegarde');
  // Défilement doux : on attend qu'il soit fini.
  let t = await dlg.locator('#reglages-sauvegarde').boundingBox();
  for (let k = 0; k < 20; k++) {
    await p.waitForTimeout(150);
    const t2 = await dlg.locator('#reglages-sauvegarde').boundingBox();
    if (Math.abs(t2.y - t.y) < 1) break;
    t = t2;
  }
  const sheetBox = await dlg.boundingBox();
  expect(t.y >= sheetBox.y && t.y < sheetBox.y + 60, `rubrique en haut de la fenêtre (${t.y} / ${sheetBox.y})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/121-rubriques.png` });
  await nav.getByRole('button', { name: 'Apparence' }).click();
  await dlg.getByRole('checkbox', { name: /Petites vibrations/ }).uncheck();
  await dlg.getByRole('button', { name: 'Fermer' }).click();
  await tab('Courses').click();
  const before = (await p.evaluate(() => window.__vibrations)).length;
  await row('Pain').locator('.item-toggle').click();
  await p.waitForTimeout(200);
  expect((await p.evaluate(() => window.__vibrations)).length === before, 'plus de vibration');
  log('Réglages : cinq rubriques, un appui amène la rubrique en haut ; vibrations désactivables');

  // 5. Raccourci de l'icône « Ajouter aux courses »
  await p.goto(`${URL_APP}?onglet=courses&ajout=1`);
  await p.getByRole('heading', { name: 'Courses', level: 1 }).waitFor();
  await p.waitForFunction(() => document.activeElement?.id === 'new-item');
  expect(!(await p.evaluate(() => location.search)), 'adresse nettoyée');
  await p.goto(`${URL_APP}?onglet=semaine`);
  await p.getByRole('heading', { name: 'Ma semaine', level: 1 }).waitFor();
  const manifest = path.join(__dirname, '..', 'dist', 'manifest.webmanifest');
  if (fs.existsSync(manifest)) {
    const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    expect(m.shortcuts?.map((s) => s.name).join(',') === 'Ajouter aux courses,Ma semaine', 'raccourcis dans le manifeste');
  }
  log('Raccourcis de l’icône : « Ajouter aux courses » (champ prêt à écrire) et « Ma semaine »');

  // 6. Texte agrandi à 130 % : rien ne déborde de l'écran
  const scale = () =>
    p.evaluate(() => {
      document.querySelectorAll('body *').forEach((el) => {
        if (el.dataset.scaled) return;
        el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * 1.3}px`;
        el.dataset.scaled = '1';
      });
    });
  const overflow = () =>
    p.evaluate(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page ${document.documentElement.scrollWidth}px`);
      // Les rangées de filtres défilent sur le côté exprès : on ne les compte pas.
      const inScroller = (el) => {
        for (let a = el.parentElement; a; a = a.parentElement) {
          const o = getComputedStyle(a).overflowX;
          if ((o === 'auto' || o === 'scroll') && a.scrollWidth > a.clientWidth) return true;
        }
        return false;
      };
      document.querySelectorAll('button, .tab, .chip, .item-name, h1, .screen-title').forEach((el) => {
        if (inScroller(el)) return;
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > innerWidth + 1 || r.left < -1)) out.push(`${el.className || el.tagName} « ${el.textContent.trim().slice(0, 20)} » sort de l’écran`);
      });
      return out;
    });
  const problems = [];
  for (const t2 of ['Accueil', 'Recettes', 'Semaine', 'Courses', 'Activités']) {
    await tab(t2).click();
    await p.waitForTimeout(300);
    await scale();
    await p.waitForTimeout(100);
    problems.push(...(await overflow()).map((x) => `${t2} : ${x}`));
    if (SHOTS && t2 === 'Courses') await p.screenshot({ path: `${SHOTS}/122-texte-130.png` });
    await p.reload();
  }
  expect(problems.length === 0, `débordements à 130 % :\n  ${problems.join('\n  ')}`);
  log('Texte agrandi à 130 % : aucun débordement sur les cinq onglets');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 12 : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
