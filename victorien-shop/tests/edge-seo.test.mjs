/**
 * Unit test for netlify/edge-functions/seo.js, run with Node against `vite preview`.
 * Usage: npm run build && npm run preview & node tests/edge-seo.test.mjs
 */
import assert from 'node:assert/strict';
import seo from '../netlify/edge-functions/seo.js';

const ORIGIN = process.env.BASE_URL || 'http://localhost:4173';

async function run(path) {
  const request = new Request(ORIGIN + path);
  const context = { next: () => fetch(request) };
  const res = await seo(request, context);
  return res ? { status: res.status, html: await res.text() } : null;
}

let r = await run('/product/fresh-okra');
assert.equal(r.status, 200);
assert.match(r.html, /<title>Fresh Okra \| Fresh Produce \| VICTORIEN<\/title>/);
assert.match(r.html, /og:image" content="http:\/\/localhost:4173\/assets\/images\/agriculture\/fresh-produce\/okra-harvest\.jpg"/);
assert.match(r.html, /"@type":"Product"/);
assert.doesNotMatch(r.html, /"offers"/, 'no offer without a real price');
console.log('ok - product page gets title, og:image and Product JSON-LD');

r = await run('/lifestyle/scented-candles');
assert.equal(r.status, 200);
assert.match(r.html, /<title>Scented Candles \| Lifestyle &amp; Shop \| VICTORIEN<\/title>/);
assert.match(r.html, /rel="canonical" href="http:\/\/localhost:4173\/lifestyle\/scented-candles"/);
assert.match(r.html, /<h1 data-title>Scented Candles<\/h1>/);
assert.match(r.html, /data-prerendered/);
assert.match(r.html, /<li aria-current="page">Scented Candles<\/li>/);
assert.match(r.html, /class="category-hero-media"><img src="\/assets\/images\/lifestyle\/scented-candles\/pink-bubble-candle-960\.webp"/);
assert.doesNotMatch(r.html, /<!--HERO-->|Loading…/);
console.log('ok - category page gets title, canonical and a pre-rendered heading (h1, breadcrumb, cover)');

r = await run('/lifestyle/fashion-accessories');
assert.match(r.html, /category-hero-inner no-media/, 'no cover image: no empty media box');
console.log('ok - category without cover image');

r = await run('/agriculture/scented-candles');
assert.equal(r.status, 404, 'category in the wrong branch is a 404');
r = await run('/product/does-not-exist');
assert.equal(r.status, 404);
assert.match(r.html, /noindex/);
console.log('ok - unknown slugs answer 404 + noindex');

assert.equal(await run('/lifestyle/'), null, 'section index pages pass through (function returns nothing)');
console.log('ok - /lifestyle/ passes through untouched');
console.log('Edge SEO tests passed.');
