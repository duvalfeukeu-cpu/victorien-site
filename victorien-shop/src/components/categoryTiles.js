import { getCategories, getProducts } from '../lib/store/index.js';
import { esc, imgAttrs } from '../lib/utils.js';
import { categoryUrl } from '../lib/paths.js';

export async function renderCategoryTiles(el, branch) {
  if (!el) return;
  const [cats, products] = await Promise.all([getCategories({ branch }), getProducts({ branch })]);
  el.innerHTML = cats.map((c) => {
    const count = products.filter((p) => p.category_id === c.id).length;
    const media = c.cover_image
      ? `<img ${imgAttrs(c.cover_image, '(min-width: 900px) 25vw, 50vw')} alt="" loading="lazy" width="480" height="640" />`
      : `<div class="placeholder-media" aria-hidden="true">${esc(c.name)}</div>`;
    const sub = count ? `${count} ${count > 1 ? 'produits' : 'produit'}` : 'Bientôt disponible';
    return `<a class="category-tile reveal" href="${categoryUrl(branch, c.slug)}">
      ${media}
      <span class="ct-label"><strong>${esc(c.name)}</strong><span>${sub}</span></span>
    </a>`;
  }).join('');
}
