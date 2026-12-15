// Génère les icônes PNG de la PWA à partir de public/icons/favicon.svg (nécessite Playwright).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const dir = path.join(__dirname, '..', 'public', 'icons');
  const svg = fs.readFileSync(path.join(dir, 'favicon.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [
    ['icon-192.png', 192, 0, 112],
    ['icon-512.png', 512, 0, 112],
    ['apple-touch-icon.png', 180, 0, 0],
    ['maskable-512.png', 512, 0.12, 0],
  ];
  for (const [name, size, pad, rx] of shots) {
    const inner = Math.round(size * (1 - 2 * pad));
    const svgSized = svg.replace('rx="112"', `rx="${rx}"`);
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<html><body style="margin:0;background:#B5532F;display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">` +
        `<div style="width:${inner}px;height:${inner}px">${svgSized.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`,
    );
    await page.screenshot({ path: path.join(dir, name), omitBackground: rx > 0 });
    console.log('ok', name);
  }
  await browser.close();
})();
