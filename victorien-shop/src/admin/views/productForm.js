import { esc, safeUrl, slugify, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { productCard } from '../../components/productCard.js';
import { adminIcons, confirmDialog } from '../ui.js';
import { productUrl } from '../../lib/paths.js';

const CURRENCIES = ['XAF', 'XOF', 'NGN', 'GHS', 'EUR', 'USD', 'GBP'];
const AVAIL = [['available', 'Disponible'], ['made_to_order', 'Sur commande'], ['seasonal', 'Selon la saison'], ['unavailable', 'Momentanément indisponible']];

export async function renderProductForm(view, ctx, id) {
  const isNew = id === 'new';
  const existing = isNew ? null : ctx.products.find((p) => p.id === id);
  if (!isNew && !existing) {
    view.innerHTML = '<p class="notice notice--error">Produit introuvable.</p><p class="mt-2"><a class="link-arrow" href="#/products">← Retour aux produits</a></p>';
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
        <p><a class="link-arrow" href="#/products">← Produits</a></p>
        <h1 class="mt-2">${isNew ? 'Ajouter un produit' : 'Modifier le produit'}</h1>
      </div>
      ${!isNew && existing.status === 'published' ? `<a class="btn btn-outline btn-sm" href="${esc(productUrl(existing.slug))}" target="_blank" rel="noopener">Voir la page ↗</a>` : ''}
      ${!isNew && existing.status !== 'published' ? `<a class="btn btn-outline btn-sm" href="${esc(productUrl(existing.slug))}" target="_blank" rel="noopener">Aperçu du brouillon ↗</a>` : ''}
    </div>
    <form class="editor" data-form novalidate>
      <div class="form-grid">
        <section class="panel form-grid form-grid--2">
          <div class="field span-2">
            <label for="f-name">Nom du produit *</label>
            <input class="input" id="f-name" name="name" required maxlength="120" value="${esc(p.name)}" />
            <p class="field-error" data-err="name" hidden></p>
          </div>
          <div class="field span-2">
            <label for="f-slug">Slug (adresse web)</label>
            <input class="input" id="f-slug" name="slug" maxlength="80" value="${esc(p.slug)}" pattern="[a-z0-9-]+" />
            <p class="hint">/produit/<span data-slug-preview>${esc(p.slug || '…')}</span></p>
          </div>
          <div class="field span-2">
            <span class="label">Univers *</span>
            <div class="segmented" role="radiogroup" aria-label="Univers">
              <label><input type="radio" name="branch" value="lifestyle" ${p.branch === 'lifestyle' ? 'checked' : ''} /><span>Christine Villa</span></label>
              <label><input type="radio" name="branch" value="agriculture" ${p.branch === 'agriculture' ? 'checked' : ''} /><span>EMVORA Agrifoods</span></label>
            </div>
          </div>
          <div class="field span-2">
            <label for="f-category">Catégorie *</label>
            <select id="f-category" name="category_id" required></select>
            <p class="field-error" data-err="category_id" hidden></p>
          </div>
          <div class="field span-2">
            <label for="f-desc">Description</label>
            <textarea class="textarea" id="f-desc" name="description" maxlength="4000">${esc(p.description || '')}</textarea>
            <p class="hint">Laissez une ligne vide entre les paragraphes.</p>
          </div>
        </section>

        <section class="panel">
          <h2>Photos</h2>
          <label class="dropzone" data-drop>
            ${adminIcons.upload}
            <span><strong>Ajouter des photos du produit</strong><br />JPG, PNG ou WebP, plusieurs à la fois. Elles sont redimensionnées automatiquement.</span>
            <input class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple data-file />
          </label>
          <div class="image-list" data-images></div>
          <p class="hint mt-2">L’image marquée « Principale » s’affiche sur les cartes et lors du partage du produit.</p>
        </section>

        <section class="panel form-grid form-grid--2">
          <div class="field">
            <label for="f-price">Prix (facultatif)</label>
            <input class="input" id="f-price" name="price" type="number" min="0" step="any" inputmode="decimal" value="${p.price ?? ''}" />
            <p class="hint">Laissez vide pour afficher « Prix sur demande ».</p>
          </div>
          <div class="field">
            <label for="f-currency">Devise</label>
            <select id="f-currency" name="currency">${[...new Set([p.currency, ...CURRENCIES])].filter(Boolean).map((c) => `<option ${c === p.currency ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          </div>
          <div class="field">
            <label for="f-avail">Disponibilité</label>
            <select id="f-avail" name="availability">${AVAIL.map(([v, l]) => `<option value="${v}" ${p.availability === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
          </div>
          <div class="field">
            <span class="label">Statut de publication</span>
            <div class="segmented" role="radiogroup" aria-label="Statut de publication">
              <label><input type="radio" name="status" value="draft" ${p.status !== 'published' ? 'checked' : ''} /><span>Brouillon</span></label>
              <label><input type="radio" name="status" value="published" ${p.status === 'published' ? 'checked' : ''} /><span>Publié</span></label>
            </div>
          </div>
          <label class="check span-2"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''} /> <span><strong>En vedette</strong><br /><span class="hint">Affiché sur la page d’accueil (les bougies parfumées passent toujours en premier).</span></span></label>
        </section>
      </div>

      <aside class="editor-aside panel" aria-label="Aperçu du produit">
        <h2>Aperçu</h2>
        <div class="preview-card" data-preview></div>
        <p class="hint mt-2">Voici la carte du produit telle qu’elle apparaît sur le site.</p>
      </aside>

      <div class="form-actions">
        ${isNew ? '' : '<button type="button" class="btn btn-sm btn-text-danger" data-delete>Supprimer</button>'}
        <span class="spacer"></span>
        <a class="btn btn-outline btn-sm" href="#/products">Annuler</a>
        <button class="btn btn-primary btn-sm" type="submit" data-save>Enregistrer le produit</button>
      </div>
    </form>`;

  const form = view.querySelector('[data-form]');
  const catSelect = form.querySelector('#f-category');
  const imagesEl = view.querySelector('[data-images]');

  function fillCategories() {
    const branch = form.branch.value;
    const cats = ctx.categories.filter((c) => c.branch === branch);
    if (!cats.some((c) => c.id === p.category_id)) p.category_id = '';
    catSelect.innerHTML = `<option value="">Choisir une catégorie…</option>${cats.map((c) => `<option value="${esc(c.id)}" ${c.id === p.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`;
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
        ${i === 0 ? '<span class="badge badge--published main-flag">Principale</span>' : ''}
        <img src="${esc(safeUrl(url).replace(/-960\.webp$/, '-480.webp'))}" alt="Photo du produit ${i + 1}" />
        <div class="img-actions">
          <button type="button" data-img="main" ${i === 0 ? 'disabled' : ''} aria-label="Choisir la photo ${i + 1} comme image principale">${i === 0 ? '✓ Principale' : 'Principale'}</button>
          <button type="button" class="remove" data-img="remove" aria-label="Retirer la photo ${i + 1}">Retirer</button>
        </div>
      </div>`).join('');
  }

  function drawPreview() {
    view.querySelector('[data-preview]').innerHTML = productCard({ ...current(), name: current().name || 'Nom du produit' }, ctx.settings);
  }

  async function upload(files) {
    for (const file of files) {
      const placeholder = document.createElement('div');
      placeholder.className = 'image-item is-uploading';
      placeholder.innerHTML = '<div class="placeholder-media">Envoi…</div>';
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
    showError('name', data.name ? '' : 'Le nom du produit est obligatoire.');
    showError('category_id', data.category_id ? '' : 'Choisissez une catégorie de cet univers.');
    if (!data.name || !data.category_id) ok = false;
    if (data.price !== null && (Number.isNaN(data.price) || data.price < 0)) { toast('Le prix doit être un nombre positif.'); ok = false; }
    if (!ok) { form.querySelector('.field-error:not([hidden])')?.closest('.field')?.querySelector('input,select')?.focus(); return; }
    if (!gallery.length && data.status === 'published'
      && !(await confirmDialog({ title: 'Publier sans image ?', text: 'Au moins une photo est recommandée. Publier quand même ?', okLabel: 'Publier' }))) return;

    const btn = view.querySelector('[data-save]');
    btn.disabled = true;
    btn.textContent = 'Enregistrement…';
    try {
      const { category: _ignored, ...row } = data;
      const savedProduct = await ctx.api.saveProduct(isNew ? row : { ...row, id: existing.id });
      saved = true;
      dirty = false;
      // Clean up images the admin removed (only those uploaded to our Storage bucket).
      for (const url of removedOnSave) if (!gallery.includes(url)) await ctx.api.removeImage(url).catch(() => {});
      await ctx.reload();
      toast(isNew ? 'Produit créé.' : 'Produit enregistré.');
      const target = `#/products/${savedProduct.id}`;
      if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else location.hash = target;
    } catch (err) {
      toast(friendlyError(err).message);
      btn.disabled = false;
      btn.textContent = 'Enregistrer le produit';
    }
  });

  view.querySelector('[data-delete]')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: `Supprimer « ${existing.name} » ?`, text: 'Ce produit et ses images seront définitivement supprimés.' }))) return;
    try {
      await ctx.api.deleteProduct(existing.id);
      saved = true;
      await ctx.reload();
      toast('Produit supprimé.');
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
