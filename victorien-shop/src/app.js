import { getSettings, getCategories } from './lib/store/index.js';
import { $, $$, esc, safeUrl, toast } from './lib/utils.js';
import { waUrl, GENERAL_MESSAGES } from './lib/whatsapp.js';
import { icons } from './lib/icons.js';
import { categoryUrl } from './lib/paths.js';

// A sign-in e-mail link that lands on a public page (Supabase "Site URL") belongs to the admin.
if (/access_token=.*type=(magiclink|signup|recovery|invite)|error_code=/.test(location.hash)) {
  location.replace(`/admin/${location.hash}`);
}

function initNav() {
  const page = document.body.dataset.page;
  $$('[data-nav]').forEach((a) => {
    if (a.dataset.nav === page) a.setAttribute('aria-current', 'page');
  });

  const toggle = $('.menu-toggle');
  const menu = $('#mobile-menu');
  if (!toggle || !menu) return;
  const header = $('.site-header');
  // The menu stays in the page (hidden until JS runs) so it can fade and slide in and out.
  menu.hidden = false;
  menu.inert = true;
  const isOpen = () => menu.classList.contains('is-open');
  const setOpen = (open) => {
    if (open === isOpen()) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    menu.classList.toggle('is-open', open);
    menu.inert = !open;
    document.documentElement.classList.toggle('menu-open', open);
    document.body.classList.toggle('menu-open', open);
    if (open) menu.scrollTop = 0;
    header?.classList.toggle('is-scrolled', open || window.scrollY > 4);
  };
  toggle.addEventListener('click', () => setOpen(!isOpen()));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) { setOpen(false); toggle.focus({ preventScroll: true }); }
  });
  // Back/forward cache: never come back to a page with the menu still open.
  window.addEventListener('pageshow', () => setOpen(false));

  // Soft shadow under the header once the page is scrolled.
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 4 || isOpen());
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  matchMedia('(min-width: 960px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
}

export function observeReveal(root = document) {
  const els = $$('.reveal:not(.is-in)', root);
  if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  els.forEach((el) => io.observe(el));
}

/** Links marked data-wa="general|lifestyle|agriculture|services|candles" open WhatsApp with a prefilled message. */
export function applyWhatsApp(settings, root = document) {
  $$('[data-wa]', root).forEach((a) => {
    const make = GENERAL_MESSAGES[a.dataset.wa] || GENERAL_MESSAGES.general;
    const url = waUrl(settings, make(settings));
    if (url) {
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.removeAttribute('data-wa-missing');
    } else {
      a.setAttribute('data-wa-missing', '');
    }
  });
}

function applySettings(s) {
  $$('[data-setting="business_name"]').forEach((el) => { el.textContent = s.business_name || 'CV-EMVORA'; });
  applyWhatsApp(s);

  const contact = $('[data-footer-contact]');
  if (contact) {
    const items = [];
    if (s.whatsapp_number) items.push(`<li><a href="#" data-wa="general">WhatsApp: ${esc(s.whatsapp_number)}</a></li>`);
    if (s.phone) items.push(`<li><a href="tel:${esc(s.phone.replace(/[^\d+]/g, ''))}">${esc(s.phone)}</a></li>`);
    if (s.email) items.push(`<li><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></li>`);
    if (s.location) items.push(`<li>${esc(s.location)}</li>`);
    items.push('<li><a href="/contact/">Page contact</a></li>');
    contact.innerHTML = items.join('');
    applyWhatsApp(s, contact);
  }

  const social = $('[data-social]');
  if (social) {
    const links = [['facebook', s.facebook_url, 'Facebook'], ['instagram', s.instagram_url, 'Instagram'], ['tiktok', s.tiktok_url, 'TikTok']]
      .filter(([, url]) => safeUrl(url).startsWith('http'));
    social.innerHTML = links.map(([k, url, label]) => `<a href="${esc(url)}" target="_blank" rel="noopener" aria-label="${label}">${icons[k]}</a>`).join('');
    social.hidden = !links.length;
  }
}

async function footerCategories() {
  const cats = await getCategories();
  ['lifestyle', 'agriculture'].forEach((branch) => {
    const ul = $(`[data-footer-cats="${branch}"]`);
    if (!ul) return;
    ul.innerHTML = cats.filter((c) => c.branch === branch)
      .map((c) => `<li><a href="${categoryUrl(branch, c.slug)}">${esc(c.name)}</a></li>`).join('');
  });
}

/** Shared initialisation for every public page. Resolves with the site settings. */
export async function initApp() {
  initNav();
  observeReveal();
  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  document.addEventListener('click', (e) => {
    const missing = e.target.closest('[data-wa-missing]');
    if (missing) {
      e.preventDefault();
      toast('Notre ligne WhatsApp sera disponible très bientôt. Consultez la page contact.');
    }
  });

  let settings;
  try {
    settings = await getSettings();
    applySettings(settings);
  } catch (e) {
    console.error(e);
    settings = { business_name: 'CV-EMVORA', currency: 'XAF' };
    applyWhatsApp(settings);
  }
  footerCategories().catch(console.error);
  return settings;
}
