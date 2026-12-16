// Lot 7a : thèmes Noël et Hiver (palette, guirlande, neige, sons, choix mémorisé sur le téléphone).
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true npm run dev`.
// Usage : node scripts/e2e-lot7a.cjs [url] [dossier-captures]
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

// Compte les notes jouées sans sortie audio réelle.
const stubAudio = () => {
  window.__notes = 0;
  window.__samples = 0;
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    // Sons enregistrés (grelots de Noël) : comptés à part.
    createBufferSource() {
      const src = super.createBufferSource();
      const start = src.start.bind(src);
      src.start = (...args) => {
        if (src.buffer && src.buffer.duration > 0.5) window.__samples++;
        return start(...args);
      };
      return src;
    }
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

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(phone);
  await ctx.addInitScript(stubAudio);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });
  const state = () =>
    p.evaluate(() => ({
      amb: document.documentElement.dataset.ambiance || 'classique',
      bg: getComputedStyle(document.body).backgroundColor,
      snow: !!document.querySelector('canvas.fx'),
      garland: !!document.querySelector('.garland .bulb'),
      flakes: !!document.querySelector('.garland.flakes'),
      bar: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content).join(','),
    }));
  const notes = () => p.evaluate(() => window.__notes);

  await p.goto(URL_APP);
  await p.getByLabel('Compte de test (émulateur)').fill(`lot7a-${Date.now()}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // 1. Classique par défaut : aucun décor
  let s = await state();
  expect(s.amb === 'classique' && !s.snow && !s.garland, `classique par défaut ${JSON.stringify(s)}`);
  log('Thème Classique par défaut, sans décor');

  // 2. Noël : palette, guirlande, neige
  await p.getByRole('button', { name: 'Famille et réglages' }).click();
  await p.getByRole('radio', { name: 'Noël' }).click();
  await p.getByRole('checkbox', { name: /Décor animé/ }).waitFor();
  s = await state();
  expect(s.amb === 'noel' && s.bg === 'rgb(246, 240, 230)' && s.snow && s.garland, `Noël ${JSON.stringify(s)}`);
  expect(s.bar.includes('#F6F0E6'), `barre système Noël ${s.bar}`);
  log('Noël : palette, guirlande et neige actives');

  // 3. Sons : coupés par défaut, l'activation joue un aperçu
  expect(!(await p.getByRole('checkbox', { name: /Petits sons/ }).isChecked()), 'sons coupés par défaut');
  let n0 = await notes();
  await p.getByRole('checkbox', { name: /Petits sons/ }).check();
  await p.waitForTimeout(200);
  expect((await notes()) > n0, 'aperçu joué à l’activation');
  log('Petits sons : coupés par défaut, aperçu à l’activation');

  // 4. Décor animé désactivable (la guirlande reste, la neige part)
  await p.getByRole('checkbox', { name: /Décor animé/ }).uncheck();
  s = await state();
  expect(!s.snow && s.garland, `décor coupé ${JSON.stringify(s)}`);
  await p.getByRole('checkbox', { name: /Décor animé/ }).check();
  expect((await state()).snow, 'neige revenue');
  log('Décor animé : la neige se coupe et revient');
  await p.getByRole('button', { name: 'Fermer' }).click();
  const later = p.getByRole('button', { name: 'Plus tard' });
  if (await later.isVisible().catch(() => false)) await later.click();

  // 5. Cocher un article joue les grelots, décocher ne joue rien
  await p.getByRole('button', { name: /^Ajouter au menu : .*Pâtes bolognaise/ }).click();
  await tab('Courses').click();
  await p.getByRole('button', { name: /^Oignon/ }).waitFor();
  // Les grelots enregistrés sont chargés dès que les sons de Noël sont actifs.
  await p.waitForFunction(() => performance.getEntriesByType('resource').some((e) => e.name.includes('grelots')));
  await p.waitForTimeout(400);
  const samples = () => p.evaluate(() => window.__samples);
  n0 = await notes();
  let s0 = await samples();
  await p.getByRole('button', { name: /^Oignon/ }).click();
  await p.waitForTimeout(200);
  expect((await samples()) - s0 === 1 && (await notes()) === n0, `grelots enregistrés à la coche, rien d’autre (${(await samples()) - s0} grelots, ${(await notes()) - n0} notes)`);
  s0 = await samples();
  await p.getByRole('button', { name: /^Oignon/ }).click();
  await p.waitForTimeout(200);
  expect((await samples()) - s0 === 1 && (await notes()) === n0, 'décocher : les grelots une seule fois');
  log('Courses : grelots enregistrés (« cling cling cling ») à la coche et au décochage, une seule fois');

  // 6. Mémorisé après rechargement, sans flash (attribut posé avant React)
  await p.reload();
  expect((await p.evaluate(() => document.documentElement.dataset.ambiance)) === 'noel', 'ambiance posée dès le HTML');
  await p.getByRole('heading', { level: 1 }).waitFor();
  s = await state();
  expect(s.amb === 'noel' && s.garland && s.snow, `après rechargement ${JSON.stringify(s)}`);
  log('Choix mémorisé après rechargement');

  // 7. Hiver en sombre : palette, neige, pas de guirlande
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.getByRole('button', { name: 'Famille et réglages' }).click();
  await p.getByRole('radio', { name: 'Hiver' }).click();
  s = await state();
  expect(s.amb === 'hiver' && s.bg === 'rgb(15, 23, 32)' && s.snow && !s.garland && s.flakes, `Hiver sombre ${JSON.stringify(s)}`);
  await p.getByRole('button', { name: 'Fermer' }).click();
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.screenshot({ path: `${SHOTS}/70-hiver-sombre.png` });
  }
  log('Hiver sombre : palette, neige, flocons suspendus, sans guirlande');

  // 8. Retour en Classique : plus de décor ni de son
  await p.getByRole('button', { name: 'Famille et réglages' }).click();
  await p.getByRole('radio', { name: 'Classique' }).click();
  expect(!(await p.getByRole('checkbox', { name: /Petits sons/ }).isVisible().catch(() => false)), 'options masquées en Classique');
  s = await state();
  expect(s.amb === 'classique' && !s.snow && !s.garland, `retour classique ${JSON.stringify(s)}`);
  await p.getByRole('button', { name: 'Fermer' }).click();
  n0 = await notes();
  await p.getByRole('button', { name: /^Oignon/ }).click();
  await p.waitForTimeout(200);
  expect((await notes()) === n0, 'aucun son en Classique');
  log('Classique : décor retiré, aucun son');
  await ctx.close();

  // 9. Animations réduites : pas de neige
  const still = await browser.newContext({ ...phone, reducedMotion: 'reduce' });
  await still.addInitScript(() => localStorage.setItem('ambiance', 'noel'));
  const q = await still.newPage();
  q.on('pageerror', (e) => errors.push(e.message));
  await q.goto(URL_APP);
  await q.getByLabel('Compte de test (émulateur)').fill(`lot7a-calme-${Date.now()}@test.fr`);
  await q.getByRole('button', { name: 'Connexion de test' }).click();
  await q.getByLabel('Votre prénom').fill('Maman');
  await q.getByRole('button', { name: 'Créer la famille' }).click();
  await q.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();
  const r = await q.evaluate(() => ({ amb: document.documentElement.dataset.ambiance, snow: !!document.querySelector('canvas.fx'), garland: !!document.querySelector('.garland .bulb') }));
  expect(r.amb === 'noel' && !r.snow && r.garland, `animations réduites ${JSON.stringify(r)}`);
  log('« Réduire les animations » du téléphone : guirlande fixe, pas de neige');
  await still.close();

  expect(errors.length === 0, `erreurs JS : ${errors.join(' | ')}`);
  log('Aucune erreur JavaScript');
  await browser.close();
  console.log('\nLot 7a : tous les contrôles sont passés.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
