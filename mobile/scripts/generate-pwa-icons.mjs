#!/usr/bin/env node
/**
 * Generates the PWA icons in public/icons from the existing app icon.
 *
 *   node scripts/generate-pwa-icons.mjs
 *
 * Uses pngjs (already present through Expo's tooling) so no image tooling
 * has to be installed. The maskable variant is the same artwork full-bleed:
 * the icon's subject sits well inside the 80% safe zone, and its background
 * already reaches the edges.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PNG } from 'pngjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'assets', 'images', 'icon.png');
const OUTPUT_DIR = join(ROOT, 'public', 'icons');

const TARGETS = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'maskable-512.png', size: 512 },
  { file: 'apple-touch-icon.png', size: 180 },
];

/** Bilinear RGBA resize; good enough for downscaling a flat, opaque icon. */
function resize(source, size) {
  const target = new PNG({ width: size, height: size });
  const scaleX = source.width / size;
  const scaleY = source.height / size;

  for (let y = 0; y < size; y += 1) {
    const srcY = Math.min(source.height - 1, (y + 0.5) * scaleY - 0.5);
    const y0 = Math.max(0, Math.floor(srcY));
    const y1 = Math.min(source.height - 1, y0 + 1);
    const fy = Math.max(0, srcY - y0);

    for (let x = 0; x < size; x += 1) {
      const srcX = Math.min(source.width - 1, (x + 0.5) * scaleX - 0.5);
      const x0 = Math.max(0, Math.floor(srcX));
      const x1 = Math.min(source.width - 1, x0 + 1);
      const fx = Math.max(0, srcX - x0);

      const out = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        const at = (px, py) => source.data[(py * source.width + px) * 4 + channel];
        const top = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
        const bottom = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
        target.data[out + channel] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }

  return target;
}

const source = PNG.sync.read(readFileSync(SOURCE));
mkdirSync(OUTPUT_DIR, { recursive: true });

for (const { file, size } of TARGETS) {
  const png = resize(source, size);
  const path = join(OUTPUT_DIR, file);
  writeFileSync(path, PNG.sync.write(png));
  console.log(`wrote ${path.replace(`${ROOT}/`, '')} (${size}x${size})`);
}
