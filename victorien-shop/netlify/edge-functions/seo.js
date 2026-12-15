/**
 * Netlify Edge Function: server-side SEO for dynamic pages.
 *
 * Product (/produit/<slug>) and category (/christine-villa/<slug>, /emvora-agrifoods/<slug>)
 * pages are rendered in the browser from the database. Search engines and
 * WhatsApp / Facebook link previews need the title, description and image in
 * the HTML itself, so this function fills the <!--SEO--> block of the template
 * before it is sent, and answers 404 for unknown slugs. On category pages it
 * also renders the heading block (<!--HERO-->), so the <h1> is in the HTML and
 * the page does not shift when the script loads.
 *
 * Data: Supabase REST with the public anon key (RLS returns published rows only),
 * or /data/seed.json while Supabase is not configured.
 */

import { PRODUCT_SEGMENT, branchFromSegment, branchUrl, categoryUrl, productUrl } from '../../src/lib/paths.js';

const BRANCH_LABEL = { lifestyle: 'Christine Villa', agriculture: 'EMVORA Agrifoods' };
const ZERO_DECIMAL = new Set(['XAF', 'XOF', 'NGN', 'GHS', 'KES', 'JPY']);

const env = (name) => {
  try { return globalThis.Netlify?.env.get(name) || ''; } catch { return ''; }
};

const esc = (s) => String(s ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const clip = (s, n = 155) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

function absImage(url, origin) {
  if (!url) return `${origin}/assets/images/og-default.jpg`;
  if (url.startsWith('/')) return origin + url.replace(/-960\.webp$/, '.jpg');
  return /^https:\/\//.test(url) ? url : `${origin}/assets/images/og-default.jpg`;
}

function formatPrice(price, currency) {
  if (price === null || price === undefined) return null;
  const cur = (currency || 'XAF').toUpperCase();
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur, maximumFractionDigits: ZERO_DECIMAL.has(cur) ? 0 : 2 }).format(price);
  } catch { return `${price} ${cur}`; }
}

async function supabase(path) {
  const key = env('VITE_SUPABASE_ANON_KEY');
  let origin = '';
  // Keep only https://xxxx.supabase.co, even if a path such as /rest/v1/ was pasted with it.
  try { origin = new URL(env('VITE_SUPABASE_URL').trim()).origin; } catch { /* not set or invalid */ }
  if (!origin || !key) return undefined;
  const res = await fetch(`${origin}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

let seedCache;
async function seed(origin) {
  if (!seedCache) {
    const res = await fetch(`${origin}/data/seed.json`);
    seedCache = res.ok ? await res.json() : { categories: [], products: [] };
  }
  return seedCache;
}

export async function findProduct(slug, origin) {
  const rows = await supabase(`products?select=name,slug,description,main_image,images,price,currency,availability,branch,category:categories(name,slug)&slug=eq.${encodeURIComponent(slug)}&status=eq.published&limit=1`);
  if (rows) return rows[0] || null;
  const data = await seed(origin);
  const p = data.products.find((x) => x.slug === slug && x.status === 'published');
  if (!p) return null;
  return { ...p, category: data.categories.find((c) => c.id === p.category_id) || null };
}

export async function findCategory(branch, slug, origin) {
  const rows = await supabase(`categories?select=name,slug,branch,description,cover_image&slug=eq.${encodeURIComponent(slug)}&branch=eq.${branch}&limit=1`);
  if (rows) return rows[0] || null;
  const data = await seed(origin);
  return data.categories.find((c) => c.slug === slug && c.branch === branch) || null;
}

function block({ title, description, url, image, type = 'website', noindex = false, jsonLd }) {
  return `<!--SEO-->
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  ${noindex ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${esc(url)}" />`}
  <meta property="og:type" content="${type}" />
  <meta property="og:url" content="${esc(url)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${esc(image)}" />
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
  <!--/SEO-->`;
}

export function buildProductSeo(p, origin) {
  const url = `${origin}${productUrl(p.slug)}`;
  const image = absImage(p.main_image, origin);
  const price = formatPrice(p.price, p.currency);
  const section = p.category?.name || BRANCH_LABEL[p.branch] || 'Boutique';
  const jsonLd = {
    '@type': 'Product',
    name: p.name,
    description: p.description || undefined,
    image: [image, ...(p.images || []).map((i) => absImage(i, origin))],
    category: p.category?.name,
    brand: { '@type': 'Brand', name: BRANCH_LABEL[p.branch] || 'CV-EMVORA' },
    url,
  };
  const crumbs = [
    { name: 'Accueil', item: `${origin}/` },
    { name: BRANCH_LABEL[p.branch] || 'Boutique', item: `${origin}${branchUrl(p.branch)}` },
    ...(p.category ? [{ name: p.category.name, item: `${origin}${categoryUrl(p.branch, p.category.slug)}` }] : []),
    { name: p.name, item: url },
  ];
  if (price) {
    jsonLd.offers = {
      '@type': 'Offer',
      price: Number(p.price),
      priceCurrency: (p.currency || 'XAF').toUpperCase(),
      availability: p.availability === 'unavailable' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      url,
    };
  }
  return block({
    title: `${p.name} | ${section} | CV-EMVORA`,
    description: clip(`${p.name}${price ? ` (${price})` : ''}. ${p.description || ''} Commande sur WhatsApp.`),
    url,
    image,
    type: 'product',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        jsonLd,
        { '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, n) => ({ '@type': 'ListItem', position: n + 1, ...c })) },
      ],
    },
  });
}

function heroImage(url) {
  if (!url || !(url.startsWith('/') && !url.startsWith('//')) && !url.startsWith('https://')) return '';
  const sizes = '(min-width: 900px) 45vw, 100vw';
  const attrs = /-960\.webp$/.test(url)
    ? `src="${esc(url)}" srcset="${esc(url.replace(/-960\.webp$/, '-480.webp'))} 480w, ${esc(url)} 960w" sizes="${sizes}"`
    : `src="${esc(url)}"`;
  return `<div class="category-hero-media"><img ${attrs} alt="" width="960" height="600" fetchpriority="high" /></div>`;
}

/** Same markup as src/pages/category.js renders, so the page does not move when the script runs. */
export function buildCategoryHero(c) {
  const label = BRANCH_LABEL[c.branch];
  const media = heroImage(c.cover_image);
  return `<section class="category-hero branch-${c.branch}" data-hero data-prerendered>
      <div class="container">
        <nav class="breadcrumbs" aria-label="Fil d'Ariane"><ol data-crumbs><li><a href="/">Accueil</a></li><li><a href="${branchUrl(c.branch)}">${esc(label)}</a></li><li aria-current="page">${esc(c.name)}</li></ol></nav>
        <div class="category-hero-inner${media ? '' : ' no-media'}" data-hero-inner>
          <div class="split-copy">
            <span class="eyebrow${c.branch === 'lifestyle' ? ' eyebrow--lifestyle' : ''}" data-branch-label>${esc(label)}</span>
            <h1 data-title>${esc(c.name)}</h1>
            <p class="lead" data-desc>${esc(c.description || '')}</p>
          </div>${media}
        </div>
      </div>
    </section>`;
}

export function buildCategorySeo(c, origin) {
  const url = `${origin}${categoryUrl(c.branch, c.slug)}`;
  return block({
    title: `${c.name} | ${BRANCH_LABEL[c.branch]} | CV-EMVORA`,
    description: clip(`${c.name}, ${BRANCH_LABEL[c.branch]} (CV-EMVORA). ${c.description || ''} Commandez ou renseignez-vous sur WhatsApp.`),
    url,
    image: absImage(c.cover_image, origin),
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: BRANCH_LABEL[c.branch], item: `${origin}${branchUrl(c.branch)}` },
        { '@type': 'ListItem', position: 3, name: c.name, item: url },
      ],
    },
  });
}

export default async function seo(request, context) {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  // Only /produit/<slug>, /christine-villa/<slug>, /emvora-agrifoods/<slug>; everything else passes through.
  if (parts.length !== 2 || parts[1].includes('.')) return undefined;
  const [section, rawSlug] = parts;
  const branch = branchFromSegment(section);
  if (section !== PRODUCT_SEGMENT && !branch) return undefined;
  const slug = decodeURIComponent(rawSlug);

  const response = await context.next();
  if (!(response.headers.get('content-type') || '').includes('text/html')) return response;

  let item = null;
  try {
    item = section === PRODUCT_SEGMENT
      ? await findProduct(slug, url.origin)
      : await findCategory(branch, slug, url.origin);
  } catch (e) {
    console.error('seo edge function:', e.message);
    return response; // never break the page because of SEO
  }

  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  if (!item) {
    const seoBlock = block({
      title: 'Page introuvable | CV-EMVORA',
      description: 'Cette page n\'existe pas ou a été déplacée.',
      url: url.href,
      image: absImage(null, url.origin),
      noindex: true,
    });
    return new Response(html.replace(/<!--SEO-->[\s\S]*?<!--\/SEO-->/, seoBlock), { status: 404, headers });
  }
  const seoBlock = section === PRODUCT_SEGMENT ? buildProductSeo(item, url.origin) : buildCategorySeo(item, url.origin);
  let out = html.replace(/<!--SEO-->[\s\S]*?<!--\/SEO-->/, seoBlock);
  if (section !== PRODUCT_SEGMENT) out = out.replace(/<!--HERO-->[\s\S]*?<!--\/HERO-->/, buildCategoryHero(item));
  return new Response(out, { status: response.status, headers });
}

export const config = {
  path: ['/produit/*', '/christine-villa/*', '/emvora-agrifoods/*'],
};
