// Lot 7b : thèmes Printemps, Pâques, Été, Halloween ; décors des coins ; sons par thème et son de bouton.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot7b.cjs [url] [dossier-captures]
const { chromium } = require('playwright');
const fs = require('fs');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const SHOTS = process.argv[3] || '';
let step = 0;
const log = (m) => console.log(`✔ ${++step}. ${m}`);
const expect = (c, m) => {
  if (!c) throw new Error(`ÉCHEC : ${m}`);
};
const phone = { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', colorScheme: 'light' };

// Compte les oscillateurs démarrés (une note = un ou plusieurs oscillateurs), sans sortie audio réelle.
const stubAudio = () => {
  window.__notes = 0;
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    createOscillator() {
      const o = super.createOscillator();
      const start = o.start.bind(o);
      o.start = (...args) => {
        window.__notes++;
        return start(...args);
      };
      return o;
    }
  };
};

const THEMES = [
  { id: 'printemps', label: 'Printemps', fx: 'petals', fxLabel: 'pétales', top: '.garland.vine', light: 'rgb(242, 245, 236)', dark: 'rgb(21, 27, 20)', bar: '#F2F5EC', check: 2, tap: 1 },
  { id: 'paques', label: 'Pâques', fx: 'confetti', fxLabel: 'confettis', top: '.garland.bunting', light: 'rgb(248, 244, 232)', dark: 'rgb(26, 23, 36)', bar: '#F8F4E8', check: 2, tap: 2 },
  { id: 'ete', label: 'Été', fx: 'sparkles', fxLabel: 'reflets', top: null, light: 'rgb(246, 241, 229)', dark: 'rgb(14, 27, 32)', bar: '#F6F1E5', check: 1, tap: 1 },
  { id: 'halloween', label: 'Halloween', fx: 'leaves', fxLabel: 'feuilles', top: '.bulb.pumpkin', light: 'rgb(246, 238, 228)', dark: 'rgb(23, 18, 31)', bar: '#F6EEE4', check: 2, tap: 2 },
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(phone);
  await ctx.addInitScript(stubAudio);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const notes = () => p.evaluate(() => window.__notes);
  const state = (top) =>
    p.evaluate((top) => ({
      amb: document.documentElement.dataset.ambiance || 'classique',
      bg: getComputedStyle(document.body).backgroundColor,
      fx: document.querySelector('canvas.fx')?.dataset.fx || null,
      corners: document.querySelectorAll('.tab-decor svg.corner').length,
      top: top ? !!document.querySelector(top) : null,
      bar: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content).join(','),
    }), top);
  const openSettings = () => p.getByRole('button', { name: 'Famille et réglages' }).click();
  const closeSettings = () => p.getByRole('button', { name: 'Fermer' }).click();

  await p.goto(URL_APP);
  await p.getByLabel('Compte de test (émulateur)').fill(`lot7b-${Date.now()}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  const later = p.getByRole('button', { name: 'Plus tard' });
  if (await later.isVisible().catch(() => false)) await later.click();

  // 1. Sept thèmes proposés, dans l'ordre de l'année
  await openSettings();
  const names = await p.getByRole('radiogroup', { name: 'Thème' }).getByRole('radio').allInnerTexts();
  expect(names.map((n) => n.trim()).join(',') === 'Classique,Hiver,Printemps,Pâques,Été,Halloween,Noël', `thèmes : ${names}`);
  log(`Thèmes proposés : ${names.map((n) => n.trim()).join(', ')}`);

  // 2. Chaque nouveau thème en clair : palette, décor du haut, coins, décor animé, barre système
  for (const t of THEMES) {
    await p.getByRole('radio', { name: t.label }).click();
    await p.getByRole('checkbox', { name: new RegExp(`Décor animé \\(${t.fxLabel}`) }).waitFor();
    const s = await state(t.top);
    expect(s.amb === t.id && s.bg === t.light && s.fx === t.fx && s.corners === 2 && s.top !== false && s.bar.includes(t.bar), `${t.label} clair ${JSON.stringify(s)}`);
  }
  log('Printemps, Pâques, Été, Halloween en clair : palette, décors, animation, barre système');

  // 3. Sons : coche et petit son de bouton propres à chaque thème, jamais les deux à la fois
  await p.getByRole('checkbox', { name: /Petits sons/ }).check();
  expect(await p.getByRole('checkbox', { name: /son léger à chaque bouton/ }).isChecked(), 'son de bouton actif par défaut');
  await closeSettings();
  await p.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).click();
  await tab('Courses').click();
  const item = p.getByRole('button', { name: /^Oignon/ });
  await item.waitFor();
  for (const t of THEMES) {
    await p.evaluate((id) => localStorage.setItem('ambiance', id), t.id);
    await p.reload();
    await item.waitFor();
    let n0 = await notes();
    await item.click();
    await p.waitForTimeout(150);
    const checkNotes = (await notes()) - n0;
    n0 = await notes();
    await item.click();
    await p.waitForTimeout(150);
    const tapNotes = (await notes()) - n0;
    expect(checkNotes === t.check && tapNotes === t.tap, `${t.label} : coche ${checkNotes} (attendu ${t.check}), bouton ${tapNotes} (attendu ${t.tap})`);
  }
  log('Chaque thème a sa coche et son petit son de bouton, sans doublon');

  // 4. Le son de bouton se coupe à part
  await openSettings();
  await p.getByRole('checkbox', { name: /son léger à chaque bouton/ }).uncheck();
  await closeSettings();
  let n0 = await notes();
  await tab('Semaine').click();
  await tab('Courses').click();
  await p.waitForTimeout(150);
  expect((await notes()) === n0, 'plus de son de bouton');
  await item.click();
  await p.waitForTimeout(150);
  expect((await notes()) - n0 === 2, 'la coche sonne toujours');
  log('Son de bouton désactivable, la coche reste sonore');

  // 5. Sombre : chaque palette suit le téléphone
  await p.emulateMedia({ colorScheme: 'dark' });
  for (const t of THEMES) {
    await p.evaluate((id) => localStorage.setItem('ambiance', id), t.id);
    await p.reload();
    await item.waitFor();
    // Sur les courses, pas de décor au-dessus des onglets : il cacherait la dernière ligne.
    const s = await state(t.top);
    expect(s.amb === t.id && s.bg === t.dark && s.fx === t.fx && s.corners === 0, `${t.label} sombre ${JSON.stringify(s)}`);
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await p.screenshot({ path: `${SHOTS}/71-${t.id}-sombre.png` });
    }
  }
  log('Les quatre thèmes en sombre');

  // 6. Valeur inconnue en mémoire : retour sûr au Classique
  await p.evaluate(() => localStorage.setItem('ambiance', 'inconnu'));
  await p.reload();
  await item.waitFor();
  const s = await state(null);
  expect(s.amb === 'classique' && !s.fx && s.corners === 0, `valeur inconnue ${JSON.stringify(s)}`);
  log('Valeur inconnue : thème Classique, sans décor');

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 7b : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
