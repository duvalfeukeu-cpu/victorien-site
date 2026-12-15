/**
 * Accessibility audit (axe-core, WCAG 2 A/AA rules) of every page, mobile and desktop.
 *   npm run build && npm run preview &   then   npm run test:a11y
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.BASE_URL || 'http://localhost:4173';

const PAGES = ['/', '/christine-villa/', '/emvora-agrifoods/', '/catalogue/', '/a-propos/', '/contact/', '/confidentialite/',
  '/christine-villa/creations-en-resine', '/christine-villa/mode-accessoires', '/produit/carnet-personnalise-en-resine', '/404.html'];

const browser = await chromium.launch();
let failures = 0;

async function audit(page, label) {
  await page.evaluate(() => document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-in')));
  await page.waitForTimeout(800); // let reveal transitions finish before checking contrast
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }));
  for (const v of result.violations) {
    failures++;
    console.log(`FAIL ${label}: [${v.impact}] ${v.id} — ${v.help}`);
    v.nodes.slice(0, 3).forEach((n) => console.log(`     ${n.target.join(' ')}  ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`));
  }
  if (!result.violations.length) console.log(`ok - ${label}`);
}

for (const [name, device] of [['mobile', devices['iPhone 13']], ['desktop', { viewport: { width: 1366, height: 900 } }]]) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  for (const path of PAGES) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await audit(page, `${name} ${path}`);
  }
  // Admin: login screen, then every view in demo mode
  await page.goto(`${BASE}/admin/`, { waitUntil: 'networkidle' });
  await audit(page, `${name} /admin login`);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.stats');
  for (const view of ['#/dashboard', '#/products', '#/products/new', '#/categories', '#/team', '#/settings']) {
    await page.goto(`${BASE}/admin/${view}`, { waitUntil: 'networkidle' });
    await audit(page, `${name} /admin/${view}`);
  }
  await ctx.close();
}
await browser.close();
console.log(failures ? `\n${failures} accessibility issue(s).` : '\nNo accessibility issues found.');
process.exit(failures ? 1 : 0);
