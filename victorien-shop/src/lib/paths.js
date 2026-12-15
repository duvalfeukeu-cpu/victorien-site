/**
 * Public addresses of the site, in French. One place for every link, the sitemap
 * and the Netlify Edge Function (netlify/edge-functions/seo.js imports this file).
 * The database keeps its internal branch names (lifestyle, agriculture).
 * Old English addresses (/lifestyle/, /product/…) redirect here with a 301 (netlify.toml).
 */
export const BRANCH_SEGMENT = { lifestyle: 'christine-villa', agriculture: 'emvora-agrifoods' };
export const PRODUCT_SEGMENT = 'produit';

export const PAGES = {
  home: '/',
  lifestyle: '/christine-villa/',
  agriculture: '/emvora-agrifoods/',
  catalog: '/catalogue/',
  about: '/a-propos/',
  contact: '/contact/',
  privacy: '/confidentialite/',
};

/** Internal branch name from the first part of an address ("christine-villa" -> "lifestyle"). */
export const branchFromSegment = (segment) =>
  Object.keys(BRANCH_SEGMENT).find((b) => BRANCH_SEGMENT[b] === segment) || null;

export const branchUrl = (branch) => `/${BRANCH_SEGMENT[branch] || BRANCH_SEGMENT.lifestyle}/`;
export const categoryUrl = (branch, slug) => `${branchUrl(branch)}${encodeURIComponent(slug)}`;
export const productUrl = (slug) => `/${PRODUCT_SEGMENT}/${encodeURIComponent(slug)}`;
