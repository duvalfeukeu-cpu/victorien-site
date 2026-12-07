import { getProducts, getCategories, getSettings } from '../lib/store/index.js';
import { esc, debounce } from '../lib/utils.js';
import { icons } from '../lib/icons.js';
import { BRANCHES } from '../lib/config.js';
import { renderGrid, skeletonCards, emptyState } from './productCard.js';
import { waUrl, GENERAL_MESSAGES } from '../lib/whatsapp.js';

/**
 * Searchable, filterable product grid.
 * options: branch (fixed), category (fixed), branchFilter (bool), categoryFilter (bool), syncUrl (bool)
 */
export async function mountCatalog(root, opts = {}) {
  const params = new URLSearchParams(location.search);
  const state = {
    search: params.get('q') || '',
    branch: opts.branch || (opts.branchFilter ? params.get('branch') || '' : ''),
    category: opts.category || (opts.categoryFilter ? params.get('category') || '' : ''),
    hideUnavailable: params.get('available') === '1',
  };
  const uid = Math.random().toString(36).slice(2, 7);

  root.innerHTML = `
    <h2 class="visually-hidden">Produits</h2>
    <div class="catalog-toolbar">
      <div class="toolbar-row">
        <div class="search-field">
          ${icons.search}
          <label class="visually-hidden" for="q-${uid}">Rechercher un produit</label>
          <input id="q-${uid}" type="search" placeholder="Rechercher un produit…" value="${esc(state.search)}" autocomplete="off" enterkeyhint="search" />
        </div>
        ${opts.branchFilter ? `
        <label class="visually-hidden" for="b-${uid}">Univers</label>
        <select class="select" id="b-${uid}" data-branch>
          <option value="">Tous les univers</option>
          ${Object.entries(BRANCHES).map(([k, v]) => `<option value="${k}" ${state.branch === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
        </select>` : ''}
        <label class="toggle"><input type="checkbox" data-available ${state.hideUnavailable ? 'checked' : ''} /> Disponibles uniquement</label>
      </div>
      ${opts.categoryFilter ? '<div class="chips" role="group" aria-label="Filtrer par catégorie" data-chips></div>' : ''}
      <p class="result-count" aria-live="polite" data-count></p>
    </div>
    <div class="product-grid" data-grid aria-busy="true">${skeletonCards(4)}</div>`;

  const grid = root.querySelector('[data-grid]');
  const countEl = root.querySelector('[data-count]');
  const chipsEl = root.querySelector('[data-chips]');

  let settings;
  let categories;
  try {
    [settings, categories] = await Promise.all([getSettings(), getCategories()]);
  } catch (e) {
    grid.innerHTML = `<p class="error-state">Impossible de charger le catalogue. Actualisez la page.</p>`;
    console.error(e);
    return;
  }

  function renderChips() {
    if (!chipsEl) return;
    const cats = categories.filter((c) => !state.branch || c.branch === state.branch);
    if (state.category && !cats.some((c) => c.slug === state.category)) state.category = '';
    chipsEl.innerHTML = [`<button type="button" class="chip" data-cat="" aria-pressed="${!state.category}">Toutes</button>`]
      .concat(cats.map((c) => `<button type="button" class="chip" data-cat="${esc(c.slug)}" aria-pressed="${state.category === c.slug}">${esc(c.name)}</button>`))
      .join('');
  }

  function syncUrl() {
    if (!opts.syncUrl) return;
    const p = new URLSearchParams();
    if (state.search) p.set('q', state.search);
    if (opts.branchFilter && state.branch) p.set('branch', state.branch);
    if (opts.categoryFilter && state.category) p.set('category', state.category);
    if (state.hideUnavailable) p.set('available', '1');
    const qs = p.toString();
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}`);
  }

  async function update() {
    const products = await getProducts({
      branch: state.branch || undefined,
      category: state.category || undefined,
      search: state.search,
      hideUnavailable: state.hideUnavailable,
    });
    countEl.textContent = `${products.length} ${products.length > 1 ? 'produits' : 'produit'}`;
    const wa = waUrl(settings, GENERAL_MESSAGES[state.branch || 'general'](settings));
    const filtered = state.search || state.hideUnavailable;
    renderGrid(grid, products, settings, {
      empty: emptyState(filtered
        ? { title: 'Aucun produit ne correspond', text: 'Essayez une autre recherche ou retirez les filtres.' }
        : {
          title: 'De nouvelles pièces arrivent bientôt',
          text: 'Cette collection est en préparation. Demandez-nous sur WhatsApp ce qui est disponible en ce moment.',
          action: wa ? `<a class="btn btn-primary" href="${esc(wa)}" target="_blank" rel="noopener">${icons.whatsapp}Demander sur WhatsApp</a>` : '',
        }),
    });
    syncUrl();
  }

  root.querySelector('input[type="search"]').addEventListener('input', debounce((e) => { state.search = e.target.value.trim(); update(); }, 180));
  root.querySelector('[data-available]').addEventListener('change', (e) => { state.hideUnavailable = e.target.checked; update(); });
  root.querySelector('[data-branch]')?.addEventListener('change', (e) => { state.branch = e.target.value; renderChips(); update(); });
  chipsEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.category = btn.dataset.cat;
    renderChips();
    update();
  });

  renderChips();
  await update();
}
