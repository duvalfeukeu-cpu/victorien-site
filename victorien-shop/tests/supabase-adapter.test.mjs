/**
 * Unit test for src/lib/store/supabase.js (the production "live" backend).
 * No Supabase server is needed: fetch is intercepted, so we check the exact
 * REST requests the admin and the public pages send, and how errors are reported.
 *   node tests/supabase-adapter.test.mjs
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.VITE_SUPABASE_URL = 'https://demo-project.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY = 'test-anon-key';

const calls = [];
let reply = () => ({ status: 200, body: [] });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const headers = new Headers(init.headers || (typeof input === 'string' ? {} : input.headers));
  const call = { method: (init.method || 'GET').toUpperCase(), url, headers, body: init.body ? JSON.parse(init.body) : undefined };
  calls.push(call);
  const { status = 200, body = [], headers: h = {} } = reply(call);
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...h } });
};

const vite = await createServer({ root: new URL('..', import.meta.url).pathname, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
const { createSupabaseBackend } = await vite.ssrLoadModule('/src/lib/store/supabase.js');
const api = createSupabaseBackend();
const last = () => calls.at(-1);
let passed = 0;
const ok = (m) => { passed++; console.log(`ok - ${m}`); };

// Public reads
await api.fetchProducts();
assert.equal(last().method, 'GET');
assert.equal(last().url.pathname, '/rest/v1/products');
assert.equal(last().url.searchParams.get('status'), 'eq.published');
assert.match(last().url.searchParams.get('select'), /category:categories\(id,name,slug,branch,is_service\)/);
assert.equal(last().headers.get('apikey'), 'test-anon-key');
ok('public product list: published only, category embedded, anon key sent');

await api.fetchProducts({ includeDrafts: true });
assert.equal(last().url.searchParams.get('status'), null);
ok('admin product list: no status filter (RLS decides what is visible)');

reply = () => ({ body: { id: 1, business_name: 'VICTORIEN' } });
const s = await api.fetchSettings();
assert.equal(last().url.searchParams.get('id'), 'eq.1');
assert.equal(s.business_name, 'VICTORIEN');
ok('settings: single row id=1');

// Product update: only whitelisted columns are sent, slug normalised
reply = (c) => ({ body: { ...c.body, id: 'p1' } });
await api.saveProduct({
  id: 'p1', name: 'Pink Candle', slug: 'Pink Candle!!', price: 5000, currency: 'XAF', branch: 'lifestyle',
  category_id: 'c1', status: 'published', featured: true, availability: 'available', images: [], main_image: null,
  category: { name: 'injected' }, created_at: 'x', updated_at: 'y', is_admin: true,
});
assert.equal(last().method, 'PATCH');
assert.equal(last().url.searchParams.get('id'), 'eq.p1');
assert.equal(last().body.slug, 'pink-candle');
for (const forbidden of ['category', 'created_at', 'updated_at', 'id', 'is_admin']) assert.ok(!(forbidden in last().body), `${forbidden} must not be sent`);
assert.match(last().headers.get('prefer') || '', /return=representation/);
ok('product update: PATCH by id, whitelisted columns only, slug normalised');

await api.saveProduct({ name: 'New Okra', branch: 'agriculture', category_id: 'c5', status: 'draft' });
assert.equal(last().method, 'POST');
assert.equal(last().body.slug, 'new-okra');
ok('product create: POST');

// Errors are translated for the admin
reply = () => ({ status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "products_slug_key"' } });
await assert.rejects(api.saveProduct({ name: 'Dup', branch: 'lifestyle', category_id: 'c1' }), /slug is already used/);
reply = () => ({ status: 403, body: { code: '42501', message: 'new row violates row-level security policy' } });
await assert.rejects(api.saveProduct({ name: 'X', branch: 'lifestyle', category_id: 'c1' }), /permission/);
reply = () => ({ status: 406, body: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } });
await assert.rejects(api.saveSettings({ business_name: 'X' }), /not saved/);
ok('errors: duplicate slug, RLS refusal and blocked update give clear messages');

// Safe category deletion: refused client-side when products remain (the DB also refuses)
const before = calls.length;
reply = (c) => (c.method === 'HEAD' ? { headers: { 'content-range': '0-2/3' }, body: null } : { body: [] });
await assert.rejects(api.deleteCategory('c2'), /still contains 3 product/);
assert.ok(!calls.slice(before).some((c) => c.method === 'DELETE'), 'no DELETE sent');
ok('category deletion refused while it still has products');

// Storage clean-up only targets our bucket
const removed = [];
reply = (c) => { if (c.method === 'DELETE' || c.url.pathname.includes('/storage/')) removed.push(c); return { body: [] }; };
await api.removeImages([
  'https://demo-project.supabase.co/storage/v1/object/public/product-images/products/2026/a%20b.webp',
  '/assets/images/lifestyle/scented-candles/pink-bubble-candle-960.webp',
  'https://evil.example.com/x.webp',
]);
assert.equal(removed.length, 1);
assert.match(removed[0].url.pathname, /\/storage\/v1\/object\/product-images$/);
assert.deepEqual(removed[0].body, { prefixes: ['products/2026/a b.webp'] });
ok('image clean-up: only files of the product-images bucket are deleted');

await vite.close();
console.log(`\n${passed} Supabase adapter checks passed.`);
