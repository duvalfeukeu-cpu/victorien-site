/**
 * Netlify Edge Function: server-side SEO for dynamic pages.
 *
 * Product (/product/<slug>) and category (/lifestyle/<slug>, /agriculture/<slug>)
 * pages are rendered in the browser from the database. Search engines and
 * WhatsApp / Facebook link previews need the title, description and image in
 * the HTML itself, so this function fills the <!--SEO--> block of the template
 * before it is sent, and answers 404 for unknown slugs.
 *
 * Data: Supabase REST with the public anon key (RLS returns published rows only),
 * or /data/seed.json while Supabase is not configured.
 */

const BRANCH_LABEL = { lifestyle: 'Lifestyle & Shop', agriculture: 'Agriculture' };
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
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: ZERO_DECIMAL.has(cur) ? 0 : 2 }).format(price);
  } catch { return `${price} ${cur}`; }
}

async function supabase(path) {
  const url = env('VITE_SUPABASE_URL');
  const key = env('VITE_SUPABASE_ANON_KEY');
  if (!url || !key) return undefined;
  const res = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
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
  const url = `${origin}/product/${encodeURIComponent(p.slug)}`;
  const image = absImage(p.main_image, origin);
  const price = formatPrice(p.price, p.currency);
  const section = p.category?.name || BRANCH_LABEL[p.branch] || 'Shop';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description || undefined,
    image: [image, ...(p.images || []).map((i) => absImage(i, origin))],
    category: p.category?.name,
    brand: { '@type': 'Brand', name: 'VICTORIEN' },
    url,
  };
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
    title: `${p.name} | ${section} | VICTORIEN`,
    description: clip(`${p.name}${price ? ` (${price})` : ''}. ${p.description || ''} Order on WhatsApp.`),
    url,
    image,
    type: 'product',
    jsonLd,
  });
}

export function buildCategorySeo(c, origin) {
  const url = `${origin}/${c.branch}/${encodeURIComponent(c.slug)}`;
  return block({
    title: `${c.name} | ${BRANCH_LABEL[c.branch]} | VICTORIEN`,
    description: clip(`${c.name} by VICTORIEN. ${c.description || ''} Order or ask for information on WhatsApp.`),
    url,
    image: absImage(c.cover_image, origin),
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: BRANCH_LABEL[c.branch], item: `${origin}/${c.branch}/` },
        { '@type': 'ListItem', position: 3, name: c.name, item: url },
      ],
    },
  });
}

export default async function seo(request, context) {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  // Only /product/<slug>, /lifestyle/<slug>, /agriculture/<slug>; everything else passes through.
  if (parts.length !== 2 || parts[1].includes('.')) return undefined;
  const [section, rawSlug] = parts;
  const slug = decodeURIComponent(rawSlug);

  const response = await context.next();
  if (!(response.headers.get('content-type') || '').includes('text/html')) return response;

  let item = null;
  try {
    item = section === 'product'
      ? await findProduct(slug, url.origin)
      : await findCategory(section, slug, url.origin);
  } catch (e) {
    console.error('seo edge function:', e.message);
    return response; // never break the page because of SEO
  }

  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  if (!item) {
    const seoBlock = block({
      title: 'Not found | VICTORIEN',
      description: 'This page does not exist or has been moved.',
      url: url.href,
      image: absImage(null, url.origin),
      noindex: true,
    });
    return new Response(html.replace(/<!--SEO-->[\s\S]*?<!--\/SEO-->/, seoBlock), { status: 404, headers });
  }
  const seoBlock = section === 'product' ? buildProductSeo(item, url.origin) : buildCategorySeo(item, url.origin);
  return new Response(html.replace(/<!--SEO-->[\s\S]*?<!--\/SEO-->/, seoBlock), { status: response.status, headers });
}

export const config = {
  path: ['/product/*', '/lifestyle/*', '/agriculture/*'],
};
