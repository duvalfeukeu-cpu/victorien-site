/**
 * Production backend: Supabase (PostgreSQL + Auth + Storage).
 * Uses the public anon key only. What each visitor may read or write is
 * decided by Row Level Security policies in supabase/schema.sql:
 *   - visitors: published products, categories and public settings (read only)
 *   - administrators listed in admin_users: full management
 */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, STORAGE_BUCKET } from '../config.js';
import { friendlyError, StoreError } from './errors.js';
import { optimizeImage } from './image.js';
import { slugify } from '../utils.js';
import { normalizeEmail, checkRole } from './team.js';

const PRODUCT_SELECT = '*, category:categories(id,name,slug,branch,is_service)';
const PRODUCT_FIELDS = ['name', 'slug', 'description', 'price', 'currency', 'main_image', 'images', 'category_id', 'branch', 'availability', 'featured', 'status'];
const CATEGORY_FIELDS = ['name', 'slug', 'branch', 'description', 'cover_image', 'is_service', 'sort_order'];
const SETTINGS_FIELDS = ['business_name', 'whatsapp_number', 'email', 'phone', 'location', 'currency', 'facebook_url', 'instagram_url', 'tiktok_url', 'contact_note'];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));

/** A stored sign-in that can no longer be used (expired and not refreshable, user deleted…). */
const isStaleSession = (error) => error && (error.status === 401 || /jwt|token/i.test(error.message || '') || error.code === 'PGRST301' || error.code === 'PGRST303');

function unwrap({ data, error }) {
  if (error) throw friendlyError(error);
  return data;
}

export function createSupabaseBackend() {
  // The e-mail link (first sign-in or forgotten password) lands on /admin/#access_token=…&type=…
  // Read it before the client consumes the hash: the person then chooses a password.
  let recovery = typeof location !== 'undefined' && /type=(recovery|magiclink|signup|invite)/.test(location.hash);
  const adminUrl = () => `${location.origin}/admin/`;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  /**
   * Runs a query. If the browser still holds an old sign-in (e.g. "JWT expired" after the account
   * was recreated), it is refreshed or dropped, and the query is sent again: visitors keep seeing
   * the catalogue, administrators are simply asked to sign in again.
   */
  async function run(query) {
    let res = await query;
    if (isStaleSession(res.error)) {
      const { error } = await sb.auth.refreshSession();
      if (error) await sb.auth.signOut({ scope: 'local' });
      res = await query;
    }
    return unwrap(res);
  }

  const publicPrefix = `/storage/v1/object/public/${STORAGE_BUCKET}/`;

  return {
    mode: 'supabase',
    client: sb,

    async fetchSettings() {
      return await run(sb.from('settings').select('*').eq('id', 1).maybeSingle());
    },
    async fetchCategories() {
      return await run(sb.from('categories').select('*').order('sort_order'));
    },
    async fetchProducts({ includeDrafts = false } = {}) {
      let q = sb.from('products').select(PRODUCT_SELECT).order('created_at', { ascending: false });
      if (!includeDrafts) q = q.eq('status', 'published');
      return await run(q);
    },
    async fetchProductBySlug(slug) {
      // Drafts are only returned to signed-in administrators (RLS).
      return await run(sb.from('products').select(PRODUCT_SELECT).eq('slug', slug).maybeSingle());
    },

    /* ---------- auth ---------- */
    async getSession() {
      const { data } = await sb.auth.getSession();
      return data.session;
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw friendlyError(error);
      return data.session;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async getRole() {
      const { data: { user }, error } = await sb.auth.getUser();
      if (error || !user) {
        // Session no longer valid on the server: forget it so the sign-in screen is shown.
        await sb.auth.signOut({ scope: 'local' });
        return null;
      }
      // Matched on the confirmed email of the signed-in account (see admin_role() in schema.sql).
      return await run(sb.rpc('admin_role')) ?? null;
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') recovery = true;
        cb(session, event);
      });
      return () => data.subscription.unsubscribe();
    },
    /** True when the page was opened from the e-mail link: the person must choose a password. */
    isRecovery() { return recovery; },
    /**
     * First sign-in or forgotten password: e-mails a sign-in link. For a team member without an
     * account yet, the account is created when the link is used. The database refuses any e-mail
     * that the owner has not added in Équipe; that refusal is kept silent so that nobody can find
     * out by trying which addresses belong to the team.
     */
    async sendLoginLink(email) {
      const { error } = await sb.auth.signInWithOtp({
        email: normalizeEmail(email),
        options: { emailRedirectTo: adminUrl(), shouldCreateUser: true },
      });
      if (!error) return;
      const e = friendlyError(error);
      if (e.code === 'not_invited') return;
      throw e;
    },
    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw friendlyError(error);
      recovery = false;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    },

    /* ---------- team (owners only, enforced by RLS) ---------- */
    async listTeam() {
      return await run(sb.rpc('admin_team'));
    },
    async addAdmin(email, role) {
      const { error } = await sb.from('admin_users').insert({ email: normalizeEmail(email), role: checkRole(role) });
      if (error?.code === '23505') throw new StoreError('Cette adresse fait déjà partie de l’équipe.', 'duplicate');
      if (error?.code === '23514') throw new StoreError('Adresse e-mail invalide.', 'invalid_email');
      if (error) throw friendlyError(error);
    },
    async updateAdminRole(email, role) {
      await run(sb.from('admin_users').update({ role: checkRole(role) }).eq('email', email).select('email').single());
    },
    async removeAdmin(email) {
      await run(sb.from('admin_users').delete().eq('email', email).select('email').single());
    },

    /* ---------- products ---------- */
    async saveProduct(input) {
      const row = pick({ ...input, slug: slugify(input.slug || input.name) }, PRODUCT_FIELDS);
      const q = input.id
        ? sb.from('products').update(row).eq('id', input.id)
        : sb.from('products').insert(row);
      return await run(q.select(PRODUCT_SELECT).single());
    },
    async deleteProduct(id) {
      const product = await run(sb.from('products').select('main_image, images').eq('id', id).maybeSingle());
      await run(sb.from('products').delete().eq('id', id));
      // Best effort: remove the product's uploaded files from Storage.
      const urls = [product?.main_image, ...(product?.images || [])];
      await this.removeImages(urls);
    },
    async uploadImage(file) {
      const blob = await optimizeImage(file);
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `products/${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from(STORAGE_BUCKET).upload(path, blob, {
        contentType: blob.type,
        cacheControl: '31536000',
        upsert: false,
      });
      if (error) throw friendlyError(error);
      return sb.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
    },
    async removeImage(url) {
      await this.removeImages([url]);
    },
    async removeImages(urls) {
      const paths = urls
        .filter((u) => typeof u === 'string' && u.includes(publicPrefix))
        .map((u) => decodeURIComponent(u.split(publicPrefix)[1]));
      if (paths.length) await sb.storage.from(STORAGE_BUCKET).remove(paths);
    },

    /* ---------- categories ---------- */
    async saveCategory(input) {
      const row = pick({ ...input, slug: slugify(input.slug || input.name) }, CATEGORY_FIELDS);
      const q = input.id
        ? sb.from('categories').update(row).eq('id', input.id)
        : sb.from('categories').insert(row);
      return await run(q.select('*').single());
    },
    async deleteCategory(id) {
      const { count, error } = await sb.from('products').select('id', { count: 'exact', head: true }).eq('category_id', id);
      if (error) throw friendlyError(error);
      if (count) throw new StoreError(`Cette catégorie contient encore ${count} produit(s). Déplacez-les ou supprimez-les d'abord.`, 'in_use');
      await run(sb.from('categories').delete().eq('id', id));
    },

    /* ---------- settings ---------- */
    async saveSettings(input) {
      await run(sb.from('settings').update(pick(input, SETTINGS_FIELDS)).eq('id', 1).select('id').single());
    },
  };
}
