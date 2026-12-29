import { initApp, observeReveal } from '../app.js';
import { getProductBySlug, getProducts } from '../lib/store/index.js';
import { renderGrid } from '../components/productCard.js';
import { $, $$, esc, safeUrl, imgAttrs, formatPrice, availabilityLabel, paragraphs, excerpt, setMeta, setJsonLd } from '../lib/utils.js';
import { waUrl, productMessage, productCtaLabel } from '../lib/whatsapp.js';
import { BRANCHES } from '../lib/config.js';
import { icons } from '../lib/icons.js';
import { productUrl, categoryUrl } from '../lib/paths.js';

const slug = decodeURIComponent(location.pathname.split('/')[2] || '');
const root = $('[data-product]');

// Ask for the product at the same time as the site settings (one wait instead of two on mobile data).
const productPromise = slug ? getProductBySlug(slug).catch((e) => { console.error(e); return null; }) : Promise.resolve(null);
const settings = await initApp();
const product = await productPromise;

if (!product) {
  root.innerHTML = `<div class="not-found">
    <span class="eyebrow">Produit introuvable</span>
    <h1>Ce produit n'est pas disponible</h1>
    <p class="lead">Il a peut-être été retiré ou renommé.</p>
    <div class="hero-actions"><a class="btn btn-primary" href="/catalogue/">Voir tous les produits</a><a class="btn btn-outline" href="/">Retour à l'accueil</a></div>
  </div>`;
  setMeta({ title: 'Produit introuvable | CV-EMVORA', noindex: true });
} else {
  render(product);
}

function render(p) {
  document.body.dataset.page = p.branch;
  const b = BRANCHES[p.branch] || BRANCHES.lifestyle;
  const url = `${location.origin}${productUrl(p.slug)}`;
  const price = formatPrice(p.price, p.currency || settings.currency);
  const images = [p.main_image, ...(p.images || [])].map(safeUrl).filter(Boolean);
  const wa = waUrl(settings, productMessage(p, settings, url));
  const label = productCtaLabel(p);
  const catUrl = p.category ? categoryUrl(p.branch, p.category.slug) : b.path;

  root.setAttribute('aria-busy', 'false');
  root.innerHTML = `
    <nav class="breadcrumbs" aria-label="Fil d'Ariane"><ol>
      <li><a href="/">Accueil</a></li>
      <li><a href="${b.path}">${esc(b.label)}</a></li>
      ${p.category ? `<li><a href="${catUrl}">${esc(p.category.name)}</a></li>` : ''}
      <li aria-current="page">${esc(p.name)}</li>
    </ol></nav>
    ${p.status !== 'published' ? '<p class="draft-banner" role="note"><strong>Aperçu du brouillon.</strong> Ce produit n\'est pas visible du public. Publiez-le depuis l\'administration pour le mettre en ligne.</p>' : ''}
    <div class="product-layout">
      <div class="gallery">
        <div class="gallery-main">${images.length
          ? `<img ${imgAttrs(images[0], '(min-width: 900px) 55vw, 100vw')} alt="${esc(p.name)}" width="960" height="1200" data-main />`
          : `<div class="placeholder-media">${esc(p.name)}</div>`}</div>
        ${images.length > 1 ? `<div class="gallery-thumbs" role="group" aria-label="Photos du produit">${images.map((src, i) => `
          <button type="button" data-src="${esc(src)}" aria-current="${i === 0}" aria-label="Afficher la photo ${i + 1} sur ${images.length}">
            <img ${imgAttrs(src, '80px')} alt="" loading="lazy" width="76" height="76" />
          </button>`).join('')}</div>` : ''}
      </div>
      <div class="product-info">
        <p class="pc-cat">${esc(p.category?.name ?? b.label)}</p>
        <h1>${esc(p.name)}</h1>
        <div class="product-meta">
          <span class="badge badge--${esc(p.availability)}">${esc(availabilityLabel(p.availability))}</span>
        </div>
        <p class="product-price${price ? '' : ' is-contact'}">${price ? esc(price) : 'Prix sur demande'}</p>
        <div class="product-desc">${paragraphs(p.description) || '<p>Contactez-nous pour plus de détails sur ce produit.</p>'}</div>
        <div class="product-actions">
          <a class="btn btn-primary btn-block" ${wa ? `href="${esc(wa)}" target="_blank" rel="noopener"` : 'href="/contact/" data-wa-missing'}>${icons.whatsapp}${esc(label)}</a>
          <a class="btn btn-outline btn-block" href="${catUrl}">Retour à ${esc(p.category?.name ?? b.label)}</a>
        </div>
        <p class="product-note">Pas de paiement en ligne : nous confirmons avec vous sur WhatsApp le prix, la disponibilité${p.branch === 'lifestyle' ? ', la personnalisation' : ''} et la livraison.</p>
      </div>
    </div>`;

  $$('.gallery-thumbs button', root).forEach((btn) => btn.addEventListener('click', () => {
    const main = $('[data-main]', root);
    const tmp = document.createElement('div');
    tmp.innerHTML = `<img ${imgAttrs(btn.dataset.src, '(min-width: 900px) 55vw, 100vw')} />`;
    const fresh = tmp.firstChild;
    main.src = fresh.getAttribute('src');
    if (fresh.getAttribute('srcset')) main.srcset = fresh.getAttribute('srcset'); else main.removeAttribute('srcset');
    $$('.gallery-thumbs button', root).forEach((b2) => b2.setAttribute('aria-current', String(b2 === btn)));
  }));

  const description = excerpt(`${p.name}. ${p.description || ''}`, 155);
  setMeta({
    title: `${p.name} | ${p.category?.name ?? b.label} | CV-EMVORA`,
    description,
    image: images[0]?.startsWith('/') ? images[0].replace(/-960\.webp$/, '.jpg') : images[0],
    url,
    noindex: p.status !== 'published',
  });
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description || undefined,
    image: images.map((i) => new URL(i, location.origin).href).filter((i) => i.startsWith('http')),
    category: p.category?.name,
    brand: { '@type': 'Brand', name: settings.business_name || 'CV-EMVORA' },
    url,
  };
  // Offers are only declared when a real price exists (never invented).
  if (price) {
    ld.offers = {
      '@type': 'Offer',
      price: Number(p.price),
      priceCurrency: (p.currency || settings.currency || 'XAF').toUpperCase(),
      availability: p.availability === 'unavailable' ? 'https://schema.org/OutOfStock'
        : p.availability === 'made_to_order' ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock',
      url,
    };
  }
  setJsonLd('ld-product', ld);

  getProducts({ category: p.category?.slug, hideUnavailable: true }).then((all) => {
    const related = all.filter((x) => x.id !== p.id).slice(0, 4);
    if (!related.length) return;
    renderGrid($('[data-related]'), related, settings);
    $('[data-related-section]').hidden = false;
  }).catch(console.error);
}
observeReveal();
