/**
 * Public runtime configuration (Vite env vars, see .env.example).
 * Only the Supabase *anon* key may ever be used here: it is designed to be
 * public and every write is protected by Row Level Security in the database.
 * Never put the service_role key in a VITE_ variable.
 */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Optional fallback WhatsApp number used until one is saved in Admin › Settings. */
export const FALLBACK_WHATSAPP = (import.meta.env.VITE_DEFAULT_WHATSAPP || '').trim();

export const STORAGE_BUCKET = 'product-images';
export const BRANCHES = {
  lifestyle: { label: 'Christine Villa', short: 'Christine Villa', path: '/lifestyle/' },
  agriculture: { label: 'EMVORA Agrifoods', short: 'EMVORA Agrifoods', path: '/agriculture/' },
};
