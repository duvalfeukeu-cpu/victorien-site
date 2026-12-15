import { esc, slugify, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { adminIcons, branchBadge, thumb, confirmDialog } from '../ui.js';
import { categoryUrl } from '../../lib/paths.js';

export async function renderCategories(view, ctx) {
  // Own container: listeners must not survive when the router renders another view.
  const host = document.createElement('div');
  view.replaceChildren(host);
  let editing = null; // category being edited, {} for a new one
  let coverUploads = [];

  function draw() {
    const counts = Object.fromEntries(ctx.categories.map((c) => [c.id, ctx.products.filter((p) => p.category_id === c.id).length]));
    const group = (branch, title) => `
      <section class="panel">
        <h2>${title}</h2>
        <div class="item-list">${ctx.categories.filter((c) => c.branch === branch).map((c) => `
          <article class="item" data-id="${esc(c.id)}">
            <div class="item-thumb">${thumb(c.cover_image)}</div>
            <div class="item-main">
              <h2>${esc(c.name)}</h2>
              <div class="item-meta">${branchBadge(c.branch)} ${c.is_service ? '<span class="badge">Prestation</span>' : ''}<span>${esc(categoryUrl(c.branch, c.slug))}</span> · <span>${counts[c.id]} produit(s)</span></div>
            </div>
            <div class="item-actions">
              <button class="btn btn-outline btn-sm" data-act="edit">Modifier</button>
              <button class="btn btn-sm btn-text-danger ${counts[c.id] ? 'is-muted' : ''}" data-act="delete" ${counts[c.id] ? `title="Déplacez ou supprimez d’abord ses ${counts[c.id]} produit(s)"` : ''}>Supprimer</button>
            </div>
          </article>`).join('') || '<p class="hint">Aucune catégorie pour l’instant.</p>'}</div>
      </section>`;

    host.innerHTML = `
      <div class="admin-head">
        <div><h1>Catégories</h1><p>Organisez le catalogue de chaque univers.</p></div>
        <button class="btn btn-primary" data-act="new">${adminIcons.plus}Ajouter une catégorie</button>
      </div>
      ${editing ? formHtml(editing) : ''}
      ${group('lifestyle', 'Christine Villa')}
      ${group('agriculture', 'EMVORA Agrifoods')}`;
    if (editing) bindForm();
  }

  function formHtml(c) {
    return `
      <form class="panel form-grid form-grid--2" data-cat-form novalidate>
        <h2 class="span-2">${c.id ? `Modifier « ${esc(c.name)} »` : 'Nouvelle catégorie'}</h2>
        <div class="field"><label for="c-name">Nom *</label><input class="input" id="c-name" name="name" required maxlength="80" value="${esc(c.name || '')}" /></div>
        <div class="field"><label for="c-slug">Slug</label><input class="input" id="c-slug" name="slug" maxlength="80" value="${esc(c.slug || '')}" /><p class="hint">Laissez vide pour le créer à partir du nom.</p></div>
        <div class="field">
          <label for="c-branch">Univers *</label>
          <select id="c-branch" name="branch"><option value="lifestyle" ${c.branch !== 'agriculture' ? 'selected' : ''}>Christine Villa</option><option value="agriculture" ${c.branch === 'agriculture' ? 'selected' : ''}>EMVORA Agrifoods</option></select>
          ${c.id ? '<p class="hint">Changer d’univers déplace aussi les produits de cette catégorie.</p>' : ''}
        </div>
        <div class="field"><label for="c-order">Ordre d’affichage</label><input class="input" id="c-order" name="sort_order" type="number" step="1" value="${Number(c.sort_order ?? 0)}" /></div>
        <div class="field span-2"><label for="c-desc">Description</label><textarea class="textarea" id="c-desc" name="description" maxlength="600">${esc(c.description || '')}</textarea></div>
        <div class="field span-2">
          <span class="label">Image de couverture</span>
          <div class="toolbar-row">
            <div class="item-thumb" data-cover-preview>${thumb(c.cover_image)}</div>
            <label class="btn btn-outline btn-sm">${adminIcons.upload}Envoyer une image<input class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" data-cover /></label>
            ${c.cover_image ? '<button type="button" class="btn btn-sm btn-text-danger" data-cover-remove>Retirer</button>' : ''}
          </div>
        </div>
        <label class="check span-2"><input type="checkbox" name="is_service" ${c.is_service ? 'checked' : ''} /> <span><strong>Catégorie de prestations</strong><br /><span class="hint">Les éléments affichent « Demander des informations » et préparent une demande de prestation sur WhatsApp.</span></span></label>
        <div class="span-2 toolbar-row toolbar-row--end">
          <button type="button" class="btn btn-outline btn-sm" data-cancel>Annuler</button>
          <button class="btn btn-primary btn-sm" type="submit">Enregistrer la catégorie</button>
        </div>
      </form>`;
  }

  function bindForm() {
    const form = host.querySelector('[data-cat-form]');
    form.querySelector('[data-cancel]').addEventListener('click', async () => { await discardUploads(); editing = null; draw(); });
    form.querySelector('[data-cover]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const url = await ctx.api.uploadImage(file);
        coverUploads.push(url);
        editing = { ...editing, ...readForm(form), cover_image: url };
        draw();
      } catch (err) { toast(friendlyError(err).message); }
    });
    form.querySelector('[data-cover-remove]')?.addEventListener('click', () => {
      editing = { ...editing, ...readForm(form), cover_image: null };
      draw();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = { ...editing, ...readForm(form) };
      if (!data.name) { toast('Le nom de la catégorie est obligatoire.'); form.name.focus(); return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await ctx.api.saveCategory(data);
        coverUploads = coverUploads.filter((u) => u !== data.cover_image);
        await discardUploads();
        await ctx.reload();
        editing = null;
        toast('Catégorie enregistrée.');
        draw();
      } catch (err) {
        toast(friendlyError(err).message);
        btn.disabled = false;
      }
    });
    form.name.focus();
  }

  function readForm(form) {
    return {
      name: form.name.value.trim(),
      slug: slugify(form.slug.value || form.name.value),
      branch: form.branch.value,
      sort_order: Number(form.sort_order.value) || 0,
      description: form.description.value.trim(),
      is_service: form.is_service.checked,
    };
  }

  async function discardUploads() {
    for (const url of coverUploads) await ctx.api.removeImage(url).catch(() => {});
    coverUploads = [];
  }

  host.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'new') { editing = { branch: 'lifestyle', sort_order: ctx.categories.length + 1 }; draw(); return; }
    const c = ctx.categories.find((x) => x.id === btn.closest('[data-id]')?.dataset.id);
    if (!c) return;
    if (btn.dataset.act === 'edit') { editing = structuredClone(c); draw(); window.scrollTo(0, 0); return; }
    if (btn.dataset.act === 'delete') {
      const count = ctx.products.filter((p) => p.category_id === c.id).length;
      if (count) { toast(`« ${c.name} » contient encore ${count} produit(s). Déplacez-les ou supprimez-les d’abord.`); return; }
      if (!(await confirmDialog({ title: `Supprimer « ${c.name} » ?`, text: 'Cette catégorie sera définitivement supprimée.' }))) return;
      try {
        await ctx.api.deleteCategory(c.id);
        await ctx.reload();
        toast('Catégorie supprimée.');
        draw();
      } catch (err) { toast(friendlyError(err).message); }
    }
  });

  draw();
  return discardUploads;
}
