#!/usr/bin/env node
/**
 * Regenerate the staff PWA icons from the existing brand logo.
 *
 * Run from frontend/: npm run generate:pwa-icons
 * The output is committed so production builds do not need sharp at runtime.
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOGO = path.join(ROOT, 'public', 'west-premier-logo-mark.svg');
const OUTPUT = path.join(ROOT, 'public', 'icons');
const FOREST_DARK = { r: 11, g: 26, b: 20, alpha: 1 };
const FOREST = { r: 11, g: 59, b: 46, alpha: 1 };

const logo = await readFile(LOGO);
await mkdir(OUTPUT, { recursive: true });

async function icon(size, boxRatio, background, filename) {
  const box = Math.round(size * boxRatio);
  const mark = await sharp(logo).resize(box, box, { fit: 'inside' }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: mark, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUTPUT, filename));
  console.log(`wrote public/icons/${filename}`);
}

await icon(192, 0.72, FOREST_DARK, 'icon-192.png');
await icon(512, 0.72, FOREST_DARK, 'icon-512.png');
await icon(512, 0.58, FOREST, 'icon-maskable-512.png');

const appleMark = await sharp(logo).resize(130, 130, { fit: 'inside' }).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: FOREST_DARK } })
  .composite([{ input: appleMark, gravity: 'center' }])
  .png({ compressionLevel: 9 })
  .toFile(path.join(ROOT, 'public', 'apple-touch-icon.png'));
console.log('wrote public/apple-touch-icon.png');
