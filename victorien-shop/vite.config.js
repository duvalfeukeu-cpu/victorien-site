import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;

/** Every public HTML page is a real file: good for SEO and for slow mobile networks. */
const pages = {
  home: 'index.html',
  lifestyle: 'lifestyle/index.html',
  agriculture: 'agriculture/index.html',
  catalog: 'catalog/index.html',
  category: 'category/index.html',
  product: 'product/index.html',
  about: 'about/index.html',
  contact: 'contact/index.html',
  privacy: 'privacy/index.html',
  admin: 'admin/index.html',
  notFound: '404.html',
};

/** Same clean-URL rules as netlify.toml, for `vite` and `vite preview`. */
function rewrite(url) {
  const [path, query = ''] = url.split('?');
  const q = query ? `?${query}` : '';
  if (/^\/product\/[^/]+\/?$/.test(path)) return `/product/index.html${q}`;
  if (/^\/(lifestyle|agriculture)\/[^/.]+\/?$/.test(path)) return `/category/index.html${q}`;
  if (/^\/admin\/.+/.test(path) && !path.includes('.')) return `/admin/index.html${q}`;
  return url;
}

function cleanUrls() {
  const middleware = (req, _res, next) => {
    req.url = rewrite(req.url);
    next();
  };
  return {
    name: 'victorien-clean-urls',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}

/** `<!-- @include header -->` inserts src/partials/header.html; `%SITE_URL%` becomes the absolute site URL. */
function htmlPartials(siteUrl) {
  return {
    name: 'victorien-html-partials',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const include = /<!--\s*@include\s+([\w-]+)\s*-->/g;
        // Partials may include other partials (e.g. the header includes the WhatsApp icon).
        for (let depth = 0; depth < 5 && html.includes("@include"); depth++) {
          html = html.replace(include, (_m, name) =>
            readFileSync(resolve(root, 'src/partials', `${name}.html`), 'utf8').trim());
        }
        return html.replaceAll('%SITE_URL%', siteUrl);
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '');
  // Netlify provides URL (main site address) at build time.
  const siteUrl = (env.SITE_URL || process.env.URL || 'http://localhost:4173').replace(/\/$/, '');
  return {
    appType: 'mpa',
    plugins: [htmlPartials(siteUrl), cleanUrls()],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      // Hashed JS/CSS go to /_app/ (cached forever); photos stay in /assets/images/.
      assetsDir: '_app',
      // Fonts stay separate files: the CSP only allows fonts from this site (font-src 'self').
      assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
      rollupOptions: {
        input: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, resolve(root, v)])),
      },
    },
  };
});
