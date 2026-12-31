/**
 * Génère les icônes de l'app (assets/) et l'icône du store (docs/store/) à partir de Pépin (src/art/pepin.ts).
 * Usage : node scripts/generate-icons.js  (nécessite Playwright et Chromium installés).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const ASSETS = path.join(__dirname, '..', 'assets');
const STORE = path.join(__dirname, '..', 'docs', 'store');
const GREEN = '#12784A';

/** Charge un module de src/art, sans dépendance à Metro. */
function art(name) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src', 'art', `${name}.ts`), 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', code)(mod, mod.exports, (p) => art(p.replace('./', '')));
  return mod.exports;
}
const inner = (shapes) => art('shapes').artSvg(shapes, '0 0 1 1').replace(/^<svg[^>]*>|<\/svg>$/g, '');
const pepin = art('pepin').pepinShapes('sourire', '#CDEFD8');
// Silhouette d'une couleur : corps, queue, feuille et ficelle pleins ; yeux et sourire évidés.
const body = pepin.slice(0, 2).concat(pepin.slice(5, 7));
const face = pepin.slice(-3);
const paint = (shapes, c, extra = 0) => inner(shapes.map((s) => ({ ...s, c, w: s.w ? s.w + extra : undefined })));
const SILHOUETTE = `<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="124">${paint(body, '#fff', 1.6)}${paint(face, '#000', 1)}</mask></defs><rect width="120" height="124" fill="#fff" mask="url(#m)"/>`;

// part : place de Pépin dans la largeur.
function svg({ size, bg, radius = 0, part, mono }) {
  const k = (size * part) / 108;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${bg ? `<rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/>` : ''}
    ${part ? `<g transform="translate(${size / 2} ${size / 2}) scale(${k}) translate(-60 -65)">${mono ? SILHOUETTE : inner(pepin)}</g>` : ''}</svg>`;
}
const jobs = [
  // Icône iOS / générale : carré plein (le système arrondit les coins).
  { file: `${ASSETS}/icon.png`, size: 1024, bg: GREEN, part: 0.7 },
  { file: `${STORE}/icone-512.png`, size: 512, bg: GREEN, part: 0.7 },
  // Android adaptatif : premier plan dans la zone sûre (≈ 66 % du centre), fond uni.
  { file: `${ASSETS}/android-icon-foreground.png`, size: 1024, part: 0.52 },
  { file: `${ASSETS}/android-icon-background.png`, size: 1024, bg: GREEN, part: 0 },
  { file: `${ASSETS}/android-icon-monochrome.png`, size: 1024, part: 0.52, mono: true },
  // Écran de démarrage : tuile verte arrondie, fond transparent.
  { file: `${ASSETS}/splash-icon.png`, size: 1024, bg: GREEN, radius: 230, part: 0.7 },
  { file: `${ASSETS}/favicon.png`, size: 48, bg: GREEN, radius: 11, part: 0.84 },
  // Petite icône de notification Android : silhouette blanche sur transparent.
  { file: `${ASSETS}/notification-icon.png`, size: 96, part: 0.94, mono: true },
];
(async () => {
  fs.mkdirSync(STORE, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const j of jobs) {
    await p.setViewportSize({ width: j.size, height: j.size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg(j)}</body></html>`);
    await p.screenshot({ path: j.file, omitBackground: !j.bg || !!j.radius, clip: { x: 0, y: 0, width: j.size, height: j.size } });
    console.log('ok', path.basename(j.file));
  }
  await b.close();
})();
