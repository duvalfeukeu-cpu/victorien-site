import { esc, formatPrice, availabilityLabel, debounce, toast } from '../../lib/utils.js';
import { filterProducts } from '../../lib/store/query.js';
import { friendlyError } from '../../lib/store/errors.js';
import { adminIcons, branchBadge, statusBadge, thumb, confirmDialog } from '../ui.js';

export async function renderProducts(view, ctx) {
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const state = {
    search: qs.get('q') || '',
    branch: qs.get('branch') || '',
    status: qs.get('status') || '',
    availability: qs.get('availability') || '',
  };

  view.innerHTML = `
    <div class="admin-head">
      <div><h1>Products</h1><p data-count></p></div>
      <a class="btn btn-primary" href="#/products/new">${adminIcons.plus}Add Product</a>
    </div>
    <div class="filters">
      <div class="search-field"><label class="visually-hidden" for="ps">Search</label><input id="ps" type="search" placeholder="Search products…" value="${esc(state.search)}" /></div>
      <label class="visually-hidden" for="pb">Branch</label>
      <select class="select" id="pb" data-f="branch"><option value="">All branches</option><option value="lifestyle">Lifestyle</option><option value="agriculture">Agriculture</option></select>
      <label class="visually-hidden" for="pst">Status</label>
      <select class="select" id="pst" data-f="status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select>
      <label class="visually-hidden" for="pav">Availability</label>
      <select class="select" id="pav" data-f="availability"><option value="">Any availability</option><option value="available">Available</option><option value="made_to_order">Made to order</option><option value="seasonal">Seasonal</option><option value="unavailable">Unavailable</option></select>
    </div>
    <div class="item-list" data-list></div>`;

  view.querySelectorAll('[data-f]').forEach((sel) => { sel.value = state[sel.dataset.f]; });
  const list = view.querySelector('[data-list]');

  function draw() {
    let items = filterProducts(ctx.products, { branch: state.branch || undefined, search: state.search });
    if (state.status) items = items.filter((p) => (state.status === 'published') === (p.status === 'published'));
    if (state.availability) items = items.filter((p) => p.availability === state.availability);
    items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    view.querySelector('[data-count]').textContent = `${items.length} of ${ctx.products.length} products`;
    list.innerHTML = items.length ? items.map((p) => {
      const price = formatPrice(p.price, p.currency);
      return `<article class="item" data-id="${esc(p.id)}">
        <div class="item-thumb">${thumb(p.main_image)}</div>
        <div class="item-main">
          <h2>${esc(p.name)}</h2>
          <div class="item-meta">${branchBadge(p.branch)} ${statusBadge(p.status)} ${p.featured ? '<span class="badge badge--featured">★ Featured</span>' : ''}
            <span>${esc(p.category?.name ?? 'No category')}</span> · <span>${price ? esc(price) : 'Contact for Price'}</span> · <span>${esc(availabilityLabel(p.availability))}</span></div>
        </div>
        <div class="item-actions">
          <a class="btn btn-outline btn-sm" href="#/products/${esc(p.id)}">Edit</a>
          <button class="btn btn-outline btn-sm" data-act="publish">${p.status === 'published' ? 'Unpublish' : 'Publish'}</button>
          <button class="btn btn-outline btn-sm" data-act="feature" aria-pressed="${p.featured}">${p.featured ? 'Unfeature' : 'Feature'}</button>
          <button class="btn btn-sm btn-text-danger" data-act="delete">Delete</button>
        </div>
      </article>`;
    }).join('') : `<div class="empty-state"><h3>No products found</h3><p>Change the filters or add a new product.</p><a class="btn btn-primary" href="#/products/new">Add Product</a></div>`;
  }

  view.querySelector('#ps').addEventListener('input', debounce((e) => { state.search = e.target.value; draw(); }, 150));
  view.querySelectorAll('[data-f]').forEach((sel) => sel.addEventListener('change', () => { state[sel.dataset.f] = sel.value; draw(); }));

  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = btn.closest('[data-id]').dataset.id;
    const p = ctx.products.find((x) => x.id === id);
    try {
      btn.disabled = true;
      if (btn.dataset.act === 'delete') {
        const ok = await confirmDialog({ title: `Delete "${p.name}"?`, text: 'This product and its uploaded images will be permanently deleted.' });
        if (!ok) return;
        await ctx.api.deleteProduct(id);
        toast('Product deleted.');
      } else if (btn.dataset.act === 'publish') {
        await ctx.api.saveProduct({ ...p, status: p.status === 'published' ? 'draft' : 'published' });
        toast(p.status === 'published' ? 'Product unpublished.' : 'Product published.');
      } else if (btn.dataset.act === 'feature') {
        await ctx.api.saveProduct({ ...p, featured: !p.featured });
        toast(p.featured ? 'Removed from featured.' : 'Marked as featured.');
      }
      await ctx.reload();
      draw();
    } catch (err) {
      toast(friendlyError(err).message);
    } finally {
      btn.disabled = false;
    }
  });

  draw();
}
