/**
 * Generates public/sitemap.xml and public/robots.txt before each build.
 * Data source: Supabase (published rows only, read with the public anon key)
 * when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set, otherwise the seed catalogue.
 * Netlify sets URL (the site's main address) automatically.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
loadDotEnv();
const SITE = (process.env.SITE_URL || process.env.URL || 'http://localhost:4173').replace(/\/$/, '');
const SB_URL = process.env.VITE_SUPABASE_URL;
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY;

function loadDotEnv() {
  for (const file of ['.env', '.env.local', '.env.production']) {
    try {
      for (const line of readFileSync(resolve(root, file), 'utf8').split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    } catch { /* optional file */ }
  }
}

async function loadData() {
  if (SB_URL && SB_KEY) {
    const get = async (path) => {
      const res = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
      if (!res.ok) throw new Error(`Supabase ${res.status} on ${path}`);
      return res.json();
    };
    try {
      const [categories, products] = await Promise.all([
        get('categories?select=slug,branch,updated_at'),
        get('products?select=slug,updated_at&status=eq.published'),
      ]);
      return { categories, products, source: 'supabase' };
    } catch (e) {
      console.warn(`[seo] Supabase unavailable (${e.message}), using seed data.`);
    }
  }
  const seed = JSON.parse(readFileSync(resolve(root, 'public/data/seed.json'), 'utf8'));
  return { categories: seed.categories, products: seed.products.filter((p) => p.status === 'published'), source: 'seed' };
}

const { categories, products, source } = await loadData();
const today = new Date().toISOString().slice(0, 10);
const day = (d) => (d ? String(d).slice(0, 10) : today);
const urls = [
  { loc: '/', priority: '1.0' },
  { loc: '/lifestyle/', priority: '0.9' },
  { loc: '/agriculture/', priority: '0.9' },
  { loc: '/catalog/', priority: '0.7' },
  { loc: '/about/', priority: '0.6' },
  { loc: '/contact/', priority: '0.6' },
  { loc: '/privacy/', priority: '0.3' },
  ...categories.map((c) => ({ loc: `/${c.branch}/${encodeURIComponent(c.slug)}`, lastmod: day(c.updated_at), priority: '0.8' })),
  ...products.map((p) => ({ loc: `/product/${encodeURIComponent(p.slug)}`, lastmod: day(p.updated_at), priority: '0.7' })),
];
const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${xmlEscape(SITE + u.loc)}</loc><lastmod>${u.lastmod || today}</lastmod><priority>${u.priority}</priority></url>`).join('\n')}
</urlset>
`;
writeFileSync(resolve(root, 'public/sitemap.xml'), xml);
writeFileSync(resolve(root, 'public/robots.txt'), `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`[seo] sitemap.xml: ${urls.length} URLs (${source}), site ${SITE}`);
