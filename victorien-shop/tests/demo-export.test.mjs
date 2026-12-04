/**
 * Demo-mode round trip: edit in the admin → export → publish with scripts/import-demo-export.mjs
 * → the public catalogue shows the change. Also checks the admin import.
 *   npm run build && npm run preview &   then   npm run test:export
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';
const projectRoot = resolve(import.meta.dirname, '..');
let passed = 0;
const ok = (m) => { passed++; console.log(`ok - ${m}`); };

const work = mkdtempSync(join(tmpdir(), 'victorien-export-'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

try {
  await page.goto(`${BASE}/admin/`);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.demo-banner');
  ok('demo banner is shown in the admin');

  // Settings + a new product with a photo
  await page.goto(`${BASE}/admin/#/settings`);
  await page.fill('#s-whatsapp_number', '+237 600 000 001');
  await page.fill('#s-location', 'Test City');
  await page.click('[data-settings] button[type="submit"]');
  await page.waitForFunction(() => document.querySelector('[data-toast]')?.textContent.includes('Settings saved'));

  await page.goto(`${BASE}/admin/#/products/new`);
  await page.fill('#f-name', 'Leather Babouches Export Test');
  await page.selectOption('#f-category', { label: 'Fashion & Accessories' });
  await page.fill('#f-price', '12000');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const imgPath = join(work, 'photo.png');
  writeFileSync(imgPath, png);
  await page.setInputFiles('[data-file]', imgPath);
  await page.waitForSelector('.image-item.is-main img');
  await page.check('input[name="status"][value="published"]', { force: true });
  await page.click('[data-save]');
  await page.waitForURL(/#\/products\/[\w-]+$/);

  // Export from the banner link
  await page.click('.demo-banner a');
  await page.waitForSelector('[data-export]');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-export]')]);
  assert.match(download.suggestedFilename(), /^victorien-catalogue-\d{4}-\d{2}-\d{2}\.json$/);
  const exportPath = join(work, download.suggestedFilename());
  await download.saveAs(exportPath);
  const exported = JSON.parse(readFileSync(exportPath, 'utf8'));
  assert.equal(exported.format, 'victorien-catalogue');
  assert.equal(exported.settings.whatsapp_number, '+237 600 000 001');
  const prod = exported.products.find((p) => p.name === 'Leather Babouches Export Test');
  assert.ok(prod?.main_image?.startsWith('data:image/'), 'photo is inside the export');
  ok('export downloads products, photos and settings');

  // Publish the export into a copy of public/
  const fakeRoot = join(work, 'site');
  mkdirSync(join(fakeRoot, 'public/data'), { recursive: true });
  execFileSync(process.execPath, [join(projectRoot, 'scripts/import-demo-export.mjs'), exportPath, '--root', fakeRoot], { stdio: 'pipe' });
  const seed = JSON.parse(readFileSync(join(fakeRoot, 'public/data/seed.json'), 'utf8'));
  const published = seed.products.find((p) => p.slug === 'leather-babouches-export-test');
  assert.equal(published.price, 12000);
  assert.equal(published.branch, 'lifestyle');
  assert.match(published.main_image, /^\/assets\/images\/uploads\/leather-babouches-export-test-[0-9a-f]{10}\.webp$/);
  const files = readdirSync(join(fakeRoot, 'public/assets/images/uploads'));
  assert.equal(files.length, 1);
  assert.equal(seed.settings.location, 'Test City');
  assert.ok(!('format' in seed) && !('category' in published), 'only catalogue columns are kept');
  assert.equal(seed.products.length, exported.products.length);
  ok('import script writes seed.json and turns photos into files');

  // Refused: bad file
  const badPath = join(work, 'bad.json');
  writeFileSync(badPath, JSON.stringify({ ...exported, products: [{ ...prod, category_id: 'missing' }] }));
  assert.throws(() => execFileSync(process.execPath, [join(projectRoot, 'scripts/import-demo-export.mjs'), badPath, '--root', fakeRoot], { stdio: 'pipe' }), /no valid category/);
  const evilPath = join(work, 'evil.json');
  writeFileSync(evilPath, JSON.stringify({ ...exported, products: [{ ...prod, main_image: 'javascript:alert(1)' }] }));
  assert.throws(() => execFileSync(process.execPath, [join(projectRoot, 'scripts/import-demo-export.mjs'), evilPath, '--root', fakeRoot], { stdio: 'pipe' }), /unsupported address/);
  ok('import script refuses broken or unsafe files');

  // Admin import: restore the starter catalogue, then import the export again
  await page.click('[data-reset]');
  await page.click('[data-confirm-ok]');
  await page.waitForURL(/#\/dashboard$/);
  await page.goto(`${BASE}/admin/#/products`);
  assert.equal(await page.locator('.item', { hasText: 'Leather Babouches Export Test' }).count(), 0);
  await page.goto(`${BASE}/admin/#/settings`);
  await page.setInputFiles('[data-import]', exportPath);
  await page.click('[data-confirm-ok]');
  await page.waitForURL(/#\/dashboard$/);
  await page.goto(`${BASE}/admin/#/products`);
  await page.waitForSelector('.item');
  assert.equal(await page.locator('.item', { hasText: 'Leather Babouches Export Test' }).count(), 1);
  ok('admin can restore the starter catalogue and import an export');

  // Clean the demo data for other tests
  await page.goto(`${BASE}/admin/#/settings`);
  await page.click('[data-reset]');
  await page.click('[data-confirm-ok]');
  await page.waitForURL(/#\/dashboard$/);
  assert.deepEqual(errors, []);
  ok('no JavaScript errors');
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
console.log(`\n${passed} demo export checks passed.`);
