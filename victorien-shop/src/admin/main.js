import { backend, clearCache } from '../lib/store/index.js';
import { isSupabaseConfigured } from '../lib/config.js';
import { esc, toast } from '../lib/utils.js';
import { friendlyError } from '../lib/store/errors.js';
import { adminIcons, roleLabel, addPasswordToggles } from './ui.js';
import { renderDashboard } from './views/dashboard.js';
import { renderProducts } from './views/products.js';
import { renderProductForm } from './views/productForm.js';
import { renderCategories } from './views/categories.js';
import { renderSettings } from './views/settings.js';
import { renderTeam } from './views/team.js';

const root = document.getElementById('admin-root');

/** Shared admin context passed to every view. */
export const ctx = {
  api: null,
  role: null,
  email: '',
  products: [],
  categories: [],
  settings: {},
  async reload() {
    const [products, categories, settings] = await Promise.all([
      this.api.fetchProducts({ includeDrafts: true }),
      this.api.fetchCategories(),
      this.api.fetchSettings(),
    ]);
    this.products = products;
    this.categories = [...categories].sort((a, b) => a.branch.localeCompare(b.branch) || (a.sort_order ?? 0) - (b.sort_order ?? 0));
    this.settings = settings || {};
  },
  isOwner() { return this.role === 'owner'; },
};

let destroyView = null;

const BRAND = `<span class="login-brand"><img src="/assets/images/brand/cv-emvora-emblem-96.webp" alt="" width="48" height="48" /><span class="brand-name">CV-EMVORA</span></span>`;

async function boot() {
  try {
    ctx.api = withCacheClearing(await backend());
    const session = await ctx.api.getSession();
    if (!session) return renderLogin();
    // The role comes from the database (admin_users). No role = not (or no longer) in the team.
    ctx.role = await ctx.api.getRole();
    // An expired or deleted sign-in is dropped by getRole(): ask to sign in again.
    if (!ctx.role && !(await ctx.api.getSession())) return renderLogin('email', { info: 'Votre session a expiré. Reconnectez-vous.' });
    if (!ctx.role) {
      await ctx.api.signOut();
      return renderLogin('email', { error: NO_ACCESS });
    }
    ctx.email = session.user?.email || '';
    await ctx.reload();
    renderShell();
    if (!boot.routing) { boot.routing = true; window.addEventListener('hashchange', route); }
    route();
  } catch (e) {
    console.error(e);
    root.innerHTML = `<main class="login-wrap"><div class="login-card"><p class="notice notice--error">${esc(friendlyError(e).message)}</p><button class="btn btn-primary" data-retry>Réessayer</button></div></main>`;
    root.querySelector('[data-retry]').addEventListener('click', () => location.reload());
  }
}

const passwordFields = (autocomplete) => `
  <div class="field"><label for="password">Mot de passe</label><input class="input" id="password" name="password" type="password" autocomplete="${autocomplete}" minlength="8" required /><p class="hint">Au moins 8 caractères.</p></div>
  <div class="field"><label for="password2">Confirmer le mot de passe</label><input class="input" id="password2" name="password2" type="password" autocomplete="${autocomplete}" minlength="8" required /></div>`;

function checkNewPassword(f) {
  const pw = String(f.get('password') || '');
  if (pw.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.');
  if (pw !== String(f.get('password2') || '')) throw new Error('Les deux mots de passe ne sont pas identiques.');
  return pw;
}

/**
 * The public pages keep the catalogue in the browser for a few minutes (store/index.js). After any
 * change saved here, that copy is cleared so the site shows the change at once in this browser.
 */
const WRITES = /^(save|delete|update|add|remove|upload|reset|create)/;
function withCacheClearing(api) {
  return new Proxy(api, {
    get(target, key) {
      const value = target[key];
      if (typeof value !== 'function' || !WRITES.test(String(key))) return value;
      return (...args) => {
        const result = value.apply(target, args);
        Promise.resolve(result).then(clearCache, clearCache);
        return result;
      };
    },
  });
}

const NO_ACCESS = 'Vous n’avez pas accès à l’administration : cette adresse n’a pas été ajoutée par le propriétaire du site.';

/**
 * Sign-in without e-mail, in two steps:
 *  1. "email": the person types their address; the database says whether it is in the team.
 *  2. "password" (account already created) or "create" (first visit: choose a password).
 * Addresses the owner has not added in Équipe get NO_ACCESS; the database also refuses them on its
 * own (only_invited_signups, RLS), whatever is done in the browser.
 */
function renderLogin(step = 'email', { error = '', info = '', email = '' } = {}) {
  const demo = !isSupabaseConfigured;
  if (demo) step = 'email';
  const screens = {
    email: ['Connexion', 'Indiquez l’adresse e-mail que le propriétaire du site a ajoutée dans Équipe.', 'Continuer'],
    password: ['Connexion', 'Tapez votre mot de passe.', 'Se connecter'],
    create: ['Créer votre mot de passe', 'Première connexion : choisissez le mot de passe que vous utiliserez à chaque fois.', 'Créer mon mot de passe et entrer'],
  };
  const [title, lead, submitLabel] = screens[step];
  const emailField = step === 'email'
    ? `<div class="field"><label for="email">Adresse e-mail</label><input class="input" id="email" name="email" type="email" autocomplete="username" inputmode="email" value="${esc(email)}" required /></div>`
    : `<div class="field"><span class="label">Adresse e-mail</span><div class="login-email"><span>${esc(email)}</span><button type="button" class="btn-link" data-step="email">Modifier</button></div>
       <input type="hidden" name="email" value="${esc(email)}" autocomplete="username" /></div>`;
  root.innerHTML = `
    <main class="login-wrap">
      <form class="login-card" data-login data-step-current="${step}" novalidate>
        ${BRAND}
        <div><h1>${title}</h1><p class="product-note">${demo ? 'Gérez les produits, les catégories, l’équipe et les réglages du site.' : lead}</p></div>
        ${demo ? `<p class="notice notice--warn"><strong>Mode démo.</strong> Supabase n’est pas encore connecté : les modifications sont enregistrées dans ce navigateur uniquement et ne sont pas visibles des visiteurs. Voir README › Supabase pour passer en ligne.</p>` : ''}
        ${error ? `<p class="notice notice--error" role="alert">${esc(error)}</p>` : ''}
        ${info ? `<p class="notice" role="status">${esc(info)}</p>` : ''}
        ${demo ? '' : emailField}
        ${step === 'password' ? `<div class="field"><label for="password">Mot de passe</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required /></div>` : ''}
        ${step === 'create' ? passwordFields('new-password') : ''}
        <button class="btn btn-primary btn-block" type="submit">${demo ? 'Entrer en mode démo' : submitLabel}</button>
        ${step === 'password' ? '<p class="hint login-hint">Mot de passe oublié ? Demandez au propriétaire du site de le réinitialiser dans <strong>Équipe</strong> : vous pourrez ensuite en créer un nouveau ici.</p>' : ''}
        <a class="link-arrow" href="/">← Retour au site</a>
      </form>
    </main>`;
  const form = root.querySelector('[data-login]');
  addPasswordToggles(form);
  form.querySelector('[data-step]')?.addEventListener('click', () => {
    renderLogin('email', { email });
    root.querySelector('#email')?.focus();
  });
  (form.querySelector('#password') || form.querySelector('#email'))?.focus({ preventScroll: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Un instant…';
    const f = new FormData(form);
    const mail = String(f.get('email') || '').trim().toLowerCase();
    try {
      if (demo) {
        await ctx.api.signIn('', '');
        return await boot();
      }
      if (!mail) throw new Error('Indiquez votre adresse e-mail.');
      if (step === 'email') {
        const status = await ctx.api.accountStatus(mail);
        if (status === 'none') return renderLogin('email', { email: mail, error: NO_ACCESS });
        if (status === 'unconfirmed') {
          return renderLogin('email', { email: mail, error: 'Ce compte vient de l’ancienne connexion par e-mail et n’a jamais été confirmé. Demandez au propriétaire de cliquer sur « Réinitialiser le mot de passe » dans Équipe, puis revenez créer votre mot de passe.' });
        }
        return renderLogin(status === 'invited' ? 'create' : 'password', { email: mail });
      }
      if (step === 'create') {
        await ctx.api.createAccount(mail, checkNewPassword(f));
        toast('Mot de passe créé. Bienvenue !');
        return await boot();
      }
      if (!f.get('password')) throw new Error('Indiquez votre mot de passe.');
      await ctx.api.signIn(mail, String(f.get('password')));
      await boot();
    } catch (err) {
      const e2 = friendlyError(err);
      // Someone created the password in the meantime: ask for it instead.
      renderLogin(e2.code === 'exists' ? 'password' : step, { email: mail, error: e2.message });
    }
  });
}

/** "Mon compte": the signed-in person changes their own password (no e-mail needed). */
function renderAccount(view) {
  view.innerHTML = `
    <div class="admin-head"><div><h1>Mon compte</h1><p>${esc(ctx.email)} · ${esc(roleLabel(ctx.role))}</p></div></div>
    <form class="panel form-grid" data-newpw novalidate>
      <h2>Changer mon mot de passe</h2>
      ${passwordFields('new-password').replace('>Mot de passe<', '>Nouveau mot de passe<')}
      <div class="toolbar-row toolbar-row--end"><button class="btn btn-primary btn-sm" type="submit">Enregistrer le mot de passe</button></div>
    </form>`;
  addPasswordToggles(view);
  const form = view.querySelector('[data-newpw]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await ctx.api.updatePassword(checkNewPassword(new FormData(form)));
      form.reset();
      toast('Mot de passe enregistré.');
    } catch (err) {
      toast(friendlyError(err).message);
    } finally {
      btn.disabled = false;
    }
  });
  return null;
}

async function signOut() {
  await ctx.api.signOut();
  location.hash = '';
  location.reload();
}

const NAV = [
  { id: 'dashboard', label: 'Tableau de bord', short: 'Accueil', icon: 'dashboard' },
  { id: 'products', label: 'Produits', icon: 'products' },
  { id: 'categories', label: 'Catégories', icon: 'categories', owner: true },
  { id: 'team', label: 'Équipe', icon: 'team', owner: true },
  { id: 'settings', label: 'Réglages', icon: 'settings', owner: true },
];
const OWNER_ONLY = NAV.filter((n) => n.owner).map((n) => n.id);

function renderShell() {
  const nav = NAV.filter((n) => !n.owner || ctx.isOwner());
  const links = (short) => nav.map((n) => `<a href="#/${n.id}" data-nav="${n.id}">${adminIcons[n.icon]}<span>${short ? n.short || n.label : n.label}</span></a>`).join('');
  const demo = ctx.api.mode === 'demo';
  root.innerHTML = `
    <div class="admin-shell">
      <aside class="admin-sidebar" aria-label="Menu de l’administration">
        <a class="brand" href="#/dashboard"><img class="brand-emblem" src="/assets/images/brand/cv-emvora-emblem-96.webp" alt="" width="44" height="44" /><span class="brand-text"><span class="brand-name">CV-EMVORA</span><span class="brand-tag">Administration</span></span></a>
        <nav aria-label="Administration">${links(false)}</nav>
        <div class="side-foot">
          <span>${esc(ctx.email)} · ${esc(roleLabel(ctx.role))}</span>
          <a class="link-arrow" href="/" target="_blank" rel="noopener">Voir le site ↗</a>
        </div>
      </aside>
      <div>
        <header class="admin-topbar">
          <span class="brand-name">CV-EMVORA</span>
          <div class="top-actions">
            <span class="mode-badge ${demo ? 'demo' : ''}" title="${demo ? 'Modifications enregistrées dans ce navigateur uniquement' : 'Connecté à Supabase'}">${demo ? 'Démo' : 'En ligne'}</span>
            <a class="btn btn-ghost-light" href="/" target="_blank" rel="noopener">Site ↗</a>
            <button class="btn btn-ghost-light" type="button" data-signout>Déconnexion</button>
          </div>
        </header>
        ${demo ? `<div class="demo-banner" role="note">
          <p><strong>Mode démo :</strong> les modifications sont enregistrées dans ce navigateur uniquement et ne sont pas encore visibles des visiteurs.</p>
          <a class="btn btn-sm btn-outline" href="#/settings/data">Exporter mes modifications</a>
        </div>` : ''}
        <main class="admin-main" id="admin-view" tabindex="-1"></main>
      </div>
      <nav class="admin-tabs" aria-label="Administration (mobile)">${links(true)}</nav>
    </div>`;
  root.querySelectorAll('[data-signout]').forEach((b) => b.addEventListener('click', signOut));
}

async function route() {
  const view = document.getElementById('admin-view');
  if (!view) return;
  if (destroyView) { await destroyView(); destroyView = null; }
  const [, section = 'dashboard', param] = location.hash.replace(/^#/, '').split('/');
  document.querySelectorAll('[data-nav]').forEach((a) => {
    a.toggleAttribute('aria-current', a.dataset.nav === section);
    if (a.dataset.nav === section) a.setAttribute('aria-current', 'page');
  });
  if (OWNER_ONLY.includes(section) && !ctx.isOwner()) {
    view.innerHTML = '<p class="notice notice--warn">Seul un propriétaire peut gérer cette section.</p>';
    return;
  }
  try {
    switch (section) {
      case 'products':
        destroyView = param ? await renderProductForm(view, ctx, param) : await renderProducts(view, ctx);
        break;
      case 'categories': destroyView = await renderCategories(view, ctx); break;
      case 'team': destroyView = await renderTeam(view, ctx); break;
      case 'settings': destroyView = await renderSettings(view, ctx, param); break;
      case 'account': destroyView = renderAccount(view); break;
      default: destroyView = await renderDashboard(view, ctx);
    }
  } catch (e) {
    console.error(e);
    view.innerHTML = `<p class="notice notice--error">${esc(friendlyError(e).message)}</p>`;
  }
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

window.addEventListener('unhandledrejection', (e) => toast(friendlyError(e.reason).message));
boot();
