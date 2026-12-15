import { initApp, observeReveal } from '../app.js';
import { getProducts } from '../lib/store/index.js';
import { renderGrid, skeletonCards, emptyState } from '../components/productCard.js';
import { $ } from '../lib/utils.js';

const featuredEl = $('[data-featured]');
const farmEl = $('[data-farm]');
featuredEl.innerHTML = skeletonCards(4);
farmEl.innerHTML = skeletonCards(2);

const settings = await initApp();
enrichSiteJsonLd(settings);

/**
 * Adds what the owner saved in Admin › Réglages (social links, phone, e-mail, town) to the
 * Organization structured data of the home page. Only real, saved values are used.
 */
function enrichSiteJsonLd(s) {
  const el = document.getElementById('ld-site');
  if (!el || !s) return;
  try {
    const data = JSON.parse(el.textContent);
    const org = data['@graph'].find((n) => n['@type'] === 'Organization');
    const sameAs = [s.facebook_url, s.instagram_url, s.tiktok_url].filter((u) => /^https:\/\/\S+$/.test(u || ''));
    if (sameAs.length) org.sameAs = sameAs;
    const phone = String(s.phone || s.whatsapp_number || '').trim();
    const email = String(s.email || '').trim();
    if (phone || email) {
      org.contactPoint = { '@type': 'ContactPoint', contactType: 'customer service', availableLanguage: 'French' };
      if (phone) org.contactPoint.telephone = phone.startsWith('+') || !/^\d{8,}$/.test(phone.replace(/\D/g, '')) ? phone : `+${phone.replace(/\D/g, '')}`;
      if (email) org.contactPoint.email = email;
    }
    if (String(s.location || '').trim()) org.address = { '@type': 'PostalAddress', addressLocality: s.location.trim() };
    el.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  } catch (e) {
    console.warn('structured data', e);
  }
}

try {
  // Featured lifestyle products, scented candles always first (priority category).
  const featured = (await getProducts({ branch: 'lifestyle', featured: true, hideUnavailable: true }))
    .sort((a, b) => (b.category?.slug === 'bougies-parfumees') - (a.category?.slug === 'bougies-parfumees'))
    .slice(0, 4);
  renderGrid(featuredEl, featured, settings, {
    empty: emptyState({ title: 'De nouvelles pièces arrivent bientôt', text: 'Notre sélection est en préparation.' }),
  });

  const farm = (await getProducts({ branch: 'agriculture', category: 'produits-frais', hideUnavailable: true })).slice(0, 4);
  if (farm.length) renderGrid(farmEl, farm, settings);
  else $('[data-farm-section]').hidden = true;
} catch (e) {
  console.error(e);
  featuredEl.innerHTML = '<p class="error-state">Impossible de charger les produits. Actualisez la page.</p>';
  $('[data-farm-section]').hidden = true;
}
observeReveal();
