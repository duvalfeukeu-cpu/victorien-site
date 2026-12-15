/**
 * Generates public/sitemap.xml and public/robots.txt before each build.
 * Data source: Supabase (published rows only, read with the public anon key)
 * when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set, otherwise the seed catalogue.
 * Netlify sets URL (the site's main address) automatically: with a custom domain set as the
 * primary domain, every address (canonical, sitemap, robots) follows it after a redeploy.
 * Deploy previews and branch deploys (CONTEXT other than "production") are kept out of Google.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PAGES, categoryUrl, productUrl } from '../src/lib/paths.js';

const root = resolve(import.meta.dirname, '..');
loadDotEnv();
const SITE = (process.env.SITE_URL || process.env.URL || 'http://localhost:4173').replace(/\/$/, '');
const SB_URL = (() => { try { return new URL(String(process.env.VITE_SUPABASE_URL || '').trim()).origin; } catch { return ''; } })();
const PREVIEW = Boolean(process.env.CONTEXT) && process.env.CONTEXT !== 'production';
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
        get('categories?select=slug,branch,name,cover_image,updated_at'),
        get('products?select=slug,name,main_image,images,updated_at&status=eq.published'),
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
const abs = (src) => (!src ? '' : /^https?:\/\//.test(src) ? src : `${SITE}${src.startsWith('/') ? '' : '/'}${src}`);
const images = (list, title) => list.filter(Boolean).slice(0, 10).map((src) => ({ loc: abs(src), title }));
const urls = [
  { loc: PAGES.home, priority: '1.0' },
  { loc: PAGES.lifestyle, priority: '0.9' },
  { loc: PAGES.agriculture, priority: '0.9' },
  { loc: PAGES.catalog, priority: '0.7' },
  { loc: PAGES.about, priority: '0.6' },
  { loc: PAGES.contact, priority: '0.6' },
  { loc: PAGES.privacy, priority: '0.3' },
  ...categories.map((c) => ({ loc: categoryUrl(c.branch, c.slug), lastmod: day(c.updated_at), priority: '0.8', images: images([c.cover_image], c.name) })),
  ...products.map((p) => ({ loc: productUrl(p.slug), lastmod: day(p.updated_at), priority: '0.7', images: images([p.main_image, ...(p.images || [])], p.name) })),
];
const xmlEscape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const imageXml = (list = []) => list.map((i) => `<image:image><image:loc>${xmlEscape(i.loc)}</image:loc></image:image>`).join('');
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map((u) => `  <url><loc>${xmlEscape(SITE + u.loc)}</loc><lastmod>${u.lastmod || today}</lastmod><priority>${u.priority}</priority>${imageXml(u.images)}</url>`).join('\n')}
</urlset>
`;
writeFileSync(resolve(root, 'public/sitemap.xml'), xml);
writeFileSync(resolve(root, 'public/robots.txt'), PREVIEW
  ? `# Preview deploy (${process.env.CONTEXT}): not for search engines.\nUser-agent: *\nDisallow: /\n`
  : `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`[seo] sitemap.xml: ${urls.length} URLs (${source}), site ${SITE}${PREVIEW ? ' (preview: robots disallow all)' : ''}`);
