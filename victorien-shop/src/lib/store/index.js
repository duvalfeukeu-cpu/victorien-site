import { isSupabaseConfigured, SUPABASE_URL } from '../config.js';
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

/**
 * Public pages read through a small fetch-based reader (public-rest.js): the full Supabase
 * library is only needed by the admin. Demo mode reads the local store.
 */
let readerPromise;
function reader() {
  if (!readerPromise) {
    readerPromise = isSupabaseConfigured
      ? import('./public-rest.js').then((m) => m.createPublicReader())
      : backend();
  }
  return readerPromise;
}

/*
 * Public data kept in the browser for a few minutes (localStorage), so that moving from page to
 * page on mobile data does not download the catalogue again. Older copies are still used when
 * the network fails. Any change saved in the admin clears it (see clearCache).
 */
const FRESH_MS = 5 * 60 * 1000;
const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const STORE_PREFIX = `cv-emvora-public-v1:${SUPABASE_URL}:`;

function readStored(key) {
  try {
    const entry = JSON.parse(localStorage.getItem(STORE_PREFIX + key));
    return entry && typeof entry.t === 'number' && 'v' in entry ? entry : null;
  } catch {
    return null;
  }
}
function writeStored(key, v) {
  try {
    localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ t: Date.now(), v }));
  } catch { /* storage full or disabled: no cache */ }
}

const cache = {};
function once(key, fn) {
  if (!cache[key]) {
    cache[key] = (async () => {
      if (!isSupabaseConfigured) return fn();
      const stored = readStored(key);
      const age = stored ? Date.now() - stored.t : Infinity;
      if (age >= 0 && age < FRESH_MS) return stored.v;
      try {
        const v = await fn();
        writeStored(key, v);
        return v;
      } catch (e) {
        if (age >= 0 && age < STALE_MS) return stored.v;
        throw e;
      }
    })().catch((e) => { delete cache[key]; throw e; });
  }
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
  return once('settings', async () => ({ ...DEFAULT_SETTINGS, ...((await (await reader()).fetchSettings()) || {}) }));
}

export async function getCategories({ branch } = {}) {
  const all = await once('categories', async () => sortCategories(await (await reader()).fetchCategories()));
  return branch ? all.filter((c) => c.branch === branch) : all;
}

/** Published products only (public pages). */
export async function getProducts(filters = {}) {
  const all = await once('products', async () => sortProducts(await (await reader()).fetchProducts({ includeDrafts: false })));
  return filterProducts(all, filters);
}

/** True when this browser holds an administrator's sign-in (Supabase keeps it in localStorage). */
function hasAdminSession() {
  try {
    return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k));
  } catch {
    return false;
  }
}

export async function getProductBySlug(slug) {
  // Already in the catalogue kept in this browser: no download.
  const stored = isSupabaseConfigured ? readStored('products') : null;
  if (stored && Date.now() - stored.t < FRESH_MS) {
    const hit = (stored.v || []).find((p) => p.slug === slug);
    if (hit) return hit;
  }
  const product = await (await reader()).fetchProductBySlug(slug);
  if (product || !isSupabaseConfigured || !hasAdminSession()) return product;
  // A draft is visible to signed-in administrators only: ask again with their sign-in.
  return (await backend()).fetchProductBySlug(slug);
}

/** Forget the public data (in memory and in this browser), e.g. after a change in the admin. */
export function clearCache() {
  for (const k of Object.keys(cache)) delete cache[k];
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('cv-emvora-public-v1:')) localStorage.removeItem(k);
  } catch { /* storage disabled */ }
}
