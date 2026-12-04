import { esc } from '../../lib/utils.js';
import { adminIcons, branchBadge } from '../ui.js';

export async function renderDashboard(view, ctx) {
  const p = ctx.products;
  const count = (fn) => p.filter(fn).length;
  const stats = [
    ['Total Products', p.length, '#/products'],
    ['Published', count((x) => x.status === 'published'), '#/products?status=published'],
    ['Drafts', count((x) => x.status !== 'published'), '#/products?status=draft'],
    ['Unavailable', count((x) => x.availability === 'unavailable'), '#/products?availability=unavailable'],
    ['Lifestyle', count((x) => x.branch === 'lifestyle'), '#/products?branch=lifestyle', 'lifestyle'],
    ['Agriculture', count((x) => x.branch === 'agriculture'), '#/products?branch=agriculture'],
  ];
  const s = ctx.settings;
  const checks = [
    ['WhatsApp number', Boolean(s.whatsapp_number)],
    ['Public email', Boolean(s.email)],
    ['Location', Boolean(s.location)],
    ['At least one social media link', Boolean(s.facebook_url || s.instagram_url || s.tiktok_url)],
    ['Every product has an image', p.every((x) => x.main_image)],
  ];
  const rows = ctx.categories.map((c) => {
    const inCat = p.filter((x) => x.category_id === c.id);
    return `<tr>
      <td><strong>${esc(c.name)}</strong>${c.is_service ? ' <span class="badge">Service</span>' : ''}</td>
      <td>${branchBadge(c.branch)}</td>
      <td class="num">${inCat.length}</td>
      <td class="num">${inCat.filter((x) => x.status === 'published').length}</td>
      <td class="num">${inCat.filter((x) => x.availability === 'unavailable').length}</td>
    </tr>`;
  }).join('');

  view.innerHTML = `
    <div class="admin-head">
      <div><h1>Dashboard</h1><p>Overview of your catalogue.</p></div>
      <a class="btn btn-primary" href="#/products/new">${adminIcons.plus}Add Product</a>
    </div>
    <div class="stats">${stats.map(([label, n, href, cls]) => `<a class="stat ${cls || ''}" href="${href}"><strong>${n}</strong><span>${label}</span></a>`).join('')}</div>
    <section class="panel">
      <h2>Category Overview</h2>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Category overview table"><table class="data-table">
        <thead><tr><th>Category</th><th>Branch</th><th class="num">Products</th><th class="num">Published</th><th class="num">Unavailable</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">No categories yet.</td></tr>'}</tbody>
      </table></div>
    </section>
    ${ctx.isOwner() ? `<section class="panel">
      <h2>Public information checklist</h2>
      <ul class="checklist">${checks.map(([label, ok]) => `<li><span class="dot ${ok ? 'ok' : ''}" aria-hidden="true">${ok ? '✓' : ''}</span>${esc(label)}${ok ? '' : ' <span class="visually-hidden">(missing)</span>'}</li>`).join('')}</ul>
      <p class="product-note mt-2"><a class="link-arrow" href="#/settings">Complete settings →</a></p>
    </section>` : ''}`;
}
