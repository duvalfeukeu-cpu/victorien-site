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
  // Sections are folders: /admin -> /admin/ (Netlify does the same), so both addresses work.
  const sections = new Set(['admin', 'lifestyle', 'agriculture', 'catalog', 'about', 'contact', 'privacy']);
  const middleware = (req, res, next) => {
    const [path, query] = req.url.split('?');
    if (sections.has(path.slice(1))) {
      res.statusCode = 301;
      res.setHeader('Location', `${path}/${query ? `?${query}` : ''}`);
      return res.end();
    }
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
/** Preloads the two Latin font files used above the fold (their names are hashed at build). */
function preloadFonts() {
  const wanted = [/fraunces-latin-opsz-normal-.*\.woff2$/, /manrope-latin-wght-normal-.*\.woff2$/];
  return {
    name: 'victorien-preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || html.includes('name="robots" content="noindex')) return html;
        const files = Object.keys(ctx.bundle).filter((f) => wanted.some((re) => re.test(f)));
        return {
          html,
          tags: files.map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `/${f}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' })),
        };
      },
    },
  };
}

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
    plugins: [htmlPartials(siteUrl), cleanUrls(), preloadFonts()],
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
