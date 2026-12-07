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
import { normalizeEmail, checkRole } from './team.js';

const DB_KEY = 'cv-emvora-demo-db-v1';
const SESSION_KEY = 'cv-emvora-demo-session';
const DEMO_EMAIL = 'demo@localhost';

const now = () => new Date().toISOString();
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

async function loadSeed() {
  const res = await fetch('/data/seed.json', { cache: 'no-cache' });
  if (!res.ok) throw new StoreError('Impossible de charger le catalogue.');
  return res.json();
}

export const EXPORT_FORMAT = 'cv-emvora-catalogue';
const ACCEPTED_FORMATS = [EXPORT_FORMAT, 'victorien-catalogue'];

/** Checks a demo export before it replaces the browser data (also used by scripts/import-demo-export.mjs). */
export function validateExport(data) {
  const bad = (msg) => { throw new StoreError(`Ce fichier ne peut pas être importé : ${msg}.`); };
  if (!data || typeof data !== 'object') bad("ce n'est pas un export du catalogue CV-EMVORA");
  if (data.format && !ACCEPTED_FORMATS.includes(data.format)) bad("ce n'est pas un export du catalogue CV-EMVORA");
  const { settings, categories, products } = data;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) bad('les réglages sont absents');
  if (!Array.isArray(categories) || !Array.isArray(products)) bad('les catégories ou les produits sont absents');
  const catIds = new Set();
  for (const c of categories) {
    if (!c?.id || !c.name || !c.slug || !['lifestyle', 'agriculture'].includes(c.branch)) bad(`la catégorie « ${c?.name ?? '?'} » est incomplète`);
    catIds.add(c.id);
  }
  const slugs = new Set();
  for (const p of products) {
    if (!p?.id || !p.name || !p.slug) bad(`le produit « ${p?.name ?? '?'} » est incomplet`);
    if (!catIds.has(p.category_id)) bad(`le produit « ${p.name} » n'a pas de catégorie valide`);
    if (slugs.has(p.slug)) bad(`le slug « ${p.slug} » est utilisé deux fois`);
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
      throw new StoreError('Le stockage du navigateur est plein. En mode démo, les images sont gardées dans le navigateur : retirez quelques images ou connectez Supabase.');
    }
  }

  const isSignedIn = () => sessionStorage.getItem(SESSION_KEY) === 'owner';
  const requireAdmin = () => { if (!isSignedIn()) throw new StoreError('Veuillez vous connecter.', 'forbidden'); };

  function team() {
    if (!Array.isArray(db.team) || !db.team.length) {
      db.team = [{ email: DEMO_EMAIL, role: 'owner', invited_by: null, created_at: now() }];
    }
    return db.team;
  }
  function requireOwner() {
    requireAdmin();
    if (!team().some((m) => m.email === DEMO_EMAIL && m.role === 'owner')) throw new StoreError("Seul un propriétaire peut gérer l'équipe.", 'forbidden');
  }
  function keepOneOwner(next) {
    if (!next.some((m) => m.role === 'owner')) throw new StoreError('Il doit toujours rester au moins un propriétaire.', 'last_owner');
  }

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
    async getSession() { return isSignedIn() ? { user: { email: DEMO_EMAIL } } : null; },
    async signIn() {
      sessionStorage.setItem(SESSION_KEY, 'owner');
      return { user: { email: DEMO_EMAIL } };
    },
    async signOut() { sessionStorage.removeItem(SESSION_KEY); },
    async getRole() {
      if (!isSignedIn()) return null;
      await getDb();
      return team().find((m) => m.email === DEMO_EMAIL)?.role ?? 'owner';
    },
    onAuthChange() { return () => {}; },
    isRecovery() { return false; },
    async signUp() {
      throw new StoreError("En mode démo, il n'y a pas de vrais comptes : cliquez simplement sur « Se connecter ».", 'demo');
    },
    async resetPassword() {
      throw new StoreError("En mode démo, il n'y a pas de mot de passe : cliquez simplement sur « Se connecter ».", 'demo');
    },
    async updatePassword() { /* nothing to change in demo mode */ },

    /* ---------- team (demo: stored in this browser only) ---------- */
    async listTeam() {
      requireOwner();
      return team().map((m) => ({ ...m, status: m.email === DEMO_EMAIL ? 'active' : 'invited', is_you: m.email === DEMO_EMAIL }));
    },
    async addAdmin(email, role) {
      requireOwner();
      const clean = normalizeEmail(email);
      if (team().some((m) => m.email === clean)) throw new StoreError('Cette adresse fait déjà partie de l’équipe.', 'duplicate');
      db.team.push({ email: clean, role: checkRole(role), invited_by: DEMO_EMAIL, created_at: now() });
      persist();
    },
    async updateAdminRole(email, role) {
      requireOwner();
      const next = team().map((m) => (m.email === email ? { ...m, role: checkRole(role) } : m));
      keepOneOwner(next);
      db.team = next;
      persist();
    },
    async removeAdmin(email) {
      requireOwner();
      const next = team().filter((m) => m.email !== email);
      keepOneOwner(next);
      db.team = next;
      persist();
    },

    /* ---------- products ---------- */
    async saveProduct(input) {
      requireAdmin();
      await getDb();
      const category = db.categories.find((c) => c.id === input.category_id);
      if (!category) throw new StoreError('Choisissez une catégorie.');
      if (category.branch !== input.branch) throw new StoreError("Cette catégorie n'appartient pas à l'univers choisi.");
      const slug = slugify(input.slug || input.name);
      if (!input.name?.trim()) throw new StoreError('Le nom du produit est obligatoire.');
      if (db.products.some((p) => p.slug === slug && p.id !== input.id)) {
        throw new StoreError('Ce slug est déjà utilisé. Choisissez-en un autre.', 'duplicate');
      }
      const { category: _category, ...fields } = input;
      const row = { ...fields, slug, updated_at: now() };
      if (input.id) {
        const i = db.products.findIndex((p) => p.id === input.id);
        if (i < 0) throw new StoreError('Produit introuvable.');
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
      if (!input.name?.trim()) throw new StoreError('Le nom de la catégorie est obligatoire.');
      if (db.categories.some((c) => c.slug === slug && c.id !== input.id)) {
        throw new StoreError('Ce slug est déjà utilisé. Choisissez-en un autre.', 'duplicate');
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
      if (count) throw new StoreError(`Cette catégorie contient encore ${count} produit(s). Déplacez-les ou supprimez-les d'abord.`, 'in_use');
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
      db = { ...checked, team: db?.team };
      persist();
    },

    async resetDemo() {
      localStorage.removeItem(DB_KEY);
      db = null;
    },
  };
}
