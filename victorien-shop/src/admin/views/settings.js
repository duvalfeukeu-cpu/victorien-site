import { esc, safeUrl, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { normalizeNumber } from '../../lib/whatsapp.js';
import { confirmDialog } from '../ui.js';

const FIELDS = [
  { name: 'business_name', label: 'Nom de l’entreprise', required: true, hint: 'Affiché dans les messages WhatsApp et les informations du site.' },
  { name: 'whatsapp_number', label: 'Numéro WhatsApp', type: 'tel', hint: 'Format international avec l’indicatif, ex. +237 6XX XXX XXX. Utilisé par tous les boutons « Commander sur WhatsApp ».' },
  { name: 'email', label: 'E-mail', type: 'email' },
  { name: 'phone', label: 'Téléphone public', type: 'tel' },
  { name: 'location', label: 'Ville ou zone', hint: 'Affichée sur la page contact.' },
  { name: 'currency', label: 'Devise par défaut', type: 'select', options: ['XAF', 'XOF', 'NGN', 'GHS', 'EUR', 'USD', 'GBP'], hint: 'Utilisée pour les nouveaux produits.' },
  { name: 'facebook_url', label: 'Lien Facebook', type: 'url' },
  { name: 'instagram_url', label: 'Lien Instagram', type: 'url' },
  { name: 'tiktok_url', label: 'Lien TikTok', type: 'url' },
  { name: 'contact_note', label: 'Informations de contact publiques', type: 'textarea', hint: 'Facultatif : horaires, zones de livraison, comment vous joindre…' },
];

function bindDemoData(view, ctx) {
  view.querySelector('[data-export]').addEventListener('click', async () => {
    try {
      const data = await ctx.api.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `cv-emvora-catalogue-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Export téléchargé.');
    } catch (err) {
      toast(friendlyError(err).message);
    }
  });
  view.querySelector('[data-import]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = await confirmDialog({ title: 'Importer ce fichier ?', text: 'Il remplace les produits, catégories et réglages enregistrés dans ce navigateur.', okLabel: 'Importer' });
    if (!ok) return;
    try {
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('Ce fichier ne peut pas être importé : ce n’est pas un export valide.'); }
      await ctx.api.importData(data);
      await ctx.reload();
      toast('Import terminé.');
      location.hash = '#/dashboard';
    } catch (err) {
      toast(friendlyError(err).message);
    }
  });
  view.querySelector('[data-reset]').addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Revenir au catalogue de départ ?', text: 'Toutes les modifications enregistrées dans ce navigateur seront perdues. Exportez-les d’abord si vous voulez les garder.', okLabel: 'Restaurer' });
    if (!ok) return;
    await ctx.api.resetDemo();
    await ctx.reload();
    toast('Catalogue de départ restauré.');
    location.hash = '#/dashboard';
  });
}

export async function renderSettings(view, ctx, anchor) {
  const s = ctx.settings;
  const field = (f) => {
    const v = s[f.name] ?? '';
    let input;
    if (f.type === 'select') input = `<select id="s-${f.name}" name="${f.name}">${[...new Set([v, ...f.options])].filter(Boolean).map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') input = `<textarea class="textarea" id="s-${f.name}" name="${f.name}" maxlength="600">${esc(v)}</textarea>`;
    else input = `<input class="input" id="s-${f.name}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.required ? 'required' : ''} maxlength="200" ${f.type === 'url' ? 'placeholder="https://"' : ''} />`;
    return `<div class="field ${f.type === 'textarea' ? 'span-2' : ''}"><label for="s-${f.name}">${f.label}${f.required ? ' *' : ''}</label>${input}${f.hint ? `<p class="hint">${f.hint}</p>` : ''}</div>`;
  };

  view.innerHTML = `
    <div class="admin-head"><div><h1>Réglages</h1><p>Informations publiques de l’entreprise et coordonnées.</p></div></div>
    <form class="panel form-grid form-grid--2" data-settings novalidate>
      ${FIELDS.map(field).join('')}
      <div class="span-2 toolbar-row toolbar-row--end">
        <a class="btn btn-outline btn-sm" data-test-wa target="_blank" rel="noopener">Tester le lien WhatsApp ↗</a>
        <button class="btn btn-primary btn-sm" type="submit">Enregistrer les réglages</button>
      </div>
    </form>
    ${ctx.api.mode === 'demo' ? `
    <section class="panel" id="demo-data" aria-labelledby="demo-data-title">
      <h2 id="demo-data-title">Données du mode démo</h2>
      <p class="product-note">Supabase n’est pas encore connecté : tout ce que vous modifiez ici reste dans ce navigateur. Exportez vos modifications (produits, photos, catégories et réglages) dans un fichier et envoyez-le à votre développeur pour les publier sur le site. Vous pouvez aussi importer ce fichier dans un autre navigateur pour continuer à travailler.</p>
      <div class="toolbar-row mt-2">
        <button class="btn btn-primary btn-sm" type="button" data-export>Exporter mes modifications</button>
        <label class="btn btn-outline btn-sm">Importer un fichier<input class="visually-hidden" type="file" accept="application/json,.json" data-import /></label>
        <button class="btn btn-text-danger btn-sm" type="button" data-reset>Revenir au catalogue de départ</button>
      </div>
    </section>` : ''}`;

  if (ctx.api.mode === 'demo') bindDemoData(view, ctx);
  if (anchor === 'data') setTimeout(() => view.querySelector('#demo-data')?.scrollIntoView({ block: 'start' }), 60);

  const form = view.querySelector('[data-settings]');
  const testLink = view.querySelector('[data-test-wa]');
  const updateTest = () => {
    const n = normalizeNumber(form.whatsapp_number.value);
    testLink.toggleAttribute('hidden', !n);
    testLink.href = n ? `https://wa.me/${n}` : '#';
  };
  form.whatsapp_number.addEventListener('input', updateTest);
  updateTest();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(FIELDS.map((f) => [f.name, String(form[f.name].value || '').trim()]));
    if (!data.business_name) { toast('Le nom de l’entreprise est obligatoire.'); form.business_name.focus(); return; }
    const wa = normalizeNumber(data.whatsapp_number);
    if (data.whatsapp_number && (wa.length < 8 || wa.length > 15)) { toast('Le numéro WhatsApp semble incorrect. Ajoutez l’indicatif du pays.'); form.whatsapp_number.focus(); return; }
    for (const k of ['facebook_url', 'instagram_url', 'tiktok_url']) {
      if (data[k] && !safeUrl(data[k]).startsWith('https://')) { toast('Les liens des réseaux sociaux doivent commencer par https://'); form[k].focus(); return; }
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { toast('Saisissez une adresse e-mail valide.'); form.email.focus(); return; }
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await ctx.api.saveSettings(data);
      await ctx.reload();
      toast('Réglages enregistrés.');
    } catch (err) {
      toast(friendlyError(err).message);
    } finally {
      btn.disabled = false;
    }
  });
}
