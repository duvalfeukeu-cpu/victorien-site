/**
 * Admin sign-in with Supabase, in a real browser. Supabase itself is simulated (no network):
 * the test checks what the site does with each answer.
 *  - no "create an account" button; first sign-in / forgotten password = e-mail link
 *  - the e-mail link asks for a password, then opens the admin
 *  - someone removed from the team is signed out, and their old password is refused
 *  - expired links, and links that land on the home page
 * Usage: npm run test:auth  (starts its own Vite dev server)
 */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

process.env.VITE_SUPABASE_URL = 'https://abc.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_test';
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const b = await chromium.launch();
try {
  const ctxB = await b.newContext({ ...devices['iPhone 13'] });
  let role = 'owner'; let tokenOk = true; const calls = [];
  const exp = Math.floor(Date.now()/1000) + 3600;
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ sub: 'u1', exp, role: 'authenticated', email: 'soeur@example.com' })).toString('base64url') + '.sig';
  const user = { id: 'u1', email: 'soeur@example.com', aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString() };
  await ctxB.route('https://abc.supabase.co/**', async (route) => {
    const req = route.request(); const u = new URL(req.url()); calls.push(req.method() + ' ' + u.pathname + u.search);
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname === '/auth/v1/otp') return json({});
    if (u.pathname === '/auth/v1/user' && req.method() === 'GET') return json(user);
    if (u.pathname === '/auth/v1/user' && req.method() === 'PUT') return json(user);
    if (u.pathname === '/auth/v1/token') return tokenOk ? json({ access_token: jwt, refresh_token: 'r', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }) : json({ error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    if (u.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    if (u.pathname === '/rest/v1/rpc/admin_role') return json(role);
    if (u.pathname.startsWith('/rest/v1/settings')) return json({ whatsapp_number: '' });
    if (u.pathname.startsWith('/rest/v1/')) return json([]);
    return json({});
  });
  const p = await ctxB.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const A = `http://localhost:${server.config.server.port}`;
  // 1. Login screen: no "create account"
  await p.goto(A + '/admin/', { waitUntil: 'networkidle' });
  const txt = await p.locator('.login-card').innerText();
  assert.ok(!/Créer mon compte/.test(txt), 'no create account'); assert.ok(/Première connexion ou mot de passe oublié/.test(txt));
  console.log('ok - login page: only "Se connecter" + first sign-in link');
  // 2. Ask for link
  await p.click('[data-mode="link"]'); await p.fill('#email', ' Soeur@Example.com ');
  await p.click('button[type=submit]'); await p.waitForSelector('.notice[role=status]');
  assert.ok(calls.some(c => c.startsWith('POST /auth/v1/otp')));
  console.log('ok - link requested:', (await p.locator('.notice[role=status]').innerText()).slice(0, 60) + '…');
  // 3. Arrive from the e-mail link -> choose password -> dashboard
  await p.goto('about:blank'); await p.goto(A + `/admin/#access_token=${jwt}&expires_at=${exp}&expires_in=3600&refresh_token=r&token_type=bearer&type=signup`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-newpw]'); console.log('ok - link opens "Nouveau mot de passe"');
  await p.fill('#password', 'motdepasse123'); await p.fill('#password2', 'motdepasse123'); await p.click('[data-newpw] button[type=submit]');
  await p.waitForSelector('.admin-shell'); assert.ok(calls.some(c => c.startsWith('PUT /auth/v1/user')));
  console.log('ok - password saved, admin opens');
  // 5. Removed from team while signed in: next visit signs out with message
  role = null; await p.goto(A + '/admin/', { waitUntil: 'networkidle' }); await p.waitForSelector('.login-card');
  console.log('ok - no role anymore ->', await p.locator('.notice--error').innerText());
  // 6. Removed person tries the right password: account deleted -> refused
  tokenOk = false; await p.fill('#email', 'soeur@example.com'); await p.fill('#password', 'motdepasse123'); await p.click('button[type=submit]');
  await p.waitForFunction(() => /incorrect/i.test(document.querySelector('.notice--error')?.textContent || '')); console.log('ok - sign-in refused ->', await p.locator('.notice--error').innerText());
  // 7. Expired link
  await p.goto('about:blank'); await p.goto(A + '/admin/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid', { waitUntil: 'networkidle' });
  console.log('ok - expired link ->', await p.locator('.notice--error').innerText());
  // 8. Link landing on home page goes to admin
  role = 'owner'; tokenOk = true;
  await p.goto(A + `/#access_token=${jwt}&expires_at=${exp}&expires_in=3600&refresh_token=r&token_type=bearer&type=magiclink`); await p.waitForURL(/\/admin\//); await p.waitForSelector('[data-newpw]');
  console.log('ok - link landing on the home page is sent to the admin');
  assert.deepEqual(errs, [], 'no page errors');
  console.log('Admin sign-in checks passed.');
} finally {
  await b.close();
  await server.close();
}
