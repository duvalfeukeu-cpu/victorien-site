import { initApp, applyWhatsApp } from '../app.js';
import { $, esc, safeUrl, toast } from '../lib/utils.js';
import { icons } from '../lib/icons.js';
import { waUrl } from '../lib/whatsapp.js';

const settings = await initApp();

const list = $('[data-contact-list]');
const items = [];
const row = (icon, label, value) => `<li><span class="ci">${icons[icon]}</span><span><small>${label}</small>${value}</span></li>`;
if (settings.whatsapp_number) items.push(row('whatsapp', 'WhatsApp', `<a href="#" data-wa="general">${esc(settings.whatsapp_number)}</a>`));
if (settings.phone) items.push(row('phone', 'Phone', `<a href="tel:${esc(settings.phone.replace(/[^\d+]/g, ''))}">${esc(settings.phone)}</a>`));
if (settings.email) items.push(row('mail', 'Email', `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`));
if (settings.location) items.push(row('pin', 'Location', esc(settings.location)));
[['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']].forEach(([k, label]) => {
  const url = safeUrl(settings[`${k}_url`]);
  if (url.startsWith('http')) items.push(row(k, label, `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\/(www\.)?/, ''))}</a>`));
});
list.innerHTML = items.length ? items.join('') : '<li><span class="ci">' + icons.whatsapp + '</span><span>Our contact details will be published here very soon.</span></li>';
applyWhatsApp(settings, list);
$('[data-contact-note]').textContent = settings.contact_note || '';

const form = $('[data-contact-form]');
const errorEl = $('[data-form-error]');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const message = String(data.get('message') || '').trim();
  if (!name || !message) {
    errorEl.textContent = 'Please enter your name and a message.';
    errorEl.hidden = false;
    (name ? form.message : form.name).focus();
    return;
  }
  errorEl.hidden = true;
  const text = `Hello ${settings.business_name || 'VICTORIEN'}, my name is ${name}. I am contacting you about ${data.get('topic')}.\n\n${message}`;
  const url = waUrl(settings, text);
  if (!url) {
    toast('Our WhatsApp line will be available very soon.');
    return;
  }
  window.open(url, '_blank', 'noopener');
});
