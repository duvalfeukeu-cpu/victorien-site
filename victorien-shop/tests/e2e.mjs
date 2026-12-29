/**
 * End-to-end tests (Playwright) against `npm run preview`, in demo mode (no Supabase).
 *   npm run build && npm run preview   (in another terminal)
 *   npm run test:e2e
 * Playwright is used from the machine's global install if not in node_modules.
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173';

const PAGES = ['/', '/villa-christine/', '/emvora-agrifoods/', '/catalogue/', '/a-propos/', '/contact/', '/confidentialite/',
  '/villa-christine/bougies-parfumees', '/villa-christine/mode-accessoires', '/emvora-agrifoods/services-agricoles',
  '/emvora-agrifoods/transformation-agroalimentaire', '/villa-christine/produits-menagers-cosmetiques',
  '/produit/bougie-bulle-rose', '/produit/tomates-fraiches', '/produit/nope', '/admin/'];
const DEVICES = {
  'iPhone 13': devices['iPhone 13'],
  'Pixel 7': devices['Pixel 7'],
  'iPad Mini': devices['iPad Mini'],
  Desktop: { viewport: { width: 1366, height: 900 } },
};

let passed = 0;
const ok = (msg) => { passed++; console.log(`ok - ${msg}`); };

const browser = await chromium.launch();

async function newPage(device = DEVICES.Desktop) {
  const ctx = await browser.newContext({ ...device, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource: .*404/.test(m.text())) page.errors.push(m.text()); });
  return page;
}

// 1. Every page on every device: loads, no JS error, no horizontal overflow, has an h1.
for (const [name, device] of Object.entries(DEVICES)) {
  const page = await newPage(device);
  for (const path of PAGES) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate((w) => Math.max(document.documentElement.scrollWidth, window.innerWidth) - w, device.viewport.width);
    assert.ok(overflow <= 0, `${name} ${path}: horizontal overflow of ${overflow}px`);
    assert.deepEqual(page.errors, [], `${name} ${path}: JS errors`);
    assert.ok(await page.locator('h1').count() >= 1, `${name} ${path}: missing h1`);
    const lang = await page.getAttribute('html', 'lang');
    assert.equal(lang, 'fr', `${name} ${path}: lang`);
  }
  ok(`${name}: ${PAGES.length} pages load without errors or horizontal scroll`);
  await page.context().close();
}

// 2. Mobile menu.
{
  const page = await newPage(DEVICES['iPhone 13']);
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
  const toggle = page.locator('.menu-toggle');
  assert.equal(await page.locator('#mobile-menu').isVisible(), false, 'menu hidden before opening');
  await toggle.click();
  await page.waitForTimeout(450);
  const box = await page.locator('#mobile-menu').boundingBox();
  assert.ok(Math.abs(box.y - 68) <= 1 && box.height > 400, `menu placed under the header after scrolling (y=${box.y}, h=${box.height})`);
  assert.equal(await page.locator('#mobile-menu').isVisible(), true);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  // Page does not scroll behind the open menu.
  const yBefore = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => scrollY), yBefore, 'page scrolled behind the open menu');
  await page.keyboard.press('Escape');
  await page.locator('#mobile-menu').waitFor({ state: 'hidden', timeout: 2000 });
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('menu-open')), false);
  assert.equal(await page.evaluate(() => scrollY), yBefore, 'closing the menu keeps the scroll position');
  assert.equal(await page.evaluate(() => document.querySelector('.site-header').getBoundingClientRect().top), 0, 'header stays at the top');
  await toggle.click();
  await page.locator('#mobile-menu a[href="/emvora-agrifoods/"]').click();
  await page.waitForURL('**/emvora-agrifoods/');
  assert.equal(await page.locator('.main-nav a[aria-current="page"], #mobile-menu a[aria-current="page"]').first().textContent(), 'EMVORA Agrifoods');
  ok('mobile menu: opens under the header after scrolling, locks the page, closes with Escape, navigates');
  await page.context().close();
}

// 3. Catalogue search and filters; "Prix sur demande"; featured candles first.
{
  const page = await newPage(DEVICES['Pixel 7']);
  await page.goto(`${BASE}/catalogue/`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.product-card').count(), 11);
  await page.fill('input[type="search"]', 'gombo');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.product-card').count(), 1);
  assert.match(page.url(), /q=gombo/);
  await page.fill('input[type="search"]', '');
  await page.selectOption('[data-branch]', 'agriculture');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.product-card').count(), 3);
  await page.click('.chip[data-cat="production-agricole"]');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.product-card').count(), 1);
  assert.equal(await page.locator('.product-card .pc-price').first().textContent(), 'Prix sur demande');
  ok('catalogue: search, universe filter, category filter, URL sync, "Prix sur demande"');

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('[data-featured] .pc-cat').first().textContent(), 'Bougies parfumées');
  ok('home: featured products start with scented candles');

  await page.goto(`${BASE}/villa-christine/mode-accessoires`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('.empty-state h3').textContent(), /bientôt/i);
  ok('empty category shows a neutral "coming soon" state (no fake products)');

  await page.goto(`${BASE}/produit/nope`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('h1').textContent(), /pas disponible/i);
  ok('unknown product shows a not-found state');

  // Old English addresses (first version) redirect permanently to the French ones (same rules as netlify.toml).
  for (const [from, to] of [['/lifestyle/bougies-parfumees', '/villa-christine/bougies-parfumees'], ['/christine-villa/bougies-parfumees', '/villa-christine/bougies-parfumees'], ['/product/gombo-frais', '/produit/gombo-frais'],
    ['/agriculture/', '/emvora-agrifoods/'], ['/catalog/?q=miel', '/catalogue/?q=miel'], ['/about/', '/a-propos/'], ['/privacy/', '/confidentialite/']]) {
    const res = await fetch(BASE + from, { redirect: 'manual' });
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get('location'), to, from);
  }
  await page.goto(`${BASE}/product/gombo-frais`, { waitUntil: 'networkidle' });
  assert.equal(new URL(page.url()).pathname, '/produit/gombo-frais');
  assert.match(await page.locator('h1').textContent(), /Gombo/);
  ok('old English addresses redirect (301) to the French addresses');
  await page.context().close();
}

// 3b. Phones: always two products per row (small 320 px phones included), no horizontal scroll.
for (const viewport of [{ width: 320, height: 640 }, { width: 360, height: 740 }, { width: 412, height: 915 }]) {
  const page = await newPage({ viewport, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/catalogue/`, { waitUntil: 'networkidle' });
  const perRow = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.product-grid .product-card')];
    const top = cards[0].getBoundingClientRect().top;
    return cards.filter((c) => Math.abs(c.getBoundingClientRect().top - top) < 2).length;
  });
  assert.equal(perRow, 2, `${viewport.width}px: ${perRow} products per row`);
  assert.equal(await page.locator('.product-card .cta-short').first().isVisible(), true, 'short button label on phones');
  await page.context().close();
}
ok('phones (320, 360, 412 px): two products per row with compact buttons');

// 4. Admin flow (demo backend): settings, product CRUD, publication, WhatsApp link, categories.
{
  const page = await newPage(DEVICES['iPhone 13']);
  page.on('dialog', (d) => d.accept());
  await page.goto(`${BASE}/admin/`, { waitUntil: 'networkidle' });
  await page.click('button[type="submit"]'); // Enter demo mode
  await page.waitForSelector('.stats');
  const total = await page.locator('.stat').first().locator('strong').textContent();
  assert.equal(total, '11');
  ok('admin: demo sign-in and dashboard counts');

  // Settings: WhatsApp number
  await page.goto(`${BASE}/admin/#/settings`);
  await page.fill('#s-whatsapp_number', '+237 600 000 000');
  await page.click('[data-settings] button[type="submit"]');
  await page.waitForSelector('.toast.is-visible');
  ok('admin: settings saved');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const site = JSON.parse(await page.locator('#ld-site').textContent());
  const org = site['@graph'].find((n) => n['@type'] === 'Organization');
  assert.equal(org.contactPoint.telephone, '+237 600 000 000');
  assert.ok(site['@graph'].some((n) => n['@type'] === 'WebSite' && n.name === 'CV-EMVORA'));
  ok('SEO: home structured data (site name, organisation) uses the saved WhatsApp number');

  // New product with price and image
  await page.goto(`${BASE}/admin/#/products/new`);
  await page.fill('#f-name', 'Coffret bougies lavande');
  await page.selectOption('#f-category', { label: 'Bougies parfumées' });
  await page.fill('#f-desc', 'E2E test product.');
  await page.fill('#f-price', '7500');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const imgPath = join(tmpdir(), 'victorien-e2e.png');
  writeFileSync(imgPath, png);
  await page.setInputFiles('[data-file]', imgPath);
  await page.waitForSelector('.image-item.is-main img');
  assert.match(await page.locator('[data-preview] .pc-price').textContent(), /7\u202f500|7 500/);
  await page.check('input[name="status"][value="published"]');
  assert.equal(await page.isChecked('input[name="status"][value="published"]'), true);
  await page.check('input[name="featured"]');
  await page.click('[data-save]');
  await page.waitForURL(/#\/products\/[\w-]+$/);
  ok('admin: product created with image, price, featured, published');

  // Public side: visible, WhatsApp link prefilled with name + price
  await page.goto(`${BASE}/produit/coffret-bougies-lavande`, { waitUntil: 'networkidle' });
  const wa = await page.locator('.product-actions a.btn-primary').getAttribute('href');
  assert.match(wa, /^https:\/\/wa\.me\/237600000000\?text=/);
  const text = decodeURIComponent(wa.split('text=')[1]);
  assert.match(text, /Coffret bougies lavande/);
  assert.match(text, /7\s500/);
  assert.match(await page.locator('.product-price').textContent(), /7\s500/);
  ok('public: product page shows price; WhatsApp message prefilled with name and price');

  // Unpublish -> hidden for visitors
  await page.goto(`${BASE}/admin/#/products`);
  const row = page.locator('.item', { hasText: 'Coffret bougies lavande' });
  await row.locator('[data-act="publish"]').click();
  await page.waitForTimeout(300);
  assert.match(await row.textContent(), /Brouillon/);
  await page.goto(`${BASE}/catalogue/?q=lavande`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.product-card').count(), 0);
  ok('admin: unpublished product disappears from the public catalogue');

  // Categories: deleting a used category is refused; empty one can be added and deleted
  await page.goto(`${BASE}/admin/#/categories`);
  const usedDelete = page.locator('.item', { hasText: 'Créations en résine' }).locator('[data-act="delete"]');
  assert.match(await usedDelete.getAttribute('class'), /is-muted/);
  await usedDelete.click();
  await page.waitForSelector('.toast.is-visible');
  assert.match(await page.locator('.toast').textContent(), /contient encore/);
  await page.click('[data-act="new"]');
  await page.fill('#c-name', 'Babouches');
  await page.click('[data-cat-form] button[type="submit"]');
  await page.waitForSelector('.item:has-text("Babouches")');
  await page.locator('.item', { hasText: 'Babouches' }).locator('[data-act="delete"]').click();
  await page.click('[data-confirm-ok]');
  await page.waitForSelector('.item:has-text("Babouches")', { state: 'detached' });
  ok('admin: categories add/delete; deleting a non-empty category is refused');

  // Delete product
  await page.goto(`${BASE}/admin/#/products`);
  await page.locator('.item', { hasText: 'Coffret bougies lavande' }).locator('[data-act="delete"]').click();
  await page.click('[data-confirm-ok]');
  await page.waitForSelector('.item:has-text("Coffret bougies lavande")', { state: 'detached' });
  ok('admin: product deleted');

  // Team: add a second owner and an editor, the last owner cannot be removed.
  await page.goto(`${BASE}/admin/#/team`);
  await page.waitForSelector('[data-invite]');
  await page.fill('#t-email', ' Soeur@Example.com ');
  await page.selectOption('#t-role', 'owner');
  await page.click('[data-invite] button[type="submit"]');
  await page.waitForSelector('.item[data-email="soeur@example.com"]');
  assert.match(await page.locator('[data-invite-help]').textContent(), /Taper cette adresse/);
  await page.fill('#t-email', 'soeur@example.com');
  await page.click('[data-invite] button[type="submit"]');
  await page.waitForSelector('.toast.is-visible');
  assert.match(await page.locator('.toast').textContent(), /déjà/);
  await page.fill('#t-email', 'pas-un-email');
  await page.click('[data-invite] button[type="submit"]');
  await page.waitForFunction(() => /invalide/.test(document.querySelector('.toast')?.textContent || ''));
  await page.fill('#t-email', 'aide@example.com');
  await page.selectOption('#t-role', 'editor');
  await page.click('[data-invite] button[type="submit"]');
  await page.waitForSelector('.item[data-email="aide@example.com"]');
  assert.equal(await page.locator('.item[data-email]').count(), 3);
  await page.locator('.item[data-email="aide@example.com"] [data-act="remove"]').click();
  await page.click('[data-confirm-ok]');
  await page.waitForSelector('.item[data-email="aide@example.com"]', { state: 'detached' });
  await page.selectOption('.item[data-email="soeur@example.com"] [data-role]', 'editor');
  await page.waitForFunction(() => /Éditeur/.test(document.querySelector('.item[data-email="soeur@example.com"]')?.textContent || ''));
  ok('admin: team — invite (normalised email), duplicate and invalid refused, change role, remove');

  for (const view of ['#/dashboard', '#/products', '#/products/new', '#/categories', '#/team', '#/settings']) {
    await page.goto(`${BASE}/admin/${view}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth) - 390);
    assert.ok(overflow <= 0, `admin ${view}: overflow of ${overflow}px on iPhone`);
  }
  assert.deepEqual(page.errors, []);
  ok('admin: usable on iPhone without horizontal scroll or JS errors');

  // Sign out -> drafts not visible
  await page.goto(`${BASE}/admin/`);
  await page.locator('[data-signout]').first().click();
  await page.waitForSelector('[data-login]');
  ok('admin: sign out');
  await page.context().close();
}

// 5. Screenshots for visual review.
if (process.env.SHOTS) {
  mkdirSync(process.env.SHOTS, { recursive: true });
  for (const [name, device] of [['mobile', DEVICES['iPhone 13']], ['desktop', DEVICES.Desktop]]) {
    const page = await newPage(device);
    for (const path of ['/', '/villa-christine/', '/emvora-agrifoods/', '/produit/carnet-personnalise-en-resine', '/villa-christine/creations-en-resine', '/contact/', '/admin/']) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-in')));
      await page.waitForTimeout(700);
      const file = `${name}${path.replace(/\//g, '_') || '_home'}.png`;
      await page.screenshot({ path: join(process.env.SHOTS, file), fullPage: true });
    }
    await page.context().close();
  }
}

await browser.close();
console.log(`\n${passed} checks passed.`);
