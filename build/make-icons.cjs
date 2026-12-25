// Draws every icon and splash image (web, Android, iOS) from the flower logo. Run: node build/make-icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const PETAL = 'M0 -13 C14 -22 13 -41 0 -48 C-13 -41 -14 -22 0 -13Z';
const flower = (size, width, ring) => `<g transform="translate(${size / 2} ${size / 2}) scale(${width / 96})">
${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45})" d="${PETAL}" fill="${i % 2 ? '#EE7C9D' : '#D42E63'}"/>`).join('')}
<path d="M0 -16 a16 16 0 1 1 -7.5 30.1 L-15.5 17 L-13.5 8.7 A16 16 0 0 1 0 -16Z" fill="#F0B323" stroke="${ring}" stroke-width="3" paint-order="stroke"/>
<g fill="#16204A"><circle cx="-6.5" r="2"/><circle r="2"/><circle cx="6.5" r="2"/></g></g>`;
/** w = share of the picture filled by the flower; shape: 'full' | 'tile' | 'round' | 'none' */
const icon = (size, w, shape, bg = '#16204A') => {
  const back = { full: `<rect width="${size}" height="${size}" fill="${bg}"/>`, tile: `<rect width="${size}" height="${size}" rx="${size * 0.24}" fill="${bg}"/>`,
    round: `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${bg}"/>`, none: '' }[shape];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${back}${w ? flower(size, size * w, bg) : ''}</svg>`;
};
const splash = (w, h) => {
  const f = Math.min(w, h) * 0.34;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#F2F6F7"/><g transform="translate(${(w - f) / 2} ${(h - f) / 2})">${flower(f, f, '#F2F6F7')}</g></svg>`;
};
const jobs = [
  ['public/icons/icon-192.png', icon(192, 0.8, 'tile')],
  ['public/icons/icon-512.png', icon(512, 0.8, 'tile')],
  ['public/icons/icon-maskable-512.png', icon(512, 0.66, 'full')],
  ['public/icons/apple-touch-icon.png', icon(180, 0.78, 'full')],
  ['ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', icon(1024, 0.78, 'full'), true],
];
const pngSize = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
// Android and iOS pictures keep the sizes they already have.
for (const f of [...walk('android/app/src/main/res'), ...walk('ios/App/App/Assets.xcassets/Splash.imageset')].filter((x) => x.endsWith('.png'))) {
  const [w, h] = pngSize(f);
  const name = path.basename(f);
  if (name === 'ic_launcher.png') jobs.push([f, icon(w, 0.8, 'tile')]);
  else if (name === 'ic_launcher_round.png') jobs.push([f, icon(w, 0.74, 'round')]);
  else if (name === 'ic_launcher_foreground.png') jobs.push([f, icon(w, 0.72, 'none')]);
  else if (name === 'ic_launcher_background.png') jobs.push([f, icon(w, 0, 'full')]);
  else jobs.push([f, splash(w, h), true]);
}
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [file, svg, opaque] of jobs) {
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/).map(Number);
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg', '<svg style="display:block"')}</body></html>`);
    await p.screenshot({ path: file, omitBackground: !opaque });
  }
  fs.writeFileSync('public/icons/favicon.svg', icon(96, 0.84, 'tile'));
  await b.close();
  console.log(`${jobs.length + 1} pictures written`);
})();
