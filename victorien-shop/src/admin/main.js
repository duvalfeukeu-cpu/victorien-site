import { backend } from '../lib/store/index.js';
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
    ctx.api = await backend();
    if (!boot.listening) {
      boot.listening = true;
      // A "forgotten password" link signs the person in: ask for a new password first.
      ctx.api.onAuthChange((_session, event) => { if (event === 'PASSWORD_RECOVERY') renderNewPassword(); });
    }
    const session = await ctx.api.getSession();
    if (session && ctx.api.isRecovery()) return renderNewPassword();
    if (!session) return renderLogin();
    ctx.role = await ctx.api.getRole();
    // An expired or deleted sign-in is dropped by getRole(): ask to sign in again.
    if (!ctx.role && !(await ctx.api.getSession())) return renderLogin('signin', { info: 'Votre session a expiré. Reconnectez-vous.' });
    if (!ctx.role) return renderDenied(session.user?.email);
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
 * Sign-in screen with three modes: sign in, create an account (invited
 * administrators only, checked by the database) and forgotten password.
 */
function renderLogin(mode = 'signin', { error = '', info = '', email = '' } = {}) {
  const demo = !isSupabaseConfigured;
  if (demo) mode = 'signin';
  const titles = {
    signin: ['Connexion', 'Gérez les produits, les catégories, l’équipe et les réglages du site.'],
    signup: ['Créer mon compte', 'Réservé aux personnes que le propriétaire a ajoutées dans Équipe. Utilisez la même adresse e-mail.'],
    forgot: ['Mot de passe oublié', 'Indiquez votre adresse : vous recevrez un lien pour choisir un nouveau mot de passe.'],
  };
  const [title, lead] = titles[mode];
  const submitLabel = demo ? 'Entrer en mode démo' : { signin: 'Se connecter', signup: 'Créer mon compte', forgot: 'Envoyer le lien' }[mode];
  root.innerHTML = `
    <main class="login-wrap">
      <form class="login-card" data-login novalidate>
        ${BRAND}
        ${demo ? '' : `<div class="login-tabs" role="group" aria-label="Type de connexion">
          <button type="button" class="${mode === 'signin' ? 'is-active' : ''}" data-mode="signin" ${mode === 'signin' ? 'aria-pressed="true"' : 'aria-pressed="false"'}>Se connecter</button>
          <button type="button" class="${mode === 'signup' ? 'is-active' : ''}" data-mode="signup" ${mode === 'signup' ? 'aria-pressed="true"' : 'aria-pressed="false"'}>Créer mon compte</button>
        </div>`}
        <div><h1>${title}</h1><p class="product-note">${lead}</p></div>
        ${demo ? `<p class="notice notice--warn"><strong>Mode démo.</strong> Supabase n’est pas encore connecté : les modifications sont enregistrées dans ce navigateur uniquement et ne sont pas visibles des visiteurs. Voir README › Supabase pour passer en ligne.</p>` : ''}
        ${error ? `<p class="notice notice--error" role="alert">${esc(error)}</p>` : ''}
        ${info ? `<p class="notice" role="status">${esc(info)}</p>` : ''}
        ${demo ? '' : `
        <div class="field"><label for="email">Adresse e-mail</label><input class="input" id="email" name="email" type="email" autocomplete="username" value="${esc(email)}" required /></div>
        ${mode === 'signin' ? `<div class="field"><label for="password">Mot de passe</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required /></div>` : ''}
        ${mode === 'signup' ? passwordFields('new-password') : ''}`}
        <button class="btn btn-primary btn-block" type="submit">${submitLabel}</button>
        ${demo ? '' : mode === 'signin'
          ? '<button type="button" class="btn-link" data-mode="forgot">Mot de passe oublié ?</button>'
          : '<button type="button" class="btn-link" data-mode="signin">← Retour à la connexion</button>'}
        <a class="link-arrow" href="/">← Retour au site</a>
      </form>
    </main>`;
  const form = root.querySelector('[data-login]');
  addPasswordToggles(form);
  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    renderLogin(b.dataset.mode, { email: form.email?.value || email });
    root.querySelector('#email')?.focus();
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Un instant…';
    const f = new FormData(form);
    const mail = String(f.get('email') || '').trim();
    try {
      if (!demo && !mail) throw new Error('Indiquez votre adresse e-mail.');
      if (mode === 'forgot') {
        await ctx.api.resetPassword(mail);
        return renderLogin('signin', { email: mail, info: 'Si un compte existe pour cette adresse, un e-mail vient de vous être envoyé. Ouvrez le lien qu’il contient pour choisir un nouveau mot de passe.' });
      }
      if (mode === 'signup') {
        const { needsConfirmation } = await ctx.api.signUp(mail, checkNewPassword(f));
        if (needsConfirmation) {
          return renderLogin('signin', { email: mail, info: 'Compte créé. Ouvrez l’e-mail de confirmation que vous venez de recevoir et cliquez sur le lien : vous arriverez directement dans l’administration.' });
        }
        return boot();
      }
      if (!demo && !f.get('password')) throw new Error('Indiquez votre mot de passe.');
      await ctx.api.signIn(mail, String(f.get('password') || ''));
      await boot();
    } catch (err) {
      renderLogin(mode, { email: mail, error: friendlyError(err).message });
    }
  });
}

function renderNewPassword(error = '') {
  root.innerHTML = `
    <main class="login-wrap">
      <form class="login-card" data-newpw novalidate>
        ${BRAND}
        <div><h1>Nouveau mot de passe</h1><p class="product-note">Choisissez le mot de passe que vous utiliserez pour vous connecter.</p></div>
        ${error ? `<p class="notice notice--error" role="alert">${esc(error)}</p>` : ''}
        ${passwordFields('new-password')}
        <button class="btn btn-primary btn-block" type="submit">Enregistrer et continuer</button>
      </form>
    </main>`;
  addPasswordToggles(root);
  root.querySelector('[data-newpw]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await ctx.api.updatePassword(checkNewPassword(new FormData(e.target)));
      toast('Mot de passe enregistré.');
      await boot();
    } catch (err) {
      renderNewPassword(friendlyError(err).message);
    }
  });
}

function renderDenied(email) {
  root.innerHTML = `
    <main class="login-wrap"><div class="login-card">
      ${BRAND}
      <h1>Accès refusé</h1>
      <p class="notice notice--error">Le compte ${esc(email || '')} n’a pas (ou plus) accès à l’administration. Demandez au propriétaire du site de vous ajouter dans Équipe.</p>
      <button class="btn btn-primary" data-signout>Se déconnecter</button>
    </div></main>`;
  root.querySelector('[data-signout]').addEventListener('click', signOut);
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
