#!/usr/bin/env node
/**
 * Verifies an exported EliLain web build as an installable PWA.
 *
 *   node scripts/verify-pwa.mjs [export-dir] [--base-url /mobile]
 *
 * Checks the manifest fields and colours (against src/theme/palette.ts), the
 * icon files and their real PNG dimensions, the iOS/Android meta tags and
 * service-worker registration in index.html, and that the service worker
 * never caches API URLs.
 *
 * Exit code 0 = every check passed, 1 = at least one failed.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
let dir = 'dist';
let baseUrl = '';
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--base-url') {
    baseUrl = (args[i + 1] ?? '').replace(/\/+$/, '');
    i += 1;
  } else if (arg.startsWith('--base-url=')) {
    baseUrl = arg.slice('--base-url='.length).replace(/\/+$/, '');
  } else {
    dir = arg;
  }
}

const root = resolve(dir);
const results = [];
let failures = 0;

function check(name, ok, detail = '') {
  if (!ok) {
    failures += 1;
  }
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
}

function read(relative) {
  const path = join(root, relative);
  return existsSync(path) ? readFileSync(path) : null;
}

if (!existsSync(join(root, 'index.html'))) {
  console.error(`No index.html in ${root} - export the web build first.`);
  process.exit(1);
}

// ---------------------------------------------------------------- palette --
const paletteSource = readFileSync(new URL('../src/theme/palette.ts', import.meta.url), 'utf8');
const darkBlock = paletteSource.slice(
  paletteSource.indexOf('const dark ='),
  paletteSource.indexOf('const light ='),
);
const paletteValue = (key) =>
  new RegExp(`^\\s*${key}: '(#[0-9a-fA-F]{6})'`, 'm').exec(darkBlock)?.[1]?.toLowerCase();
const paletteBackground = paletteValue('background');

// --------------------------------------------------------------- manifest --
const manifestRaw = read('manifest.webmanifest');
let manifest = null;
if (manifestRaw === null) {
  check('manifest.webmanifest exists', false);
} else {
  try {
    manifest = JSON.parse(manifestRaw.toString('utf8'));
    check('manifest.webmanifest is valid JSON', true);
  } catch (error) {
    check('manifest.webmanifest is valid JSON', false, error.message);
  }
}

if (manifest !== null) {
  check('manifest name is EliLain', manifest.name === 'EliLain', String(manifest.name));
  check('manifest short_name is EliLain', manifest.short_name === 'EliLain', String(manifest.short_name));
  check('manifest start_url is set', typeof manifest.start_url === 'string' && manifest.start_url !== '');
  check('manifest scope is set', typeof manifest.scope === 'string' && manifest.scope !== '');
  check('manifest display is standalone', manifest.display === 'standalone', String(manifest.display));
  check(
    'manifest background_color matches palette dark background',
    manifest.background_color?.toLowerCase() === paletteBackground,
    `${manifest.background_color} vs ${paletteBackground}`,
  );
  check(
    'manifest theme_color matches palette dark background',
    manifest.theme_color?.toLowerCase() === paletteBackground,
    `${manifest.theme_color} vs ${paletteBackground}`,
  );

  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  const sizes = icons.map((icon) => icon.sizes);
  check('manifest has a 192x192 icon', sizes.includes('192x192'));
  check('manifest has a 512x512 icon', sizes.includes('512x512'));
  check(
    'manifest has a maskable icon',
    icons.some((icon) => String(icon.purpose ?? '').includes('maskable')),
  );

  // Real file + real PNG dimensions, not just the declared size.
  for (const icon of icons) {
    const buffer = read(icon.src);
    if (buffer === null) {
      check(`icon ${icon.src} exists`, false);
      continue;
    }
    const isPng =
      buffer.length > 24 && buffer.readUInt32BE(0) === 0x89504e47 && buffer.toString('ascii', 12, 16) === 'IHDR';
    if (!isPng) {
      check(`icon ${icon.src} is a PNG`, false);
      continue;
    }
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    check(
      `icon ${icon.src} is ${icon.sizes}`,
      `${width}x${height}` === icon.sizes,
      `actual ${width}x${height}`,
    );
  }
}

// -------------------------------------------------------------- index.html --
const indexHtml = read('index.html')?.toString('utf8') ?? '';
check('index.html exists', indexHtml !== '');
check('index.html links the manifest', /<link[^>]+rel="manifest"[^>]*>/.test(indexHtml));
check(
  'index.html has apple-mobile-web-app-capable',
  /name="apple-mobile-web-app-capable"\s+content="yes"/.test(indexHtml) ||
    /content="yes"\s+name="apple-mobile-web-app-capable"/.test(indexHtml),
);
check(
  'index.html has apple-mobile-web-app-title',
  /name="apple-mobile-web-app-title"\s+content="EliLain"/.test(indexHtml) ||
    /content="EliLain"\s+name="apple-mobile-web-app-title"/.test(indexHtml),
);
check(
  'index.html has apple-mobile-web-app-status-bar-style',
  /name="apple-mobile-web-app-status-bar-style"/.test(indexHtml),
);
check('index.html viewport has viewport-fit=cover', /viewport-fit=cover/.test(indexHtml));
check('index.html links an apple-touch-icon', /rel="apple-touch-icon"/.test(indexHtml));
check(
  'index.html registers the service worker',
  /serviceWorker\.register\(/.test(indexHtml),
);

const scriptSources = [...indexHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]);
check('index.html loads its JS bundles', scriptSources.length > 0, `${scriptSources.length} scripts`);
if (baseUrl !== '') {
  const outsideBase = scriptSources.filter((src) => !src.startsWith(`${baseUrl}/`));
  check(
    `every script URL is under ${baseUrl}`,
    outsideBase.length === 0,
    outsideBase.slice(0, 3).join(', '),
  );
}
check(
  'no script URL is cross-origin',
  scriptSources.every((src) => src.startsWith('/') || !/^https?:\/\//.test(src)),
);

// ------------------------------------------------------------ service worker --
const sw = read('sw.js')?.toString('utf8') ?? '';
check('sw.js exists', sw !== '');
check('sw.js has a versioned cache name', /CACHE_NAME = 'elilain-shell-v\d+'/.test(sw));
check('sw.js handles install', /addEventListener\('install'/.test(sw));
check('sw.js handles activate', /addEventListener\('activate'/.test(sw));
check('sw.js handles fetch', /addEventListener\('fetch'/.test(sw));
check('sw.js bypasses /api/ requests', /\/api\//.test(sw));
check('sw.js has no absolute URLs', !/https?:\/\//.test(sw), 'API origins must never be baked in');

const shellList = /SHELL_URLS = \[([\s\S]*?)\]/.exec(sw)?.[1] ?? '';
const shellUrls = [...shellList.matchAll(/'([^']+)'/g)].map((match) => match[1]);
check('sw.js precaches the app shell', shellUrls.length > 0, `${shellUrls.length} entries`);
check(
  'sw.js precaches no API URLs',
  shellUrls.every((url) => !/api/i.test(url) && url.startsWith('./')),
  shellUrls.join(', '),
);

// ------------------------------------------------------------------ report --
console.log(`PWA verification: ${root}${baseUrl === '' ? '' : ` (base ${baseUrl})`}`);
for (const line of results) {
  console.log(`  ${line}`);
}
if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${results.length} checks passed.`);
