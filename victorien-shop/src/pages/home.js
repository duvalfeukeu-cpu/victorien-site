import { initApp, observeReveal } from '../app.js';
import { getProducts } from '../lib/store/index.js';
import { renderGrid, skeletonCards, emptyState } from '../components/productCard.js';
import { $ } from '../lib/utils.js';

const featuredEl = $('[data-featured]');
const farmEl = $('[data-farm]');
featuredEl.innerHTML = skeletonCards(4);
farmEl.innerHTML = skeletonCards(2);

const settings = await initApp();

try {
  // Featured lifestyle products, scented candles always first (priority category).
  const featured = (await getProducts({ branch: 'lifestyle', featured: true, hideUnavailable: true }))
    .sort((a, b) => (b.category?.slug === 'bougies-parfumees') - (a.category?.slug === 'bougies-parfumees'))
    .slice(0, 4);
  renderGrid(featuredEl, featured, settings, {
    empty: emptyState({ title: 'De nouvelles pièces arrivent bientôt', text: 'Notre sélection est en préparation.' }),
  });

  const farm = (await getProducts({ branch: 'agriculture', category: 'produits-frais', hideUnavailable: true })).slice(0, 4);
  if (farm.length) renderGrid(farmEl, farm, settings);
  else $('[data-farm-section]').hidden = true;
} catch (e) {
  console.error(e);
  featuredEl.innerHTML = '<p class="error-state">Impossible de charger les produits. Actualisez la page.</p>';
  $('[data-farm-section]').hidden = true;
}
observeReveal();
