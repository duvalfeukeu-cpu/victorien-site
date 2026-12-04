import { esc, safeUrl, slugify, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { productCard } from '../../components/productCard.js';
import { adminIcons, confirmDialog } from '../ui.js';

const CURRENCIES = ['XAF', 'XOF', 'NGN', 'GHS', 'EUR', 'USD', 'GBP'];
const AVAIL = [['available', 'Available'], ['made_to_order', 'Made to order'], ['seasonal', 'Seasonal'], ['unavailable', 'Unavailable']];

export async function renderProductForm(view, ctx, id) {
  const isNew = id === 'new';
  const existing = isNew ? null : ctx.products.find((p) => p.id === id);
  if (!isNew && !existing) {
    view.innerHTML = '<p class="notice notice--error">Product not found.</p><p class="mt-2"><a class="link-arrow" href="#/products">← Back to products</a></p>';
    return null;
  }

  const p = existing ? structuredClone(existing) : {
    name: '', slug: '', description: '', price: null,
    currency: ctx.settings.currency || 'XAF',
    main_image: '', images: [],
    branch: 'lifestyle', category_id: '',
    availability: 'available', featured: false, status: 'draft',
  };
  // All images in one ordered list; the first one is the main image.
  let gallery = [p.main_image, ...(p.images || [])].filter(Boolean);
  const uploadedThisSession = new Set(); // removed from Storage if the form is abandoned
  const removedOnSave = new Set();       // removed from Storage only once the product is saved
  let slugTouched = !isNew;
  let saved = false;
  let dirty = false;

  view.innerHTML = `
    <div class="admin-head">
      <div>
        <p><a class="link-arrow" href="#/products">← Products</a></p>
        <h1 class="mt-2">${isNew ? 'Add Product' : 'Edit Product'}</h1>
      </div>
      ${!isNew && existing.status === 'published' ? `<a class="btn btn-outline btn-sm" href="/product/${esc(existing.slug)}" target="_blank" rel="noopener">View page ↗</a>` : ''}
      ${!isNew && existing.status !== 'published' ? `<a class="btn btn-outline btn-sm" href="/product/${esc(existing.slug)}" target="_blank" rel="noopener">Preview draft ↗</a>` : ''}
    </div>
    <form class="editor" data-form novalidate>
      <div class="form-grid">
        <section class="panel form-grid form-grid--2">
          <div class="field span-2">
            <label for="f-name">Product Name *</label>
            <input class="input" id="f-name" name="name" required maxlength="120" value="${esc(p.name)}" />
            <p class="field-error" data-err="name" hidden></p>
          </div>
          <div class="field span-2">
            <label for="f-slug">Slug (web address)</label>
            <input class="input" id="f-slug" name="slug" maxlength="80" value="${esc(p.slug)}" pattern="[a-z0-9-]+" />
            <p class="hint">/product/<span data-slug-preview>${esc(p.slug || '…')}</span></p>
          </div>
          <div class="field span-2">
            <span class="label">Business Branch *</span>
            <div class="segmented" role="radiogroup" aria-label="Business Branch">
              <label><input type="radio" name="branch" value="lifestyle" ${p.branch === 'lifestyle' ? 'checked' : ''} /><span>Lifestyle &amp; Shop</span></label>
              <label><input type="radio" name="branch" value="agriculture" ${p.branch === 'agriculture' ? 'checked' : ''} /><span>Agriculture</span></label>
            </div>
          </div>
          <div class="field span-2">
            <label for="f-category">Category *</label>
            <select id="f-category" name="category_id" required></select>
            <p class="field-error" data-err="category_id" hidden></p>
          </div>
          <div class="field span-2">
            <label for="f-desc">Description</label>
            <textarea class="textarea" id="f-desc" name="description" maxlength="4000">${esc(p.description || '')}</textarea>
            <p class="hint">Leave an empty line between paragraphs.</p>
          </div>
        </section>

        <section class="panel">
          <h2>Images</h2>
          <label class="dropzone" data-drop>
            ${adminIcons.upload}
            <span><strong>Upload Product Images</strong><br />JPG, PNG or WebP, several at once. They are resized automatically.</span>
            <input class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple data-file />
          </label>
          <div class="image-list" data-images></div>
          <p class="hint mt-2">The image marked “Main” is shown on cards and when sharing the product.</p>
        </section>

        <section class="panel form-grid form-grid--2">
          <div class="field">
            <label for="f-price">Price (optional)</label>
            <input class="input" id="f-price" name="price" type="number" min="0" step="any" inputmode="decimal" value="${p.price ?? ''}" />
            <p class="hint">Leave empty to show “Contact for Price”.</p>
          </div>
          <div class="field">
            <label for="f-currency">Currency</label>
            <select id="f-currency" name="currency">${[...new Set([p.currency, ...CURRENCIES])].filter(Boolean).map((c) => `<option ${c === p.currency ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          </div>
          <div class="field">
            <label for="f-avail">Availability</label>
            <select id="f-avail" name="availability">${AVAIL.map(([v, l]) => `<option value="${v}" ${p.availability === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
          </div>
          <div class="field">
            <span class="label">Publication Status</span>
            <div class="segmented" role="radiogroup" aria-label="Publication Status">
              <label><input type="radio" name="status" value="draft" ${p.status !== 'published' ? 'checked' : ''} /><span>Draft</span></label>
              <label><input type="radio" name="status" value="published" ${p.status === 'published' ? 'checked' : ''} /><span>Published</span></label>
            </div>
          </div>
          <label class="check span-2"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''} /> <span><strong>Featured</strong><br /><span class="hint">Shown on the home page (scented candles always come first).</span></span></label>
        </section>
      </div>

      <aside class="editor-aside panel" aria-label="Product preview">
        <h2>Preview</h2>
        <div class="preview-card" data-preview></div>
        <p class="hint mt-2">This is how the product card looks on the website.</p>
      </aside>

      <div class="form-actions">
        ${isNew ? '' : '<button type="button" class="btn btn-sm btn-text-danger" data-delete>Delete</button>'}
        <span class="spacer"></span>
        <a class="btn btn-outline btn-sm" href="#/products">Cancel</a>
        <button class="btn btn-primary btn-sm" type="submit" data-save>Save Product</button>
      </div>
    </form>`;

  const form = view.querySelector('[data-form]');
  const catSelect = form.querySelector('#f-category');
  const imagesEl = view.querySelector('[data-images]');

  function fillCategories() {
    const branch = form.branch.value;
    const cats = ctx.categories.filter((c) => c.branch === branch);
    if (!cats.some((c) => c.id === p.category_id)) p.category_id = '';
    catSelect.innerHTML = `<option value="">Choose a category…</option>${cats.map((c) => `<option value="${esc(c.id)}" ${c.id === p.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`;
  }

  function current() {
    const priceRaw = form.price.value.trim();
    return {
      ...p,
      name: form.name.value.trim(),
      slug: slugify(form.slug.value || form.name.value),
      branch: form.branch.value,
      category_id: catSelect.value,
      description: form.description.value.trim(),
      price: priceRaw === '' ? null : Number(priceRaw),
      currency: form.currency.value,
      availability: form.availability.value,
      status: form.status.value,
      featured: form.featured.checked,
      main_image: gallery[0] || null,
      images: gallery.slice(1),
      category: ctx.categories.find((c) => c.id === catSelect.value) || null,
    };
  }

  function drawImages() {
    imagesEl.innerHTML = gallery.map((url, i) => `
      <div class="image-item ${i === 0 ? 'is-main' : ''}" data-i="${i}">
        ${i === 0 ? '<span class="badge badge--published main-flag">Main</span>' : ''}
        <img src="${esc(safeUrl(url).replace(/-960\.webp$/, '-480.webp'))}" alt="Product image ${i + 1}" />
        <div class="img-actions">
          <button type="button" data-img="main" ${i === 0 ? 'disabled' : ''} aria-label="Select image ${i + 1} as main image">${i === 0 ? '✓ Main' : 'Set main'}</button>
          <button type="button" class="remove" data-img="remove" aria-label="Remove image ${i + 1}">Remove</button>
        </div>
      </div>`).join('');
  }

  function drawPreview() {
    view.querySelector('[data-preview]').innerHTML = productCard({ ...current(), name: current().name || 'Product name' }, ctx.settings);
  }

  async function upload(files) {
    for (const file of files) {
      const placeholder = document.createElement('div');
      placeholder.className = 'image-item is-uploading';
      placeholder.innerHTML = '<div class="placeholder-media">Uploading…</div>';
      imagesEl.append(placeholder);
      try {
        const url = await ctx.api.uploadImage(file);
        gallery.push(url);
        uploadedThisSession.add(url);
        dirty = true;
      } catch (err) {
        toast(friendlyError(err).message);
      }
      drawImages();
      drawPreview();
    }
  }

  function showError(name, msg) {
    const el = form.querySelector(`[data-err="${name}"]`);
    el.textContent = msg;
    el.hidden = !msg;
  }

  // ---- events ----
  form.addEventListener('input', (e) => {
    dirty = true;
    if (e.target.name === 'name' && !slugTouched) form.slug.value = slugify(form.name.value);
    if (e.target.name === 'slug') slugTouched = true;
    view.querySelector('[data-slug-preview]').textContent = slugify(form.slug.value || form.name.value) || '…';
    drawPreview();
  });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'branch') { fillCategories(); }
    drawPreview();
  });
  view.querySelector('[data-file]').addEventListener('change', (e) => { upload([...e.target.files]); e.target.value = ''; });
  const drop = view.querySelector('[data-drop]');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); upload([...e.dataTransfer.files]); });

  imagesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-img]');
    if (!btn) return;
    const i = Number(btn.closest('[data-i]').dataset.i);
    if (btn.dataset.img === 'main') {
      const [img] = gallery.splice(i, 1);
      gallery.unshift(img);
    } else {
      const [img] = gallery.splice(i, 1);
      removedOnSave.add(img);
    }
    dirty = true;
    drawImages();
    drawPreview();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = current();
    let ok = true;
    showError('name', data.name ? '' : 'Product name is required.');
    showError('category_id', data.category_id ? '' : 'Please choose a category for this branch.');
    if (!data.name || !data.category_id) ok = false;
    if (data.price !== null && (Number.isNaN(data.price) || data.price < 0)) { toast('The price must be a positive number.'); ok = false; }
    if (!ok) { form.querySelector('.field-error:not([hidden])')?.closest('.field')?.querySelector('input,select')?.focus(); return; }
    if (!gallery.length && data.status === 'published'
      && !(await confirmDialog({ title: 'Publish without an image?', text: 'At least one image is recommended. Publish anyway?', okLabel: 'Publish' }))) return;

    const btn = view.querySelector('[data-save]');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const { category: _ignored, ...row } = data;
      const savedProduct = await ctx.api.saveProduct(isNew ? row : { ...row, id: existing.id });
      saved = true;
      dirty = false;
      // Clean up images the admin removed (only those uploaded to our Storage bucket).
      for (const url of removedOnSave) if (!gallery.includes(url)) await ctx.api.removeImage(url).catch(() => {});
      await ctx.reload();
      toast(isNew ? 'Product created.' : 'Product saved.');
      const target = `#/products/${savedProduct.id}`;
      if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else location.hash = target;
    } catch (err) {
      toast(friendlyError(err).message);
      btn.disabled = false;
      btn.textContent = 'Save Product';
    }
  });

  view.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: `Delete "${existing.name}"?`, text: 'This product and its uploaded images will be permanently deleted.' }))) return;
    try {
      await ctx.api.deleteProduct(existing.id);
      saved = true;
      await ctx.reload();
      toast('Product deleted.');
      location.hash = '#/products';
    } catch (err) {
      toast(friendlyError(err).message);
    }
  });

  const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);

  fillCategories();
  drawImages();
  drawPreview();
  form.name.focus({ preventScroll: true });

  // Called by the router when leaving the page.
  return async () => {
    window.removeEventListener('beforeunload', beforeUnload);
    if (!saved) {
      for (const url of uploadedThisSession) await ctx.api.removeImage(url).catch(() => {});
    }
  };
}
