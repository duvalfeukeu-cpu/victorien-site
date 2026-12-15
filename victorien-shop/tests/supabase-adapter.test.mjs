/**
 * Unit test for src/lib/store/supabase.js (the production "live" backend).
 * No Supabase server is needed: fetch is intercepted, so we check the exact
 * REST requests the admin and the public pages send, and how errors are reported.
 *   node tests/supabase-adapter.test.mjs
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// A path pasted after the project address (a common mistake) must be ignored.
process.env.VITE_SUPABASE_URL = 'https://demo-project.supabase.co/rest/v1/';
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

globalThis.location = { origin: 'https://site.test', hash: '', pathname: '/admin/', search: '' };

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

reply = () => ({ body: { id: 1, business_name: 'CV-EMVORA' } });
const s = await api.fetchSettings();
assert.equal(last().url.searchParams.get('id'), 'eq.1');
assert.equal(s.business_name, 'CV-EMVORA');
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
await assert.rejects(api.saveProduct({ name: 'Dup', branch: 'lifestyle', category_id: 'c1' }), /slug est déjà utilisé/);
reply = () => ({ status: 403, body: { code: '42501', message: 'new row violates row-level security policy' } });
await assert.rejects(api.saveProduct({ name: 'X', branch: 'lifestyle', category_id: 'c1' }), /droits/);
reply = () => ({ status: 406, body: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } });
await assert.rejects(api.saveSettings({ business_name: 'X' }), /non enregistrée/);
ok('errors: duplicate slug, RLS refusal and blocked update give clear messages');

// Safe category deletion: refused client-side when products remain (the DB also refuses)
const before = calls.length;
reply = (c) => (c.method === 'HEAD' ? { headers: { 'content-range': '0-2/3' }, body: null } : { body: [] });
await assert.rejects(api.deleteCategory('c2'), /contient encore 3 produit/);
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

// Team management (owners only; the database enforces it)
reply = () => ({ status: 201, body: null });
await api.addAdmin('  Soeur@Example.COM ', 'owner');
assert.equal(last().method, 'POST');
assert.equal(last().url.pathname, '/rest/v1/admin_users');
assert.deepEqual(last().body, { email: 'soeur@example.com', role: 'owner' });
await assert.rejects(api.addAdmin('pas-un-email', 'editor'), /invalide/);
await assert.rejects(api.addAdmin('a@b.co', 'admin'), /Rôle inconnu/);
reply = () => ({ status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "admin_users_pkey"' } });
await assert.rejects(api.addAdmin('soeur@example.com', 'owner'), /déjà/);
reply = () => ({ body: [{ email: 'a@b.co', role: 'owner', status: 'active', is_you: true }] });
const team = await api.listTeam();
assert.equal(last().url.pathname, '/rest/v1/rpc/admin_team');
assert.equal(team.length, 1);
reply = () => ({ body: { email: 'soeur@example.com' } });
await api.updateAdminRole('soeur@example.com', 'editor');
assert.equal(last().method, 'PATCH');
assert.equal(last().url.searchParams.get('email'), 'eq.soeur@example.com');
assert.deepEqual(last().body, { role: 'editor' });
reply = () => ({ status: 400, body: { code: 'P0001', message: 'At least one owner is required.', hint: 'last_owner' } });
await assert.rejects(api.removeAdmin('a@b.co'), /au moins un propriétaire/);
assert.equal(last().method, 'DELETE');
ok('team: invite (email normalised), role change, remove; duplicates, bad input and last owner refused');

// First sign-in / forgotten password: an e-mail link (no public "create an account")
assert.equal(typeof api.signUp, 'undefined', 'no sign-up method');
reply = () => ({ body: {} });
await api.sendLoginLink(' Soeur@Example.com ');
assert.equal(last().url.pathname, '/auth/v1/otp');
assert.equal(last().body.email, 'soeur@example.com');
assert.equal(last().body.create_user, true);
assert.equal(last().url.searchParams.get('redirect_to'), 'https://site.test/admin/');
// Not in the team: the database refuses, and the answer stays the same as for a member.
reply = () => ({ status: 500, body: { code: 'unexpected_failure', message: 'Database error saving new user' } });
await api.sendLoginLink('inconnu@example.com');
reply = () => ({ status: 400, body: { code: 'email_address_not_authorized', message: 'Email address "soeur@example.com" cannot be used as it is not authorized' } });
await assert.rejects(api.sendLoginLink('soeur@example.com'), /SMTP/);
reply = () => ({ status: 429, body: { code: 'over_email_send_rate_limit', message: 'Email rate limit exceeded' } });
await assert.rejects(api.sendLoginLink('soeur@example.com'), /Trop de tentatives|trop|attendez/i);
ok('e-mail sign-in link back to /admin/; an address outside the team learns nothing');
assert.equal(api.isRecovery(), false, 'a normal visit does not ask for a password');
for (const type of ['magiclink', 'signup', 'recovery']) {
  globalThis.location.hash = `#access_token=x&type=${type}`;
  assert.equal(createSupabaseBackend().isRecovery(), true, `the ${type} link asks to choose a password`);
}
globalThis.location.hash = '';
ok('opening the e-mail link asks to choose a password');

// A stale sign-in ("JWT expired") is dropped and the request is sent again with the public key
{
  let n = 0;
  const before = calls.length;
  reply = (c) => {
    if (c.url.pathname === '/rest/v1/categories') {
      n++;
      return n === 1 ? { status: 401, body: { code: 'PGRST301', message: 'JWT expired' } } : { body: [{ id: 'c1' }] };
    }
    return { status: 400, body: { error: 'no_session', message: 'Auth session missing!' } };
  };
  const cats = await api.fetchCategories();
  assert.equal(cats.length, 1);
  const sent = calls.slice(before).filter((c) => c.url.pathname === '/rest/v1/categories');
  assert.equal(sent.length, 2, 'request retried once');
  assert.equal(sent[1].headers.get('apikey'), 'test-anon-key');
  reply = () => ({ status: 401, body: { code: 'PGRST301', message: 'JWT expired' } });
  await assert.rejects(api.fetchSettings(), /session a expiré/);
  ok('stale session: dropped and the request retried once; a persistent failure says to sign in again');
}

// Configuration safety
const { projectOrigin, isSecretKey } = await vite.ssrLoadModule('/src/lib/config.js');
assert.equal(projectOrigin('https://abc.supabase.co/rest/v1/'), 'https://abc.supabase.co');
assert.equal(projectOrigin('abc.supabase.co'), 'https://abc.supabase.co');
assert.equal(projectOrigin(''), '');
const jwt = (role) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;
assert.equal(isSecretKey('sb_secret_abc'), true);
assert.equal(isSecretKey(jwt('service_role')), true);
assert.equal(isSecretKey('sb_publishable_abc'), false);
assert.equal(isSecretKey(jwt('anon')), false);
ok('config: project URL reduced to its origin; secret keys are refused in the browser');

await vite.close();
console.log(`\n${passed} Supabase adapter checks passed.`);
