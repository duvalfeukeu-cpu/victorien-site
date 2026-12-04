import '../styles/admin.css';
import { backend } from '../lib/store/index.js';
import { isSupabaseConfigured } from '../lib/config.js';
import { esc, toast } from '../lib/utils.js';
import { friendlyError } from '../lib/store/errors.js';
import { adminIcons } from './ui.js';
import { renderDashboard } from './views/dashboard.js';
import { renderProducts } from './views/products.js';
import { renderProductForm } from './views/productForm.js';
import { renderCategories } from './views/categories.js';
import { renderSettings } from './views/settings.js';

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

async function boot() {
  try {
    ctx.api = await backend();
    const session = await ctx.api.getSession();
    if (!session) return renderLogin();
    ctx.role = await ctx.api.getRole();
    if (!ctx.role) return renderDenied(session.user?.email);
    ctx.email = session.user?.email || '';
    await ctx.reload();
    renderShell();
    window.addEventListener('hashchange', route);
    route();
  } catch (e) {
    console.error(e);
    root.innerHTML = `<main class="login-wrap"><div class="login-card"><p class="notice notice--error">${esc(friendlyError(e).message)}</p><button class="btn btn-primary" data-retry>Retry</button></div></main>`;
    root.querySelector('[data-retry]').addEventListener('click', () => location.reload());
  }
}

function renderLogin(error = '') {
  const demo = !isSupabaseConfigured;
  root.innerHTML = `
    <main class="login-wrap">
      <form class="login-card" data-login novalidate>
        <span class="brand-name">VICTORIEN</span>
        <div><h1>Admin sign in</h1><p class="product-note">Manage products, categories and settings.</p></div>
        ${demo ? `<p class="notice notice--warn"><strong>Demo mode.</strong> Supabase is not connected yet, so changes are saved only in this browser and are not visible to visitors. See README › Supabase setup to go live.</p>` : ''}
        ${error ? `<p class="notice notice--error" role="alert">${esc(error)}</p>` : ''}
        ${demo ? '' : `
        <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" autocomplete="username" required /></div>
        <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required /></div>`}
        <button class="btn btn-primary btn-block" type="submit">${demo ? 'Enter demo mode' : 'Sign in'}</button>
        <a class="link-arrow" href="/">← Back to the website</a>
      </form>
    </main>`;
  root.querySelector('[data-login]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      const f = new FormData(e.target);
      if (!demo && (!f.get('email') || !f.get('password'))) throw new Error('Please enter your email and password.');
      await ctx.api.signIn(String(f.get('email') || '').trim(), String(f.get('password') || ''));
      await boot();
    } catch (err) {
      renderLogin(friendlyError(err).message);
    }
  });
}

function renderDenied(email) {
  root.innerHTML = `
    <main class="login-wrap"><div class="login-card">
      <span class="brand-name">VICTORIEN</span>
      <h1>Access denied</h1>
      <p class="notice notice--error">The account ${esc(email || '')} is not an administrator. Ask the site owner to grant you access.</p>
      <button class="btn btn-primary" data-signout>Sign out</button>
    </div></main>`;
  root.querySelector('[data-signout]').addEventListener('click', signOut);
}

async function signOut() {
  await ctx.api.signOut();
  location.hash = '';
  location.reload();
}

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'products', label: 'Products', icon: 'products' },
  { id: 'categories', label: 'Categories', icon: 'categories', owner: true },
  { id: 'settings', label: 'Settings', icon: 'settings', owner: true },
];

function renderShell() {
  const nav = NAV.filter((n) => !n.owner || ctx.isOwner());
  const links = nav.map((n) => `<a href="#/${n.id}" data-nav="${n.id}">${adminIcons[n.icon]}<span>${n.label}</span></a>`).join('');
  const demo = ctx.api.mode === 'demo';
  root.innerHTML = `
    <div class="admin-shell">
      <aside class="admin-sidebar" aria-label="Admin sidebar">
        <a class="brand" href="#/dashboard"><span class="brand-name">VICTORIEN</span><span class="brand-tag">Administration</span></a>
        <nav aria-label="Admin">${links}</nav>
        <div class="side-foot">
          <span>${esc(ctx.email)} · ${esc(ctx.role)}</span>
          <a class="link-arrow" href="/" target="_blank" rel="noopener">View website ↗</a>
        </div>
      </aside>
      <div>
        <header class="admin-topbar">
          <span class="brand-name">VICTORIEN</span>
          <div class="top-actions">
            <span class="mode-badge ${demo ? 'demo' : ''}" title="${demo ? 'Changes are stored in this browser only' : 'Connected to Supabase'}">${demo ? 'Demo' : 'Live'}</span>
            <a class="btn btn-ghost-light" href="/" target="_blank" rel="noopener">Site ↗</a>
            <button class="btn btn-ghost-light" type="button" data-signout>Sign out</button>
          </div>
        </header>
        ${demo ? `<div class="demo-banner" role="note">
          <p><strong>Demo mode:</strong> changes are saved in this browser only and are not visible to visitors yet.</p>
          <a class="btn btn-sm btn-outline" href="#/settings/data">Export my changes</a>
        </div>` : ''}
        <main class="admin-main" id="admin-view" tabindex="-1"></main>
      </div>
      <nav class="admin-tabs" aria-label="Admin">${links}</nav>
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
  const ownerOnly = ['categories', 'settings'].includes(section);
  if (ownerOnly && !ctx.isOwner()) {
    view.innerHTML = '<p class="notice notice--warn">Only the owner account can manage this section.</p>';
    return;
  }
  try {
    switch (section) {
      case 'products':
        destroyView = param ? await renderProductForm(view, ctx, param) : await renderProducts(view, ctx);
        break;
      case 'categories': destroyView = await renderCategories(view, ctx); break;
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
