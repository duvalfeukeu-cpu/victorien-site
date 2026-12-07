import { initApp, observeReveal } from '../app.js';
import { getProducts } from '../lib/store/index.js';
import { renderGrid, skeletonCards } from '../components/productCard.js';
import { renderCategoryTiles } from '../components/categoryTiles.js';
import { mountCatalog } from '../components/catalogView.js';
import { $ } from '../lib/utils.js';

const candlesEl = $('[data-candles]');
candlesEl.innerHTML = skeletonCards(2);

const settings = await initApp();

const tasks = [
  getProducts({ branch: 'lifestyle', category: 'bougies-parfumees' }).then((candles) => {
    if (candles.length) renderGrid(candlesEl, candles.slice(0, 2), settings, { sizes: '(min-width: 900px) 20vw, 50vw' });
    else candlesEl.remove();
  }),
  renderCategoryTiles($('[data-categories="lifestyle"]'), 'lifestyle'),
  mountCatalog($('[data-catalog]'), { branch: 'lifestyle', categoryFilter: true, syncUrl: true }),
];
const results = await Promise.allSettled(tasks);
results.filter((r) => r.status === 'rejected').forEach((r) => console.error(r.reason));
observeReveal();
