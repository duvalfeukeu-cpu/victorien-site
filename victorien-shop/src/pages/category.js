import { initApp, observeReveal } from '../app.js';
import { getCategories } from '../lib/store/index.js';
import { mountCatalog } from '../components/catalogView.js';
import { $, esc, imgAttrs, setMeta, setJsonLd } from '../lib/utils.js';
import { BRANCHES } from '../lib/config.js';
import { branchFromSegment, categoryUrl } from '../lib/paths.js';

// URL: /christine-villa/<slug> or /emvora-agrifoods/<slug>
const [, segment, rawSlug] = location.pathname.split('/');
const branch = branchFromSegment(segment);
const slug = decodeURIComponent(rawSlug || '');
document.body.dataset.page = branch || '';

await initApp();

const category = (await getCategories({ branch })).find((c) => c.slug === slug);
const b = BRANCHES[branch];

if (!category || !b) {
  $('[data-title]').textContent = 'Collection introuvable';
  $('[data-desc]').innerHTML = 'Cette collection n\'existe pas ou a été déplacée. <a href="/catalogue/">Voir tous les produits</a>.';
  $('[data-products-section]').hidden = true;
  setMeta({ title: 'Collection introuvable | CV-EMVORA', noindex: true });
} else {
  const url = `${location.origin}${categoryUrl(branch, category.slug)}`;
  $('[data-hero]').classList.add(`branch-${branch}`);
  $('[data-branch-label]').textContent = b.label;
  if (branch === 'lifestyle') $('[data-branch-label]').classList.add('eyebrow--lifestyle');
  $('[data-title]').textContent = category.name;
  $('[data-desc]').textContent = category.description || '';
  $('[data-crumbs]').innerHTML = `<li><a href="/">Accueil</a></li><li><a href="${b.path}">${esc(b.label)}</a></li><li aria-current="page">${esc(category.name)}</li>`;
  // The edge function (netlify/edge-functions/seo.js) may already have rendered the heading block.
  const prerendered = $('[data-hero]').hasAttribute('data-prerendered');
  if (prerendered) {
    /* cover image already in the HTML */
  } else if (category.cover_image) {
    $('[data-hero-inner]').insertAdjacentHTML('beforeend',
      `<div class="category-hero-media"><img ${imgAttrs(category.cover_image, '(min-width: 900px) 45vw, 100vw')} alt="" width="960" height="600" /></div>`);
  } else {
    $('[data-hero-inner]').classList.add('no-media');
  }
  const description = `${category.name}, ${b.label} (CV-EMVORA). ${category.description || ''} Commandez ou renseignez-vous sur WhatsApp.`.trim();
  setMeta({ title: `${category.name} | ${b.label} | CV-EMVORA`, description, image: category.cover_image?.replace(/-960\.webp$/, '.jpg'), url });
  setJsonLd('ld-breadcrumb', {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${location.origin}/` },
      { '@type': 'ListItem', position: 2, name: b.label, item: `${location.origin}${b.path}` },
      { '@type': 'ListItem', position: 3, name: category.name, item: url },
    ],
  });
  await mountCatalog($('[data-catalog]'), { branch, category: category.slug, syncUrl: true });
}
observeReveal();
