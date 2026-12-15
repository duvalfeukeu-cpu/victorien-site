import { esc, imgAttrs, formatPrice, availabilityLabel } from '../lib/utils.js';
import { icons } from '../lib/icons.js';
import { waUrl, productMessage, productCtaLabel, productCtaShort } from '../lib/whatsapp.js';
import { productUrl as productPath } from '../lib/paths.js';

export const productUrl = (p) => productPath(p.slug);

export function productCard(p, settings, { sizes } = {}) {
  const price = formatPrice(p.price, p.currency || settings.currency);
  const url = productUrl(p);
  const wa = waUrl(settings, productMessage(p, settings, new URL(url, location.origin).href));
  const label = productCtaLabel(p);
  const showBadge = p.availability && p.availability !== 'available';
  const media = p.main_image
    ? `<img ${imgAttrs(p.main_image, sizes)} alt="${esc(p.name)}" loading="lazy" decoding="async" width="480" height="600" />`
    : `<div class="placeholder-media" aria-hidden="true">${esc(p.name)}</div>`;
  return `
  <article class="product-card branch-${esc(p.branch)}">
    <div class="pc-media">
      ${media}
      ${showBadge ? `<span class="badge badge--${esc(p.availability)}">${esc(availabilityLabel(p.availability))}</span>` : ''}
    </div>
    <div class="pc-body">
      <p class="pc-cat">${esc(p.category?.name ?? '')}</p>
      <h3 class="pc-title"><a href="${url}">${esc(p.name)}</a></h3>
      <p class="pc-price${price ? '' : ' is-contact'}">${price ? esc(price) : 'Prix sur demande'}</p>
      <div class="pc-actions">
        <a class="btn btn-primary btn-sm" ${wa ? `href="${esc(wa)}" target="_blank" rel="noopener"` : 'href="/contact/" data-wa-missing'}
           aria-label="${esc(label)}: ${esc(p.name)}">${icons.whatsapp}<span class="cta-long">${esc(label)}</span><span class="cta-short" aria-hidden="true">${esc(productCtaShort(p))}</span></a>
      </div>
    </div>
  </article>`;
}

export function skeletonCards(n = 4) {
  return Array.from({ length: n }, () =>
    '<div class="skeleton-card" aria-hidden="true"><div class="sk-media"></div><div class="sk-line"></div><div class="sk-line short"></div></div>').join('');
}

export function renderGrid(el, products, settings, { empty, sizes } = {}) {
  if (!el) return;
  el.setAttribute('aria-busy', 'false');
  if (!products.length) {
    el.innerHTML = empty || '';
    el.classList.toggle('product-grid', false);
    return;
  }
  el.classList.add('product-grid');
  el.innerHTML = products.map((p) => productCard(p, settings, { sizes })).join('');
}

export function emptyState({ title, text, action = '' }) {
  return `<div class="empty-state"><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}
