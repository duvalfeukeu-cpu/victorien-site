/**
 * Public runtime configuration (Vite env vars, see .env.example).
 * Only the Supabase *anon* key may ever be used here: it is designed to be
 * public and every write is protected by Row Level Security in the database.
 * Never put the service_role key in a VITE_ variable.
 */
import { branchUrl } from './paths.js';

/** Keeps only https://<project>.supabase.co, even if a path such as /rest/v1/ was pasted. */
export function projectOrigin(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    return new URL(/^https?:\/\//.test(value) ? value : `https://${value}`).origin;
  } catch {
    return '';
  }
}

/** True for keys that must never reach a browser (secret / service_role). */
export function isSecretKey(key) {
  if (/^sb_secret_/.test(key)) return true;
  try {
    const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const secretKey = Boolean(rawKey) && isSecretKey(rawKey);
if (secretKey) {
  console.error('VITE_SUPABASE_ANON_KEY contains a SECRET key. It is ignored: use the publishable (anon) key and revoke this secret key in Supabase.');
}
export const SUPABASE_URL = projectOrigin(import.meta.env.VITE_SUPABASE_URL);
export const SUPABASE_ANON_KEY = secretKey ? '' : rawKey;
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Optional fallback WhatsApp number used until one is saved in Admin › Settings. */
export const FALLBACK_WHATSAPP = (import.meta.env.VITE_DEFAULT_WHATSAPP || '').trim();

export const STORAGE_BUCKET = 'product-images';
export const BRANCHES = {
  lifestyle: { label: 'Christine Villa', short: 'Christine Villa', path: branchUrl('lifestyle') },
  agriculture: { label: 'EMVORA Agrifoods', short: 'EMVORA Agrifoods', path: branchUrl('agriculture') },
};
