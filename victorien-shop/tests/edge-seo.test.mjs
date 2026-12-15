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

let r = await run('/produit/gombo-frais');
assert.equal(r.status, 200);
assert.match(r.html, /<title>Gombo frais \| Produits frais \| CV-EMVORA<\/title>/);
assert.match(r.html, /og:image" content="http:\/\/localhost:4173\/assets\/images\/agriculture\/fresh-produce\/okra-harvest\.jpg"/);
assert.match(r.html, /"@type":"Product"/);
assert.match(r.html, /"brand":\{"@type":"Brand","name":"EMVORA Agrifoods"\}/);
assert.match(r.html, /"@type":"BreadcrumbList".*"item":"http:\/\/localhost:4173\/emvora-agrifoods\/produits-frais"/);
assert.match(r.html, /rel="canonical" href="http:\/\/localhost:4173\/produit\/gombo-frais"/);
assert.doesNotMatch(r.html, /"offers"/, 'no offer without a real price');
console.log('ok - product page gets title, og:image and Product JSON-LD');

r = await run('/christine-villa/bougies-parfumees');
assert.equal(r.status, 200);
assert.match(r.html, /<title>Bougies parfumées \| Christine Villa \| CV-EMVORA<\/title>/);
assert.match(r.html, /rel="canonical" href="http:\/\/localhost:4173\/christine-villa\/bougies-parfumees"/);
assert.match(r.html, /<h1 data-title>Bougies parfumées<\/h1>/);
assert.match(r.html, /data-prerendered/);
assert.match(r.html, /<li aria-current="page">Bougies parfumées<\/li>/);
assert.match(r.html, /class="category-hero-media"><img src="\/assets\/images\/lifestyle\/scented-candles\/pink-bubble-candle-960\.webp"/);
assert.doesNotMatch(r.html, /<!--HERO-->|Chargement…/);
console.log('ok - category page gets title, canonical and a pre-rendered heading (h1, breadcrumb, cover)');

r = await run('/christine-villa/mode-accessoires');
assert.match(r.html, /category-hero-inner no-media/, 'no cover image: no empty media box');
console.log('ok - category without cover image');

r = await run('/emvora-agrifoods/bougies-parfumees');
assert.equal(r.status, 404, 'category in the wrong branch is a 404');
r = await run('/produit/does-not-exist');
assert.equal(r.status, 404);
assert.match(r.html, /noindex/);
assert.match(r.html, /<html lang="fr"/);
console.log('ok - unknown slugs answer 404 + noindex');

assert.equal(await run('/christine-villa/'), null, 'section index pages pass through (function returns nothing)');
console.log('ok - /christine-villa/ passes through untouched');
assert.equal(await run('/lifestyle/bougies-parfumees'), null, 'old addresses are left to the 301 redirects');
assert.equal(await run('/product/gombo-frais'), null);
console.log('ok - old English addresses are not handled here (netlify.toml redirects them)');

// A Supabase URL pasted with its /rest/v1/ path must still reach https://<project>.supabase.co/rest/v1/…
{
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.Netlify = { env: { get: (n) => ({ VITE_SUPABASE_URL: ' https://abc.supabase.co/rest/v1/ ', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test' })[n] } };
  globalThis.fetch = (input, init) => {
    const u = typeof input === 'string' ? input : input.url;
    if (u.includes('supabase.co')) { seen.push(u); return Promise.resolve(new Response('[]', { headers: { 'content-type': 'application/json' } })); }
    return realFetch(input, init);
  };
  try { await run('/produit/gombo-frais'); } finally { globalThis.fetch = realFetch; delete globalThis.Netlify; }
  assert.ok(seen.length, 'Supabase was called');
  for (const u of seen) assert.match(u, /^https:\/\/abc\.supabase\.co\/rest\/v1\/[a-z]/);
  console.log('ok - a Supabase URL pasted with /rest/v1/ is reduced to the project origin');
}
console.log('Edge SEO tests passed.');
