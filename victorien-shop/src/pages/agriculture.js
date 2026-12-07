import { initApp, observeReveal, applyWhatsApp } from '../app.js';
import { getProducts, getCategories } from '../lib/store/index.js';
import { renderGrid, skeletonCards, emptyState, productUrl } from '../components/productCard.js';
import { renderCategoryTiles } from '../components/categoryTiles.js';
import { $, esc, excerpt } from '../lib/utils.js';
import { icons } from '../lib/icons.js';
import { waUrl, productMessage } from '../lib/whatsapp.js';

const produceEl = $('[data-produce]');
const servicesEl = $('[data-services]');
produceEl.innerHTML = skeletonCards(2);

const settings = await initApp();

async function renderProduce() {
  const items = await getProducts({ branch: 'agriculture', category: 'produits-frais' });
  renderGrid(produceEl, items, settings, {
    empty: emptyState({ title: 'Produits frais bientôt disponibles', text: 'Demandez-nous sur WhatsApp ce que donne la récolte en ce moment.' }),
  });
}

async function renderServices() {
  const serviceCats = (await getCategories({ branch: 'agriculture' })).filter((c) => c.is_service);
  const services = (await getProducts({ branch: 'agriculture' })).filter((p) => p.category?.is_service);
  if (services.length) {
    servicesEl.innerHTML = `<div class="service-list">${services.map((s) => {
      const wa = waUrl(settings, productMessage(s, settings, new URL(productUrl(s), location.origin).href));
      return `<article class="service-card reveal">
        <h3><a href="${productUrl(s)}">${esc(s.name)}</a></h3>
        <p>${esc(excerpt(s.description, 220))}</p>
        <div><a class="btn btn-primary btn-sm" ${wa ? `href="${esc(wa)}" target="_blank" rel="noopener"` : 'href="/contact/" data-wa-missing'}>${icons.whatsapp}Demander des informations</a></div>
      </article>`;
    }).join('')}</div>`;
  } else {
    // No service published yet: never invent one, invite an enquiry instead.
    const intro = serviceCats[0]?.description || 'Les services agricoles proposés par EMVORA Agrifoods.';
    servicesEl.innerHTML = `<div class="services-empty reveal">
      <div><h3>Parlez-nous de votre projet</h3><p>${esc(intro)} Le détail de nos services sera bientôt publié ici. En attendant, envoyez-nous votre demande : nous vous répondrons directement.</p></div>
      <a class="btn btn-primary" href="/contact/" data-wa="services">${icons.whatsapp}Demander des informations</a>
    </div>`;
    applyWhatsApp(settings, servicesEl);
  }
}

const results = await Promise.allSettled([
  renderProduce(),
  renderServices(),
  renderCategoryTiles($('[data-categories="agriculture"]'), 'agriculture'),
]);
results.filter((r) => r.status === 'rejected').forEach((r) => console.error(r.reason));
observeReveal();
