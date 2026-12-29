import { esc } from '../../lib/utils.js';
import { adminIcons, branchBadge } from '../ui.js';

export async function renderDashboard(view, ctx) {
  const p = ctx.products;
  const count = (fn) => p.filter(fn).length;
  const stats = [
    ['Produits au total', p.length, '#/products'],
    ['Publiés', count((x) => x.status === 'published'), '#/products?status=published'],
    ['Brouillons', count((x) => x.status !== 'published'), '#/products?status=draft'],
    ['Indisponibles', count((x) => x.availability === 'unavailable'), '#/products?availability=unavailable'],
    ['Villa Christine', count((x) => x.branch === 'lifestyle'), '#/products?branch=lifestyle', 'lifestyle'],
    ['EMVORA Agrifoods', count((x) => x.branch === 'agriculture'), '#/products?branch=agriculture'],
  ];
  const s = ctx.settings;
  const checks = [
    ['Numéro WhatsApp', Boolean(s.whatsapp_number)],
    ['E-mail public', Boolean(s.email)],
    ['Ville ou zone', Boolean(s.location)],
    ['Au moins un lien de réseau social', Boolean(s.facebook_url || s.instagram_url || s.tiktok_url)],
    ['Chaque produit a une image', p.every((x) => x.main_image)],
  ];
  const rows = ctx.categories.map((c) => {
    const inCat = p.filter((x) => x.category_id === c.id);
    return `<tr>
      <td><strong>${esc(c.name)}</strong>${c.is_service ? ' <span class="badge">Prestation</span>' : ''}</td>
      <td>${branchBadge(c.branch)}</td>
      <td class="num">${inCat.length}</td>
      <td class="num">${inCat.filter((x) => x.status === 'published').length}</td>
      <td class="num">${inCat.filter((x) => x.availability === 'unavailable').length}</td>
    </tr>`;
  }).join('');

  view.innerHTML = `
    <div class="admin-head">
      <div><h1>Tableau de bord</h1><p>Vue d’ensemble de votre catalogue.</p></div>
      <a class="btn btn-primary" href="#/products/new">${adminIcons.plus}Ajouter un produit</a>
    </div>
    <div class="stats">${stats.map(([label, n, href, cls]) => `<a class="stat ${cls || ''}" href="${href}"><strong>${n}</strong><span>${label}</span></a>`).join('')}</div>
    <section class="panel">
      <h2>Catégories</h2>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Tableau des catégories"><table class="data-table">
        <thead><tr><th>Catégorie</th><th>Univers</th><th class="num">Produits</th><th class="num">Publiés</th><th class="num">Indisponibles</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">Aucune catégorie pour l’instant.</td></tr>'}</tbody>
      </table></div>
    </section>
    ${ctx.isOwner() ? `<section class="panel">
      <h2>Informations publiques à compléter</h2>
      <ul class="checklist">${checks.map(([label, ok]) => `<li><span class="dot ${ok ? 'ok' : ''}" aria-hidden="true">${ok ? '✓' : ''}</span>${esc(label)}${ok ? '' : ' <span class="visually-hidden">(manquant)</span>'}</li>`).join('')}</ul>
      <p class="product-note mt-2"><a class="link-arrow" href="#/settings">Compléter les réglages →</a></p>
    </section>` : ''}
    <section class="panel">
      <h2>Mon compte</h2>
      <p class="product-note">Connecté avec <strong>${esc(ctx.email)}</strong>.</p>
      <p class="product-note mt-2"><a class="link-arrow" href="#/account">Changer mon mot de passe →</a></p>
    </section>`;
}
