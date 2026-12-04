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

const PRODUCT_SELECT = '*, category:categories(id,name,slug,branch,is_service)';
const PRODUCT_FIELDS = ['name', 'slug', 'description', 'price', 'currency', 'main_image', 'images', 'category_id', 'branch', 'availability', 'featured', 'status'];
const CATEGORY_FIELDS = ['name', 'slug', 'branch', 'description', 'cover_image', 'is_service', 'sort_order'];
const SETTINGS_FIELDS = ['business_name', 'whatsapp_number', 'email', 'phone', 'location', 'currency', 'facebook_url', 'instagram_url', 'tiktok_url', 'contact_note'];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));

function unwrap({ data, error }) {
  if (error) throw friendlyError(error);
  return data;
}

export function createSupabaseBackend() {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  const publicPrefix = `/storage/v1/object/public/${STORAGE_BUCKET}/`;

  return {
    mode: 'supabase',
    client: sb,

    async fetchSettings() {
      return unwrap(await sb.from('settings').select('*').eq('id', 1).maybeSingle());
    },
    async fetchCategories() {
      return unwrap(await sb.from('categories').select('*').order('sort_order'));
    },
    async fetchProducts({ includeDrafts = false } = {}) {
      let q = sb.from('products').select(PRODUCT_SELECT).order('created_at', { ascending: false });
      if (!includeDrafts) q = q.eq('status', 'published');
      return unwrap(await q);
    },
    async fetchProductBySlug(slug) {
      // Drafts are only returned to signed-in administrators (RLS).
      return unwrap(await sb.from('products').select(PRODUCT_SELECT).eq('slug', slug).maybeSingle());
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
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      const row = unwrap(await sb.from('admin_users').select('role').eq('user_id', user.id).maybeSingle());
      return row?.role ?? null;
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session));
      return () => data.subscription.unsubscribe();
    },

    /* ---------- products ---------- */
    async saveProduct(input) {
      const row = pick({ ...input, slug: slugify(input.slug || input.name) }, PRODUCT_FIELDS);
      const q = input.id
        ? sb.from('products').update(row).eq('id', input.id)
        : sb.from('products').insert(row);
      return unwrap(await q.select(PRODUCT_SELECT).single());
    },
    async deleteProduct(id) {
      const product = unwrap(await sb.from('products').select('main_image, images').eq('id', id).maybeSingle());
      unwrap(await sb.from('products').delete().eq('id', id));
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
      return unwrap(await q.select('*').single());
    },
    async deleteCategory(id) {
      const { count, error } = await sb.from('products').select('id', { count: 'exact', head: true }).eq('category_id', id);
      if (error) throw friendlyError(error);
      if (count) throw new StoreError(`This category still contains ${count} product(s). Move or delete them first.`, 'in_use');
      unwrap(await sb.from('categories').delete().eq('id', id));
    },

    /* ---------- settings ---------- */
    async saveSettings(input) {
      unwrap(await sb.from('settings').update(pick(input, SETTINGS_FIELDS)).eq('id', 1).select('id').single());
    },
  };
}
