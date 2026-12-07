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
      <div><h1>Produits</h1><p data-count></p></div>
      <a class="btn btn-primary" href="#/products/new">${adminIcons.plus}Ajouter un produit</a>
    </div>
    <div class="filters">
      <div class="search-field"><label class="visually-hidden" for="ps">Rechercher</label><input id="ps" type="search" placeholder="Rechercher un produit…" value="${esc(state.search)}" /></div>
      <label class="visually-hidden" for="pb">Univers</label>
      <select class="select" id="pb" data-f="branch"><option value="">Tous les univers</option><option value="lifestyle">Christine Villa</option><option value="agriculture">EMVORA Agrifoods</option></select>
      <label class="visually-hidden" for="pst">Statut</label>
      <select class="select" id="pst" data-f="status"><option value="">Tous les statuts</option><option value="published">Publiés</option><option value="draft">Brouillons</option></select>
      <label class="visually-hidden" for="pav">Disponibilité</label>
      <select class="select" id="pav" data-f="availability"><option value="">Toute disponibilité</option><option value="available">Disponible</option><option value="made_to_order">Sur commande</option><option value="seasonal">Selon la saison</option><option value="unavailable">Momentanément indisponible</option></select>
    </div>
    <div class="item-list" data-list></div>`;

  view.querySelectorAll('[data-f]').forEach((sel) => { sel.value = state[sel.dataset.f]; });
  const list = view.querySelector('[data-list]');

  function draw() {
    let items = filterProducts(ctx.products, { branch: state.branch || undefined, search: state.search });
    if (state.status) items = items.filter((p) => (state.status === 'published') === (p.status === 'published'));
    if (state.availability) items = items.filter((p) => p.availability === state.availability);
    items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    view.querySelector('[data-count]').textContent = `${items.length} sur ${ctx.products.length} produit(s)`;
    list.innerHTML = items.length ? items.map((p) => {
      const price = formatPrice(p.price, p.currency);
      return `<article class="item" data-id="${esc(p.id)}">
        <div class="item-thumb">${thumb(p.main_image)}</div>
        <div class="item-main">
          <h2>${esc(p.name)}</h2>
          <div class="item-meta">${branchBadge(p.branch)} ${statusBadge(p.status)} ${p.featured ? '<span class="badge badge--featured">★ En vedette</span>' : ''}
            <span>${esc(p.category?.name ?? 'Sans catégorie')}</span> · <span>${price ? esc(price) : 'Prix sur demande'}</span> · <span>${esc(availabilityLabel(p.availability))}</span></div>
        </div>
        <div class="item-actions">
          <a class="btn btn-outline btn-sm" href="#/products/${esc(p.id)}">Modifier</a>
          <button class="btn btn-outline btn-sm" data-act="publish">${p.status === 'published' ? 'Dépublier' : 'Publier'}</button>
          <button class="btn btn-outline btn-sm" data-act="feature" aria-pressed="${p.featured}">${p.featured ? 'Retirer de la vedette' : 'Mettre en vedette'}</button>
          <button class="btn btn-sm btn-text-danger" data-act="delete">Supprimer</button>
        </div>
      </article>`;
    }).join('') : `<div class="empty-state"><h2>Aucun produit trouvé</h2><p>Modifiez les filtres ou ajoutez un produit.</p><a class="btn btn-primary" href="#/products/new">Ajouter un produit</a></div>`;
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
        const ok = await confirmDialog({ title: `Supprimer « ${p.name} » ?`, text: 'Ce produit et ses images seront définitivement supprimés.' });
        if (!ok) return;
        await ctx.api.deleteProduct(id);
        toast('Produit supprimé.');
      } else if (btn.dataset.act === 'publish') {
        await ctx.api.saveProduct({ ...p, status: p.status === 'published' ? 'draft' : 'published' });
        toast(p.status === 'published' ? 'Produit dépublié.' : 'Produit publié.');
      } else if (btn.dataset.act === 'feature') {
        await ctx.api.saveProduct({ ...p, featured: !p.featured });
        toast(p.featured ? 'Retiré de la vedette.' : 'Mis en vedette.');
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
