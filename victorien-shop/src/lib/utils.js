/** Escape text for safe insertion into HTML. Every value coming from the database goes through it. */
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Only allow http(s), site-relative and inline image URLs. */
export function safeUrl(url) {
  const u = String(url ?? '').trim();
  if (!u) return '';
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  if (/^https?:\/\//i.test(u)) return u;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(u)) return u;
  if (/^blob:/i.test(u)) return u;
  return '';
}

export function slugify(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const ZERO_DECIMAL = new Set(['XAF', 'XOF', 'NGN', 'GHS', 'KES', 'JPY']);

/** Returns a formatted price, or null when no price is set ("Contact for Price"). */
export function formatPrice(price, currency = 'XAF') {
  if (price === null || price === undefined || price === '' || Number.isNaN(Number(price))) return null;
  const cur = (currency || 'XAF').toUpperCase();
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: cur,
      maximumFractionDigits: ZERO_DECIMAL.has(cur) ? 0 : 2,
    }).format(Number(price));
  } catch {
    return `${Number(price).toLocaleString('fr-FR')} ${cur}`;
  }
}

export const AVAILABILITY = {
  available: 'Disponible',
  made_to_order: 'Sur commande',
  seasonal: 'Selon la saison',
  unavailable: 'Momentanément indisponible',
};
export const availabilityLabel = (a) => AVAILABILITY[a] || AVAILABILITY.available;

/** Responsive attributes for images produced by scripts/process_images.py (-480 / -960 WebP). */
export function imgAttrs(url, sizes = '(min-width: 1100px) 25vw, (min-width: 760px) 33vw, 50vw') {
  const src = safeUrl(url);
  if (!src) return '';
  // Site photos and photos uploaded from the admin exist in two sizes: <name>-960 and <name>-480.
  if (/-960\.(webp|jpg)$/.test(src)) {
    const small = src.replace(/-960\.(webp|jpg)$/, '-480.$1');
    return `src="${esc(src)}" srcset="${esc(small)} 480w, ${esc(src)} 960w" sizes="${esc(sizes)}"`;
  }
  return `src="${esc(src)}"`;
}

/** Plain-text description -> escaped paragraphs. */
export function paragraphs(text) {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function excerpt(text, max = 140) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function debounce(fn, ms = 200) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

let toastTimer;
export function toast(message) {
  const el = document.querySelector('[data-toast]');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
}

export function setMeta({ title, description, image, url, noindex } = {}) {
  if (title) {
    document.title = title;
    setAttr('meta[property="og:title"]', 'content', title);
  }
  if (description) {
    setAttr('meta[name="description"]', 'content', description);
    setAttr('meta[property="og:description"]', 'content', description);
  }
  if (image) setAttr('meta[property="og:image"]', 'content', new URL(image, location.origin).href);
  if (url) {
    setAttr('link[rel="canonical"]', 'href', url);
    setAttr('meta[property="og:url"]', 'content', url);
  }
  if (noindex) {
    let m = document.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.append(m); }
    m.content = 'noindex';
  }
}
function setAttr(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

export function setJsonLd(id, data) {
  let s = document.getElementById(id);
  if (!s) {
    s = document.createElement('script');
    s.type = 'application/ld+json';
    s.id = id;
    document.head.append(s);
  }
  s.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
}
