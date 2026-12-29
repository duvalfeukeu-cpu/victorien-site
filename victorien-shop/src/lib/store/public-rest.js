/**
 * Read-only access to the public catalogue for visitors' pages, with plain fetch().
 * The full Supabase library (sign-in, uploads, about 58 KB compressed) is only loaded by the admin:
 * on mobile data, public pages download a few hundred bytes of code instead.
 * Uses the public (anon / publishable) key only; Row Level Security decides what is returned,
 * exactly as with the library (published products, categories, public settings).
 */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { friendlyError } from './errors.js';

const PRODUCT_SELECT = '*,category:categories(id,name,slug,branch,is_service)';

async function get(query) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Accept: 'application/json' },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw friendlyError({ status: res.status, ...(body || {}), message: body?.message || `HTTP ${res.status}` });
  return body;
}

export function createPublicReader() {
  return {
    async fetchSettings() {
      return (await get('settings?select=*&id=eq.1'))[0] ?? null;
    },
    async fetchCategories() {
      return get('categories?select=*&order=sort_order.asc');
    },
    async fetchProducts() {
      return get(`products?select=${encodeURIComponent(PRODUCT_SELECT)}&status=eq.published&order=created_at.desc`);
    },
    async fetchProductBySlug(slug) {
      return (await get(`products?select=${encodeURIComponent(PRODUCT_SELECT)}&slug=eq.${encodeURIComponent(slug)}&limit=1`))[0] ?? null;
    },
  };
}
