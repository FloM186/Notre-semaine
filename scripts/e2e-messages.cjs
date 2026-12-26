// Petit message (toast) : il ne masque jamais les champs ni les boutons d'une fenêtre ouverte.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-messages.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};
const stamp = Date.now();
const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const todayName = DAYS[new Date().getDay()];
const PHONES = [
  ['S21', { width: 360, height: 800 }],
  ['A37', { width: 412, height: 915 }],
];

// Éléments de la fenêtre ouverte (ou de la barre d'ajout) que le message recouvre.
const covered = (p, scope) =>
  p.evaluate((sel) => {
    const t = document.querySelector('.toast')?.getBoundingClientRect();
    if (!t) return ['pas de message'];
    const out = [];
    // Ce qui a défilé hors de la fenêtre n'est pas visible : on le découpe au cadre de la fenêtre.
    const box = document.querySelector(sel).getBoundingClientRect();
    document.querySelectorAll(`${sel} :is(button, input, select, textarea, a, h2)`).forEach((el) => {
      const e = el.getBoundingClientRect();
      const r = { left: e.left, right: e.right, top: Math.max(e.top, box.top), bottom: Math.min(e.bottom, box.bottom) };
      if (e.width === 0 || r.bottom <= r.top) return;
      if (r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top) {
        out.push(el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30) || el.tagName);
      }
    });
    return out;
  }, scope);

// Texte à 130 % : tailles relevées d'abord, appliquées ensuite (sinon 1,3 se multiplie d'un parent à l'autre).
const scale = (p) =>
  p.evaluate(() => {
    const all = [...document.querySelectorAll('body *')].map((el) => [el, parseFloat(getComputedStyle(el).fontSize)]);
    all.forEach(([el, size]) => (el.style.fontSize = `${size * 1.3}px`));
  });

// Position finale du message : on attend la fin de son animation.
const settled = (p) => p.evaluate(() => Promise.all(document.querySelector('.toast').getAnimations().map((a) => a.finished.catch(() => {}))).then(() => {}));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  for (const [name, viewport] of PHONES) {
    const p = await (
      await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' })
    ).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
    const toast = p.locator('.toast');

    await p.goto(URL_APP);
    await p.getByLabel('Compte de test (émulateur)').fill(`messages-${name}-${stamp}@test.fr`);
    await p.getByRole('button', { name: 'Connexion de test' }).click();
    await p.getByLabel('Votre prénom').fill('Papa');
    await p.getByRole('button', { name: 'Créer la famille' }).click();
    await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

    // 1. Deux tâches d'affilée : le message de la première ne cache pas le champ de la seconde
    await tab('Semaine').click();
    const openSlot = async (slot) => {
      await p.getByRole('button', { name: new RegExp(`^${todayName} \\d+ \\S+, ${slot}`) }).first().click();
      const sheet = p.getByRole('dialog');
      await sheet.getByRole('radio', { name: 'Tâche' }).click();
      return sheet;
    };
    let sheet = await openSlot('matin');
    await sheet.getByLabel('Intitulé de la tâche').fill('Arroser les plantes du balcon');
    await sheet.getByRole('button', { name: 'Ajouter la tâche' }).click();
    sheet = await openSlot('soir');
    await toast.waitFor();
    const hidden = await covered(p, '.sheet');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/msg-${name}-tache.png` });
    expect(hidden.length === 0, `${name} : le message masque ${hidden.join(', ')}`);
    const [tb, sb] = await Promise.all([toast.boundingBox(), sheet.boundingBox()]);
    expect(tb.y + tb.height <= sb.y, `${name} : le message chevauche la fenêtre (${Math.round(tb.y + tb.height)} > ${Math.round(sb.y)})`);
    await sheet.getByRole('button', { name: 'Fermer' }).click();
    log(`${name} : fenêtre ouverte, le message s’affiche au-dessus, rien n’est masqué`);

    // 2. Réglages : « Annuler » reste utilisable fenêtre ouverte ; un appui ferme le message
    await p.getByRole('button', { name: 'Famille et réglages' }).click();
    const dlg = p.getByRole('dialog', { name: 'Famille et réglages' });
    await dlg.getByLabel('Ajouter un enfant (profil sans compte)').fill('Zoé');
    await dlg.getByRole('button', { name: 'Ajouter le profil' }).click();
    await toast.getByText('Profil « Zoé » ajouté').waitFor();
    expect((await covered(p, '.sheet')).length === 0, `${name} : message sur la fenêtre des réglages`);
    await toast.click();
    await toast.waitFor({ state: 'detached' });
    await dlg.getByRole('button', { name: 'Supprimer ce profil' }).click();
    await toast.getByText('Profil « Zoé » supprimé').waitFor();
    await scale(p);
    await settled(p);
    const hidden130 = await covered(p, '.sheet');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/msg-${name}-reglages-130.png` });
    const [t130, s130] = await Promise.all([toast.boundingBox(), dlg.boundingBox()]);
    expect(t130.y + t130.height <= s130.y, `${name} 130 % : le message dépasse sur la fenêtre (${Math.round(t130.y + t130.height)} > ${Math.round(s130.y)})`);
    expect(hidden130.length === 0, `${name} 130 % : le message masque ${hidden130.join(', ')}`);
    await toast.getByRole('button', { name: 'Annuler' }).click();
    await dlg.getByRole('button', { name: 'Supprimer ce profil' }).waitFor();
    expect(await dlg.isVisible(), 'la fenêtre reste ouverte après « Annuler »');
    log(`${name} : réglages, « Annuler » fonctionne fenêtre ouverte, un appui ferme le message, rien de masqué même à 130 %`);
    await p.reload();
    await p.getByRole('heading', { level: 1 }).first().waitFor();

    // 3. Sans fenêtre : le message reste en bas, au-dessus des onglets
    await tab('Courses').click();
    await p.locator('#new-item').fill('Farine');
    await p.locator('#new-item').press('Enter');
    await p.locator('.item-name', { hasText: /^Farine/ }).waitFor();
    await p.getByRole('button', { name: /^Modifier Farine/ }).click();
    const item = p.getByRole('dialog', { name: 'Modifier l’article' });
    await item.getByRole('button', { name: 'Supprimer de la liste' }).click();
    await toast.getByText('Farine retiré de la liste').waitFor();
    const [tb2, nav] = await Promise.all([toast.boundingBox(), p.getByRole('navigation', { name: 'Sections' }).boundingBox()]);
    expect(tb2.y > viewport.height / 2 && tb2.y + tb2.height <= nav.y, `${name} : message en bas, au-dessus des onglets`);
    log(`${name} : sans fenêtre ouverte, le message reste en bas au-dessus des onglets`);
    await p.context().close();
  }

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
