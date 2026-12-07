import { isSupabaseConfigured } from '../config.js';
import { filterProducts, sortProducts, sortCategories } from './query.js';

let backendPromise;

/** Supabase in production; a local demo store (seed + this browser only) until Supabase is configured. */
export function backend() {
  if (!backendPromise) {
    backendPromise = isSupabaseConfigured
      ? import('./supabase.js').then((m) => m.createSupabaseBackend())
      : import('./local.js').then((m) => m.createLocalBackend());
  }
  return backendPromise;
}

const cache = {};
function once(key, fn) {
  if (!cache[key]) cache[key] = fn().catch((e) => { delete cache[key]; throw e; });
  return cache[key];
}

export const DEFAULT_SETTINGS = {
  business_name: 'CV-EMVORA',
  whatsapp_number: '',
  email: '',
  phone: '',
  location: '',
  currency: 'XAF',
  facebook_url: '',
  instagram_url: '',
  tiktok_url: '',
  contact_note: '',
};

export async function getSettings() {
  return once('settings', async () => ({ ...DEFAULT_SETTINGS, ...((await (await backend()).fetchSettings()) || {}) }));
}

export async function getCategories({ branch } = {}) {
  const all = await once('categories', async () => sortCategories(await (await backend()).fetchCategories()));
  return branch ? all.filter((c) => c.branch === branch) : all;
}

/** Published products only (public pages). */
export async function getProducts(filters = {}) {
  const all = await once('products', async () => sortProducts(await (await backend()).fetchProducts({ includeDrafts: false })));
  return filterProducts(all, filters);
}

export async function getProductBySlug(slug) {
  return (await backend()).fetchProductBySlug(slug);
}

export function clearCache() {
  for (const k of Object.keys(cache)) delete cache[k];
}
