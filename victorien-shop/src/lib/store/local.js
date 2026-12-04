/**
 * DEMO backend, used only while Supabase is not configured.
 *
 * - Public pages read the seed catalogue (public/data/seed.json).
 * - The admin "demo mode" saves changes in THIS browser only (localStorage).
 *   Nothing is shared with other visitors, so this is a preview tool, not a
 *   security boundary. Production uses Supabase Auth + Row Level Security.
 */
import { StoreError } from './errors.js';
import { optimizeImage, blobToDataUrl } from './image.js';
import { slugify } from '../utils.js';

const DB_KEY = 'victorien-demo-db-v1';
const SESSION_KEY = 'victorien-demo-session';

const now = () => new Date().toISOString();
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

async function loadSeed() {
  const res = await fetch('/data/seed.json', { cache: 'no-cache' });
  if (!res.ok) throw new StoreError('Could not load the catalogue.');
  return res.json();
}

export const EXPORT_FORMAT = 'victorien-catalogue';

/** Checks a demo export before it replaces the browser data (also used by scripts/import-demo-export.mjs). */
export function validateExport(data) {
  const bad = (msg) => { throw new StoreError(`This file cannot be imported: ${msg}.`); };
  if (!data || typeof data !== 'object') bad('it is not a VICTORIEN export');
  if (data.format && data.format !== EXPORT_FORMAT) bad('it is not a VICTORIEN export');
  const { settings, categories, products } = data;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) bad('settings are missing');
  if (!Array.isArray(categories) || !Array.isArray(products)) bad('categories or products are missing');
  const catIds = new Set();
  for (const c of categories) {
    if (!c?.id || !c.name || !c.slug || !['lifestyle', 'agriculture'].includes(c.branch)) bad(`category “${c?.name ?? '?'}” is incomplete`);
    catIds.add(c.id);
  }
  const slugs = new Set();
  for (const p of products) {
    if (!p?.id || !p.name || !p.slug) bad(`product “${p?.name ?? '?'}” is incomplete`);
    if (!catIds.has(p.category_id)) bad(`product “${p.name}” has no valid category`);
    if (slugs.has(p.slug)) bad(`the slug “${p.slug}” is used twice`);
    slugs.add(p.slug);
  }
  return { settings, categories, products };
}

export function createLocalBackend() {
  let db;

  async function getDb() {
    if (db) return db;
    try {
      const saved = localStorage.getItem(DB_KEY);
      if (saved) db = JSON.parse(saved);
    } catch { /* ignore corrupted demo data */ }
    if (!db) db = await loadSeed();
    return db;
  }

  function persist() {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      throw new StoreError('Browser storage is full. In demo mode, images are stored in the browser: remove some images or connect Supabase.');
    }
  }

  const isSignedIn = () => sessionStorage.getItem(SESSION_KEY) === 'owner';
  const requireAdmin = () => { if (!isSignedIn()) throw new StoreError('Please sign in.', 'forbidden'); };

  function withCategory(p) {
    const category = db.categories.find((c) => c.id === p.category_id) || null;
    return { ...p, images: p.images || [], category };
  }

  return {
    mode: 'demo',

    async fetchSettings() { return (await getDb()).settings; },
    async fetchCategories() { return structuredClone((await getDb()).categories); },
    async fetchProducts({ includeDrafts = false } = {}) {
      await getDb();
      const canSeeDrafts = includeDrafts && isSignedIn();
      return db.products.filter((p) => canSeeDrafts || p.status === 'published').map(withCategory);
    },
    async fetchProductBySlug(slug) {
      await getDb();
      const p = db.products.find((x) => x.slug === slug);
      if (!p || (p.status !== 'published' && !isSignedIn())) return null;
      return withCategory(p);
    },

    /* ---------- auth (demo) ---------- */
    async getSession() { return isSignedIn() ? { user: { email: 'demo@localhost' } } : null; },
    async signIn() {
      sessionStorage.setItem(SESSION_KEY, 'owner');
      return { user: { email: 'demo@localhost' } };
    },
    async signOut() { sessionStorage.removeItem(SESSION_KEY); },
    async getRole() { return isSignedIn() ? 'owner' : null; },
    onAuthChange() { return () => {}; },

    /* ---------- products ---------- */
    async saveProduct(input) {
      requireAdmin();
      await getDb();
      const category = db.categories.find((c) => c.id === input.category_id);
      if (!category) throw new StoreError('Please choose a category.');
      if (category.branch !== input.branch) throw new StoreError('The category does not belong to the selected business branch.');
      const slug = slugify(input.slug || input.name);
      if (!input.name?.trim()) throw new StoreError('Product name is required.');
      if (db.products.some((p) => p.slug === slug && p.id !== input.id)) {
        throw new StoreError('This slug is already used. Please choose another one.', 'duplicate');
      }
      const { category: _category, ...fields } = input;
      const row = { ...fields, slug, updated_at: now() };
      if (input.id) {
        const i = db.products.findIndex((p) => p.id === input.id);
        if (i < 0) throw new StoreError('Product not found.');
        db.products[i] = { ...db.products[i], ...row };
      } else {
        db.products.push({ ...row, id: uuid(), created_at: now() });
      }
      persist();
      return withCategory(db.products.find((p) => p.slug === slug));
    },
    async deleteProduct(id) {
      requireAdmin();
      await getDb();
      db.products = db.products.filter((p) => p.id !== id);
      persist();
    },
    async uploadImage(file) {
      requireAdmin();
      const blob = await optimizeImage(file, { maxSize: 1200, quality: 0.78 });
      return blobToDataUrl(blob);
    },
    async removeImage() { /* inline images disappear with the product */ },

    /* ---------- categories ---------- */
    async saveCategory(input) {
      requireAdmin();
      await getDb();
      const slug = slugify(input.slug || input.name);
      if (!input.name?.trim()) throw new StoreError('Category name is required.');
      if (db.categories.some((c) => c.slug === slug && c.id !== input.id)) {
        throw new StoreError('This slug is already used. Please choose another one.', 'duplicate');
      }
      const row = { ...input, slug, updated_at: now() };
      if (input.id) {
        const i = db.categories.findIndex((c) => c.id === input.id);
        db.categories[i] = { ...db.categories[i], ...row };
        // Same behaviour as the database (ON UPDATE CASCADE): products follow their category's branch.
        db.products.forEach((p) => { if (p.category_id === input.id) p.branch = row.branch; });
      } else {
        db.categories.push({ ...row, id: uuid(), created_at: now() });
      }
      persist();
    },
    async deleteCategory(id) {
      requireAdmin();
      await getDb();
      const count = db.products.filter((p) => p.category_id === id).length;
      if (count) throw new StoreError(`This category still contains ${count} product(s). Move or delete them first.`, 'in_use');
      db.categories = db.categories.filter((c) => c.id !== id);
      persist();
    },

    /* ---------- settings ---------- */
    async saveSettings(input) {
      requireAdmin();
      await getDb();
      db.settings = { ...db.settings, ...input };
      persist();
    },

    /* ---------- demo data transfer ---------- */
    /** Everything changed in demo mode, in the same format as public/data/seed.json. */
    async exportData() {
      requireAdmin();
      const { settings, categories, products } = await getDb();
      return { format: EXPORT_FORMAT, version: 1, exported_at: now(), settings, categories, products: products.map(({ category: _c, ...p }) => p) };
    },
    async importData(data) {
      requireAdmin();
      const checked = validateExport(data);
      db = checked;
      persist();
    },

    async resetDemo() {
      localStorage.removeItem(DB_KEY);
      db = null;
    },
  };
}
