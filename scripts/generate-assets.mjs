// Generates ORIGINAL illustrative sample images (procedural art, not photographs) for the offline demo.
// Run: node scripts/generate-assets.mjs
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/web/public');
let s = 7;
const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const r = (a, b) => a + rnd() * (b - a);
const W = 960,
  H = 640;

const wrap = (
  inner,
  bg1,
  bg2,
  label,
) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>
<radialGradient id="v" cx="50%" cy="55%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".35"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#g)"/>${inner}<rect width="${W}" height="${H}" fill="url(#v)"/>
<text x="16" y="${H - 14}" font-family="Arial" font-size="15" fill="#fff" fill-opacity=".8">${label}</text></svg>`;

// a heap: elliptical mound filled with many strokes
function pile({ colors, n, len, width, curve = 1, heapW = 640, heapH = 300, round = false }) {
  let out = `<ellipse cx="${W / 2}" cy="${H - 150}" rx="${heapW / 2 + 40}" ry="34" fill="#000" fill-opacity=".25"/>`;
  for (let i = 0; i < n; i++) {
    const t = rnd();
    const x = W / 2 + (rnd() - 0.5) * heapW * (1 - 0.0);
    const rel = Math.abs(x - W / 2) / (heapW / 2);
    const top = H - 150 - heapH * Math.sqrt(Math.max(0, 1 - rel * rel));
    const y = top + rnd() * (H - 150 - top) * 1.0;
    const c = colors[Math.floor(rnd() * colors.length)];
    if (round)
      out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${r(len * 0.5, len)}" ry="${r(width * 0.6, width)}" transform="rotate(${r(0, 180).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})" fill="${c}" fill-opacity="${r(0.6, 1).toFixed(2)}"/>`;
    else {
      const a = r(-0.9, 0.9) + (t > 0.5 ? 0 : Math.PI / 2.6);
      const l = r(len * 0.5, len);
      const x2 = x + Math.cos(a) * l,
        y2 = y + Math.sin(a) * l * 0.5;
      out += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${(x + (x2 - x) / 2 + r(-8, 8) * curve).toFixed(1)} ${(y + (y2 - y) / 2 + r(-8, 8) * curve).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${c}" stroke-width="${r(width * 0.6, width).toFixed(1)}" fill="none" stroke-linecap="round" stroke-opacity="${r(0.7, 1).toFixed(2)}"/>`;
    }
  }
  return out;
}
// 1 m reference rod beside the pile (used by samples that carry a reference object)
const rod = `<g><rect x="70" y="${H - 160}" width="12" height="150" fill="#d94b3d" stroke="#fff" stroke-width="2"/><text x="52" y="${H - 168}" font-family="Arial" font-size="14" fill="#fff">1 m rod</text></g>`;

const samples = {
  wheat_straw: {
    bg: ['#9bc4d9', '#c7a35a'],
    inner: () =>
      pile({ colors: ['#e2bf5e', '#d4a843', '#efd27f', '#c79a3a'], n: 2600, len: 70, width: 3 }) + rod,
  },
  rice_straw: {
    bg: ['#a9c6c9', '#9b8f5a'],
    inner: () =>
      pile({ colors: ['#cdbf7a', '#b5a55f', '#d9cf92', '#8c8350'], n: 2400, len: 90, width: 3.2, curve: 2 }),
  },
  mustard_stalks: {
    bg: ['#9db9c8', '#8a6c46'],
    inner: () =>
      pile({ colors: ['#8b5e3c', '#a67549', '#6f4a2e', '#b78a5a'], n: 900, len: 120, width: 6 }) + rod,
  },
  cotton_stalks: {
    bg: ['#aab9c0', '#7a6a55'],
    inner: () => pile({ colors: ['#7b5a3a', '#947150', '#5e4630', '#e8e3d6'], n: 800, len: 110, width: 6.5 }),
  },
  sugarcane_bagasse: {
    bg: ['#b9c7c0', '#8a7a52'],
    inner: () => pile({ colors: ['#c9b27a', '#b09a63', '#d8c48e'], n: 2200, len: 50, width: 4 }),
  },
  maize_residue: {
    bg: ['#a4c3d1', '#8f8b52'],
    inner: () => pile({ colors: ['#c1b05f', '#a89a4d', '#d6c777', '#8b7b3d'], n: 1500, len: 100, width: 5 }),
  },
  groundnut_shells: {
    bg: ['#b8c2c6', '#7d6a4e'],
    inner: () => pile({ colors: ['#c9a574', '#b58d5b', '#d8b988'], n: 2500, len: 16, width: 8, round: true }),
  },
  rice_husk: {
    bg: ['#b5c4c0', '#8c7a55'],
    inner: () =>
      pile({ colors: ['#d9c58a', '#c8b273', '#e6d7a3'], n: 4200, len: 9, width: 3.5, round: true }),
  },
  sawdust: {
    bg: ['#c6ced1', '#8f7658'],
    inner: () => pile({ colors: ['#d3b185', '#c29d6d', '#e0c39b'], n: 5500, len: 5, width: 3, round: true }),
  },
  mixed_biomass: {
    bg: ['#a9c2c9', '#82724f'],
    inner: () => pile({ colors: ['#cfae62', '#8b6a44', '#b9a56c', '#6f553a'], n: 1800, len: 80, width: 4.5 }),
  },
  unclear: {
    bg: ['#3d4a44', '#262c28'],
    inner: () => pile({ colors: ['#6b6a52', '#55513f'], n: 700, len: 60, width: 5 }),
    blur: 14,
  },
  unsupported: {
    bg: ['#b5c2cf', '#6c7a82'],
    inner: () =>
      Array.from(
        { length: 70 },
        () =>
          `<polygon points="${[0, 1, 2, 3].map(() => `${r(120, 840).toFixed(0)},${r(280, 560).toFixed(0)}`).join(' ')}" fill="${['#3b82c4', '#e9e9e9', '#d1493f', '#2e9e6b', '#f2c230'][Math.floor(rnd() * 5)]}" fill-opacity=".85"/>`,
      ).join(''),
  },
};

for (const [name, d] of Object.entries(samples)) {
  s = 11 + name.length * 7919;
  let img = sharp(
    Buffer.from(wrap(d.inner(), d.bg[0], d.bg[1], 'Illustrative sample (not a real photograph)')),
  );
  if (d.blur) img = img.blur(d.blur);
  await img.png({ compressionLevel: 9 }).toFile(path.join(root, 'samples', `${name}.png`));
}

// product illustrations
const prod = (kind) => {
  s = 99 + kind.length;
  let inner = '';
  if (kind === 'pellet')
    for (let i = 0; i < 1600; i++) {
      const x = r(60, 900),
        y = r(180, 600);
      inner += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${r(22, 34).toFixed(0)}" height="9" rx="4" transform="rotate(${r(0, 180).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})" fill="${['#7a5230', '#8b5e3c', '#6a4527', '#9a6d45'][Math.floor(rnd() * 4)]}"/>`;
    }
  if (kind === 'briquette')
    for (let row = 0; row < 5; row++)
      for (let c = 0; c < 8; c++) {
        const x = 90 + c * 105 + (row % 2) * 50,
          y = 190 + row * 80;
        inner += `<polygon points="${x},${y + 20} ${x + 40},${y} ${x + 85},${y + 20} ${x + 85},${y + 60} ${x + 40},${y + 78} ${x},${y + 60}" fill="${['#6b4a2e', '#7d5836', '#5a3d25'][(row + c) % 3]}" stroke="#2f2113" stroke-width="2"/><circle cx="${x + 42}" cy="${y + 40}" r="8" fill="#2f2113"/>`;
      }
  if (kind === 'raw')
    return pile({ colors: ['#d4b24f', '#c19a3b', '#e6c96f'], n: 2000, len: 70, width: 3.4 });
  if (kind === 'cbg')
    inner = `<rect x="120" y="330" width="720" height="26" rx="13" fill="#9db0ab"/><g fill="#2a8c5f">${[0, 1, 2].map((i) => `<rect x="${220 + i * 220}" y="170" width="120" height="270" rx="55"/><rect x="${260 + i * 220}" y="140" width="40" height="40" rx="8" fill="#174A36"/>`).join('')}</g><text x="480" y="520" text-anchor="middle" font-family="Arial" font-weight="700" font-size="64" fill="#174A36">CBG</text>`;
  return inner;
};
for (const k of ['pellet', 'briquette', 'raw', 'cbg']) {
  const dark = k === 'cbg' ? ['#e7f0e8', '#cfe3d4'] : ['#d9c9a8', '#8a6c46'];
  await sharp(Buffer.from(wrap(prod(k), dark[0], dark[1], 'Illustrative product image')))
    .png({ compressionLevel: 9 })
    .toFile(path.join(root, 'products', `${k}.png`));
}

// hero: stylised field at sunrise
s = 5;
let hero = `<circle cx="720" cy="230" r="90" fill="#fbe7a1" fill-opacity=".9"/>`;
for (let i = 0; i < 1400; i++) {
  const x = r(0, W),
    y = r(330, H),
    l = r(40, 110);
  hero += `<path d="M${x.toFixed(0)} ${y.toFixed(0)} q${r(-10, 10).toFixed(0)} ${(-l / 2).toFixed(0)} ${r(-18, 18).toFixed(0)} ${(-l).toFixed(0)}" stroke="${['#d9b24a', '#c99a2e', '#e8c766', '#b88a2a'][Math.floor(rnd() * 4)]}" stroke-width="${r(1.5, 3.5).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
}
await sharp(
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d9a0"/><stop offset=".5" stop-color="#cfe0d3"/><stop offset=".52" stop-color="#8a9a52"/><stop offset="1" stop-color="#5d6b2e"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${hero}</svg>`,
  ),
)
  .jpeg({ quality: 82 })
  .toFile(path.join(root, 'hero.jpg'));
console.log('assets generated in', root);
