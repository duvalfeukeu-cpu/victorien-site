/**
 * Admin sign-in with Supabase, in a real browser. Supabase itself is simulated (no network):
 * the test checks what the site does with each answer. No e-mail is ever sent.
 *  - step 1: the address; an address the owner did not add gets "no access"
 *  - first visit: the person creates their password and enters; later visits: same password
 *  - wrong password, "Confirm email" left on, someone removed from the team
 *  - "Mon compte" changes the password; the owner resets a member's password in Équipe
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
  // Simulated Supabase state
  const team = { 'proprio@example.com': 'owner', 'soeur@example.com': 'editor' };
  const accounts = { 'proprio@example.com': 'secret-proprio' }; // email -> password
  let confirmEmailOn = false; let signedIn = '';
  const calls = [];
  const product = { id: 'p1', slug: 'bougie-test', name: 'Bougie test', status: 'published', availability: 'available', price: null, images: [], main_image: '', description: '', category_id: 'c1', created_at: '2026-01-01', category: { id: 'c1', name: 'Bougies parfumées', slug: 'bougies-parfumees', branch: 'lifestyle', is_service: false } };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const tokenFor = (email) => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ sub: email, exp, role: 'authenticated', email })).toString('base64url') + '.sig';
  const userFor = (email) => ({ id: email, email, aud: 'authenticated', role: 'authenticated', email_confirmed_at: new Date().toISOString() });
  const session = (email) => ({ access_token: tokenFor(email), refresh_token: 'r-' + email, expires_in: 3600, expires_at: exp, token_type: 'bearer', user: userFor(email) });
  await ctxB.route('https://abc.supabase.co/**', async (route) => {
    const req = route.request(); const u = new URL(req.url()); calls.push(req.method() + ' ' + u.pathname);
    const body = req.postDataJSON?.() || {};
    const bearer = (req.headers().authorization || '').replace('Bearer ', '');
    const who = (() => { try { return JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url')).email; } catch { return ''; } })();
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers: { 'access-control-allow-origin': '*' } });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname === '/rest/v1/rpc/admin_account_status') {
      const e = body.p_email; return json(!team[e] ? 'none' : !accounts[e] ? 'invited' : 'active');
    }
    if (u.pathname === '/auth/v1/signup') {
      if (!team[body.email]) return json({ code: 'unexpected_failure', message: 'Database error saving new user' }, 500);
      if (accounts[body.email]) return json({ code: 'user_already_exists', message: 'User already registered' }, 422);
      accounts[body.email] = body.password;
      return json(confirmEmailOn ? { ...userFor(body.email), email_confirmed_at: null, identities: [{}] } : session(body.email));
    }
    if (u.pathname === '/auth/v1/token') {
      if (u.searchParams.get('grant_type') === 'refresh_token') { const e = String(body.refresh_token).slice(2); return accounts[e] ? json(session(e)) : json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400); }
      return accounts[body.email] && accounts[body.email] === body.password ? json(session(body.email)) : json({ code: 'invalid_credentials', message: 'Invalid login credentials', error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
    }
    if (u.pathname === '/auth/v1/user' && req.method() === 'GET') return accounts[who] ? json(userFor(who)) : json({ code: 'user_not_found', message: 'User from sub claim in JWT does not exist' }, 403);
    if (u.pathname === '/auth/v1/user' && req.method() === 'PUT') { accounts[who] = body.password; return json(userFor(who)); }
    if (u.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    if (u.pathname === '/rest/v1/rpc/admin_role') return json(team[who] || null);
    if (u.pathname === '/rest/v1/rpc/admin_team') return json(Object.entries(team).map(([email, r]) => ({ email, role: r, status: accounts[email] ? 'active' : 'invited', is_you: email === who })));
    if (u.pathname === '/rest/v1/rpc/admin_reset_account') { if (team[who] !== 'owner') return json({ code: '42501', message: 'permission denied' }, 403); delete accounts[body.p_email]; return json(null); }
    if (u.pathname.startsWith('/rest/v1/settings')) return json(req.headers().accept === 'application/vnd.pgrst.object+json' ? { whatsapp_number: '' } : [{ whatsapp_number: '' }]);
    if (u.pathname === '/rest/v1/products' && req.method() === 'GET') return json([product]);
    if (u.pathname === '/rest/v1/categories' && req.method() === 'GET') return json([product.category]);
    if (u.pathname.startsWith('/rest/v1/')) return json([]);
    return json({});
  });
  const p = await ctxB.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const A = `http://localhost:${server.config.server.port}`;
  const notice = async () => (await p.locator('.login-card .notice--error').innerText()).trim();
  const continueWith = async (email) => { await p.fill('#email', email); await p.click('button[type=submit]'); };
  const signOut = async () => { await p.locator('[data-signout]').first().click(); await p.waitForSelector('.login-card'); };

  // 0. Public pages on mobile data: no Supabase library, catalogue kept a few minutes in the browser.
  const modules = []; p.on('request', (r) => modules.push(r.url()));
  await p.goto(A + '/catalogue/', { waitUntil: 'networkidle' });
  await p.waitForSelector('text=Bougie test');
  assert.ok(!modules.some((m) => /@supabase|store\/supabase\.js/.test(m)), 'public page loads the Supabase library');
  const restBefore = calls.filter((c) => c.startsWith('GET /rest/v1/')).length;
  await p.goto(A + '/produit/bougie-test', { waitUntil: 'networkidle' });
  await p.waitForSelector('h1:has-text("Bougie test")');
  assert.equal(calls.filter((c) => c.startsWith('GET /rest/v1/')).length, restBefore, 'second page downloads the catalogue again');
  assert.ok(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('cv-emvora-public-v1:'))));
  console.log('ok - public pages: no Supabase library, second page served from the browser copy');

  // 1. Step 1 only asks for the address; nothing about e-mail links.
  await p.goto(A + '/admin/', { waitUntil: 'networkidle' });
  const txt = await p.locator('.login-card').innerText();
  assert.ok(!/Créer mon compte|lien|Première connexion ou mot de passe/i.test(txt), txt);
  assert.equal(await p.locator('#password').count(), 0);
  console.log('ok - login starts with the address only');

  // 2. An address the owner did not add: no access, no password field.
  await continueWith('Inconnu@Example.com');
  await p.waitForSelector('.notice--error');
  assert.match(await notice(), /pas accès à l’administration/);
  assert.equal(await p.locator('#password').count(), 0);
  console.log('ok - unknown address ->', await notice());

  // 3. First visit of a member: create the password (twice), then the admin opens.
  await continueWith('soeur@example.com');
  await p.waitForSelector('[data-step-current="create"]');
  await p.fill('#password', 'motdepasse1'); await p.fill('#password2', 'autre-chose'); await p.click('button[type=submit]');
  await p.waitForSelector('.notice--error'); assert.match(await notice(), /pas identiques/);
  await p.fill('#password', 'motdepasse1'); await p.fill('#password2', 'motdepasse1'); await p.click('button[type=submit]');
  await p.waitForSelector('.admin-shell');
  assert.equal(accounts['soeur@example.com'], 'motdepasse1');
  console.log('ok - first visit: password created, admin opens');

  // 4. Next visit: same address, same password.
  await signOut();
  await continueWith('soeur@example.com');
  await p.waitForSelector('[data-step-current="password"]');
  await p.fill('#password', 'mauvais'); await p.click('button[type=submit]');
  await p.waitForSelector('.notice--error'); assert.match(await notice(), /Mot de passe incorrect/);
  await p.fill('#password', 'motdepasse1'); await p.click('button[type=submit]');
  await p.waitForSelector('.admin-shell');
  console.log('ok - next visit: wrong password refused, right password accepted');

  // 5. "Mon compte": change own password.
  await p.goto(A + '/admin/#/account'); await p.waitForSelector('[data-newpw]');
  await p.fill('#password', 'nouveau-mdp-2'); await p.fill('#password2', 'nouveau-mdp-2'); await p.click('[data-newpw] button[type=submit]');
  await p.waitForFunction(() => /Mot de passe enregistré/.test(document.querySelector('[data-toast]')?.textContent || ''));
  assert.equal(accounts['soeur@example.com'], 'nouveau-mdp-2');
  console.log('ok - "Mon compte": password changed');

  // 6. The owner resets the member's password in Équipe; the member creates a new one.
  await signOut();
  await continueWith('proprio@example.com'); await p.waitForSelector('#password');
  await p.fill('#password', 'secret-proprio'); await p.click('button[type=submit]'); await p.waitForSelector('.admin-shell');
  await p.goto(A + '/admin/#/team'); await p.waitForSelector('[data-email="soeur@example.com"] [data-act="reset"]');
  await p.click('[data-email="soeur@example.com"] [data-act="reset"]');
  await p.click('[data-confirm-ok]');
  await p.waitForFunction(() => /réinitialisé/.test(document.querySelector('[data-toast]')?.textContent || ''));
  assert.equal(accounts['soeur@example.com'], undefined);
  assert.ok(!(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('cv-emvora-public-v1:')))), 'a change in the admin clears the public copy');
  await signOut();
  await continueWith('soeur@example.com');
  await p.waitForSelector('[data-step-current="create"]');
  console.log('ok - owner reset: the member chooses a new password at the next visit');

  // 7. Removed from the team while signed in: signed out with "no access".
  await p.fill('#password', 'motdepasse3'); await p.fill('#password2', 'motdepasse3'); await p.click('button[type=submit]');
  await p.waitForSelector('.admin-shell');
  delete team['soeur@example.com']; delete accounts['soeur@example.com'];
  await p.goto('about:blank'); await p.goto(A + '/admin/', { waitUntil: 'networkidle' });
  await p.waitForSelector('.login-card');
  await continueWith('soeur@example.com');
  await p.waitForSelector('.notice--error'); assert.match(await notice(), /pas accès à l’administration/);
  console.log('ok - removed member is signed out, then ->', await notice());

  // 8. "Confirm email" left on in Supabase: clear message for the owner.
  team['nouveau@example.com'] = 'editor'; confirmEmailOn = true;
  await p.goto('about:blank'); await p.goto(A + '/admin/', { waitUntil: 'networkidle' });
  await continueWith('nouveau@example.com'); await p.waitForSelector('[data-step-current="create"]');
  await p.fill('#password', 'motdepasse4'); await p.fill('#password2', 'motdepasse4'); await p.click('button[type=submit]');
  await p.waitForSelector('.notice--error'); assert.match(await notice(), /Confirm email/);
  console.log('ok - "Confirm email" still on -> explained');

  assert.ok(!calls.some((c) => /\/auth\/v1\/(otp|recover|magiclink)/.test(c)), 'no e-mail is ever sent');
  console.log('ok - no e-mail was requested at any step');
  assert.deepEqual(errs, [], 'no page errors');
  console.log('Admin sign-in checks passed.');
} finally {
  await b.close();
  await server.close();
}
