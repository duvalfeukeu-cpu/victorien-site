import { esc, slugify, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { adminIcons, branchBadge, thumb, confirmDialog } from '../ui.js';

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
              <div class="item-meta">${branchBadge(c.branch)} ${c.is_service ? '<span class="badge">Service</span>' : ''}<span>/${esc(c.branch)}/${esc(c.slug)}</span> · <span>${counts[c.id]} product(s)</span></div>
            </div>
            <div class="item-actions">
              <button class="btn btn-outline btn-sm" data-act="edit">Edit</button>
              <button class="btn btn-sm btn-text-danger ${counts[c.id] ? 'is-muted' : ''}" data-act="delete" ${counts[c.id] ? `title="Move or delete its ${counts[c.id]} product(s) first"` : ''}>Delete</button>
            </div>
          </article>`).join('') || '<p class="hint">No categories yet.</p>'}</div>
      </section>`;

    host.innerHTML = `
      <div class="admin-head">
        <div><h1>Categories</h1><p>Organise the catalogue of each universe.</p></div>
        <button class="btn btn-primary" data-act="new">${adminIcons.plus}Add Category</button>
      </div>
      ${editing ? formHtml(editing) : ''}
      ${group('lifestyle', 'Lifestyle &amp; Shop')}
      ${group('agriculture', 'Agriculture')}`;
    if (editing) bindForm();
  }

  function formHtml(c) {
    return `
      <form class="panel form-grid form-grid--2" data-cat-form novalidate>
        <h2 class="span-2">${c.id ? `Edit “${esc(c.name)}”` : 'New category'}</h2>
        <div class="field"><label for="c-name">Name *</label><input class="input" id="c-name" name="name" required maxlength="80" value="${esc(c.name || '')}" /></div>
        <div class="field"><label for="c-slug">Slug</label><input class="input" id="c-slug" name="slug" maxlength="80" value="${esc(c.slug || '')}" /><p class="hint">Leave empty to generate it from the name.</p></div>
        <div class="field">
          <label for="c-branch">Business Branch *</label>
          <select id="c-branch" name="branch"><option value="lifestyle" ${c.branch !== 'agriculture' ? 'selected' : ''}>Lifestyle &amp; Shop</option><option value="agriculture" ${c.branch === 'agriculture' ? 'selected' : ''}>Agriculture</option></select>
          ${c.id ? '<p class="hint">Changing the branch also moves this category’s products.</p>' : ''}
        </div>
        <div class="field"><label for="c-order">Display order</label><input class="input" id="c-order" name="sort_order" type="number" step="1" value="${Number(c.sort_order ?? 0)}" /></div>
        <div class="field span-2"><label for="c-desc">Description</label><textarea class="textarea" id="c-desc" name="description" maxlength="600">${esc(c.description || '')}</textarea></div>
        <div class="field span-2">
          <span class="label">Cover image</span>
          <div class="toolbar-row">
            <div class="item-thumb" data-cover-preview>${thumb(c.cover_image)}</div>
            <label class="btn btn-outline btn-sm">${adminIcons.upload}Upload<input class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" data-cover /></label>
            ${c.cover_image ? '<button type="button" class="btn btn-sm btn-text-danger" data-cover-remove>Remove</button>' : ''}
          </div>
        </div>
        <label class="check span-2"><input type="checkbox" name="is_service" ${c.is_service ? 'checked' : ''} /> <span><strong>Service category</strong><br /><span class="hint">Items use “Ask for Information” and a service enquiry message on WhatsApp.</span></span></label>
        <div class="span-2 toolbar-row toolbar-row--end">
          <button type="button" class="btn btn-outline btn-sm" data-cancel>Cancel</button>
          <button class="btn btn-primary btn-sm" type="submit">Save Category</button>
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
      if (!data.name) { toast('Category name is required.'); form.name.focus(); return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await ctx.api.saveCategory(data);
        coverUploads = coverUploads.filter((u) => u !== data.cover_image);
        await discardUploads();
        await ctx.reload();
        editing = null;
        toast('Category saved.');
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
      if (count) { toast(`“${c.name}” still contains ${count} product(s). Move or delete them first.`); return; }
      if (!(await confirmDialog({ title: `Delete “${c.name}”?`, text: 'This category will be permanently deleted.' }))) return;
      try {
        await ctx.api.deleteCategory(c.id);
        await ctx.reload();
        toast('Category deleted.');
        draw();
      } catch (err) { toast(friendlyError(err).message); }
    }
  });

  draw();
  return discardUploads;
}
