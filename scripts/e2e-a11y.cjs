// Contrôle automatique d'accessibilité (axe-core, règles WCAG 2.1 A et AA) :
// chaque écran, les fenêtres principales, tous les thèmes en clair et en sombre.
// Prérequis : `npm run emulators` et `VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npm run dev`.
// Usage : node scripts/e2e-a11y.cjs [url]
const { chromium } = require('playwright');
const path = require('path');

const URL_APP = process.argv[2] || 'http://127.0.0.1:5173/';
const AXE = require.resolve('axe-core/axe.min.js', { paths: [path.join(__dirname, '..')] });
const phone = { viewport: { width: 360, height: 720 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR', reducedMotion: 'reduce' };
const stamp = Date.now();
const found = new Map();
let audits = 0;

async function audit(page, where) {
  await page.waitForTimeout(250);
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(() =>
    window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] }),
  );
  audits++;
  for (const v of res.violations) {
    for (const n of v.nodes) {
      const key = `${v.id} | ${n.target.join(' ')}`;
      if (!found.has(key)) found.set(key, { rule: v.id, impact: v.impact, help: v.help, target: n.target.join(' '), summary: n.failureSummary, where: [] });
      found.get(key).where.push(where);
    }
  }
}

(async () => {
  const browser = await chromium.launch();
  const p = await (await browser.newContext(phone)).newPage();
  const tab = (n) => p.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${n}`) });

  await p.goto(URL_APP);
  await p.getByRole('button', { name: 'Connexion de test' }).waitFor();
  await audit(p, 'connexion');

  // Accès réservé
  const q = await (await browser.newContext(phone)).newPage();
  await q.goto(URL_APP);
  await q.getByLabel('Compte de test (émulateur)').fill(`a11y-intrus-${stamp}@test.fr`);
  await q.getByRole('checkbox', { name: 'Ajouter à la liste d’accès' }).uncheck();
  await q.getByRole('button', { name: 'Connexion de test' }).click();
  await q.getByRole('heading', { name: 'Accès réservé' }).waitFor();
  await audit(q, 'accès réservé');

  await p.getByLabel('Compte de test (émulateur)').fill(`a11y-${stamp}@test.fr`);
  await p.getByRole('button', { name: 'Connexion de test' }).click();
  await p.getByLabel('Votre prénom').fill('Papa');
  await audit(p, 'création de la famille');
  await p.getByRole('button', { name: 'Créer la famille' }).click();
  await p.getByRole('heading', { name: 'Recettes', level: 1 }).waitFor();

  // Un peu de contenu partout
  await p.locator('.tile', { hasText: 'Curry de pois chiches' }).getByRole('button', { name: /Voir la recette/ }).click();
  await audit(p, 'fiche recette');
  await p.getByRole('dialog').getByRole('button', { name: /^Ajouter au menu/ }).click();
  await tab('Semaine').click();
  await p.getByRole('button', { name: /^Lundi \d+ \S+, matin/ }).click();
  await audit(p, 'créneau');
  await p.getByRole('dialog').getByRole('radio', { name: 'Sport' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Ajouter « Sport »' }).click();
  await p.getByRole('button', { name: /^Lundi \d+ \S+, matin : Sport · Papa/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'À faire' }).click();
  await p.getByRole('button', { name: 'Fermer', exact: true }).click();
  await tab('Courses').click();
  await p.locator('#new-item').fill('Lait');
  await p.locator('#new-item').press('Enter');
  await p.locator('.item-toggle').first().click();
  await p.locator('.toast.quiet').waitFor();
  await audit(p, 'courses, article coché');
  await p.getByRole('button', { name: /^Modifier / }).first().click();
  await audit(p, 'modifier un article');
  await p.getByRole('button', { name: 'Fermer', exact: true }).click();
  await p.getByRole('button', { name: 'Famille et réglages' }).click();
  await audit(p, 'réglages');
  await p.getByRole('button', { name: 'Fermer', exact: true }).click();

  // Tous les écrans, tous les thèmes, en clair et en sombre
  const themes = ['classique', 'hiver', 'printemps', 'paques', 'ete', 'halloween', 'noel'];
  for (const theme of themes) {
    for (const mode of ['light', 'dark']) {
      await p.evaluate(
        ([t, m]) => {
          if (t === 'classique') delete document.documentElement.dataset.ambiance;
          else document.documentElement.dataset.ambiance = t;
          document.documentElement.dataset.theme = m;
        },
        [theme, mode],
      );
      for (const t of ['Accueil', 'Recettes', 'Semaine', 'Courses', 'Activités']) {
        await tab(t).click();
        await audit(p, `${t} · ${theme} · ${mode === 'light' ? 'clair' : 'sombre'}`);
      }
    }
  }

  await browser.close();
  const list = [...found.values()].sort((a, b) => a.rule.localeCompare(b.rule));
  console.log(`${audits} contrôles, ${list.length} problème(s) distinct(s).`);
  for (const v of list) {
    console.log(`\n[${v.impact}] ${v.rule} — ${v.help}\n  élément : ${v.target}\n  ${v.summary.replace(/\n/g, '\n  ')}\n  vu dans : ${[...new Set(v.where)].slice(0, 6).join(' ; ')}${v.where.length > 6 ? ` (+${v.where.length - 6})` : ''}`);
  }
  process.exit(list.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
