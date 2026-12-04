import { esc, safeUrl, toast } from '../../lib/utils.js';
import { friendlyError } from '../../lib/store/errors.js';
import { normalizeNumber } from '../../lib/whatsapp.js';
import { confirmDialog } from '../ui.js';

const FIELDS = [
  { name: 'business_name', label: 'Business Name', required: true, hint: 'Shown in the header, footer and WhatsApp messages.' },
  { name: 'whatsapp_number', label: 'WhatsApp Number', type: 'tel', hint: 'International format with country code, e.g. +237 6XX XXX XXX. Used by every “Order on WhatsApp” button.' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'phone', label: 'Public Phone', type: 'tel' },
  { name: 'location', label: 'Location', hint: 'City or area shown on the contact page.' },
  { name: 'currency', label: 'Default Currency', type: 'select', options: ['XAF', 'XOF', 'NGN', 'GHS', 'EUR', 'USD', 'GBP'], hint: 'Used for new products.' },
  { name: 'facebook_url', label: 'Facebook link', type: 'url' },
  { name: 'instagram_url', label: 'Instagram link', type: 'url' },
  { name: 'tiktok_url', label: 'TikTok link', type: 'url' },
  { name: 'contact_note', label: 'Public Contact Information', type: 'textarea', hint: 'Optional: opening hours, delivery areas, how to reach you…' },
];

function bindDemoData(view, ctx) {
  view.querySelector('[data-export]').addEventListener('click', async () => {
    try {
      const data = await ctx.api.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `victorien-catalogue-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Export downloaded.');
    } catch (err) {
      toast(friendlyError(err).message);
    }
  });
  view.querySelector('[data-import]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = await confirmDialog({ title: 'Import this file?', text: 'It replaces the products, categories and settings currently saved in this browser.', okLabel: 'Import' });
    if (!ok) return;
    try {
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('This file cannot be imported: it is not a valid export.'); }
      await ctx.api.importData(data);
      await ctx.reload();
      toast('Import complete.');
      location.hash = '#/dashboard';
    } catch (err) {
      toast(friendlyError(err).message);
    }
  });
  view.querySelector('[data-reset]').addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Restore the starter catalogue?', text: 'All changes saved in this browser will be lost. Export them first if you want to keep them.', okLabel: 'Restore' });
    if (!ok) return;
    await ctx.api.resetDemo();
    await ctx.reload();
    toast('Starter catalogue restored.');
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
    <div class="admin-head"><div><h1>Settings</h1><p>Public business and contact information.</p></div></div>
    <form class="panel form-grid form-grid--2" data-settings novalidate>
      ${FIELDS.map(field).join('')}
      <div class="span-2 toolbar-row toolbar-row--end">
        <a class="btn btn-outline btn-sm" data-test-wa target="_blank" rel="noopener">Test WhatsApp link ↗</a>
        <button class="btn btn-primary btn-sm" type="submit">Save Settings</button>
      </div>
    </form>
    ${ctx.api.mode === 'demo' ? `
    <section class="panel" id="demo-data" aria-labelledby="demo-data-title">
      <h2 id="demo-data-title">Demo data</h2>
      <p class="product-note">Supabase is not connected yet, so everything you change here stays in this browser. Export your changes (products, photos, categories and settings) to a file, and send it to your developer to publish it on the website. You can also import that file in another browser to continue working.</p>
      <div class="toolbar-row mt-2">
        <button class="btn btn-primary btn-sm" type="button" data-export>Export my changes</button>
        <label class="btn btn-outline btn-sm">Import a file<input class="visually-hidden" type="file" accept="application/json,.json" data-import /></label>
        <button class="btn btn-text-danger btn-sm" type="button" data-reset>Restore the starter catalogue</button>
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
    if (!data.business_name) { toast('Business Name is required.'); form.business_name.focus(); return; }
    const wa = normalizeNumber(data.whatsapp_number);
    if (data.whatsapp_number && (wa.length < 8 || wa.length > 15)) { toast('The WhatsApp number looks incorrect. Include the country code.'); form.whatsapp_number.focus(); return; }
    for (const k of ['facebook_url', 'instagram_url', 'tiktok_url']) {
      if (data[k] && !safeUrl(data[k]).startsWith('https://')) { toast('Social media links must start with https://'); form[k].focus(); return; }
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { toast('Please enter a valid email address.'); form.email.focus(); return; }
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await ctx.api.saveSettings(data);
      await ctx.reload();
      toast('Settings saved.');
    } catch (err) {
      toast(friendlyError(err).message);
    } finally {
      btn.disabled = false;
    }
  });
}
