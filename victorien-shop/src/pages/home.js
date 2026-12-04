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
    .sort((a, b) => (b.category?.slug === 'scented-candles') - (a.category?.slug === 'scented-candles'))
    .slice(0, 4);
  renderGrid(featuredEl, featured, settings, {
    empty: emptyState({ title: 'New pieces are coming soon', text: 'Our featured selection is being prepared.' }),
  });

  const farm = (await getProducts({ branch: 'agriculture', category: 'fresh-produce', hideUnavailable: true })).slice(0, 4);
  if (farm.length) renderGrid(farmEl, farm, settings);
  else $('[data-farm-section]').hidden = true;
} catch (e) {
  console.error(e);
  featuredEl.innerHTML = '<p class="error-state">We could not load the products. Please refresh the page.</p>';
  $('[data-farm-section]').hidden = true;
}
observeReveal();
