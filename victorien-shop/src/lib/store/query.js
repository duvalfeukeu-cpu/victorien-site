/** Shared, backend-independent catalogue filtering (search, branch, category, availability). */
function norm(s) {
  return String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function filterProducts(products, { branch, category, search, featured, hideUnavailable } = {}) {
  const terms = norm(search).split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    if (branch && p.branch !== branch) return false;
    if (category && p.category?.slug !== category) return false;
    if (featured && !p.featured) return false;
    if (hideUnavailable && p.availability === 'unavailable') return false;
    if (terms.length) {
      const hay = norm(`${p.name} ${p.description} ${p.category?.name ?? ''}`);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

/** Unavailable products go last, then featured first, then newest. */
export function sortProducts(products) {
  return [...products].sort((a, b) =>
    (a.availability === 'unavailable') - (b.availability === 'unavailable')
    || Number(b.featured) - Number(a.featured)
    || String(b.created_at).localeCompare(String(a.created_at)));
}

export function sortCategories(categories) {
  return [...categories].sort((a, b) =>
    a.branch.localeCompare(b.branch) || (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
}
