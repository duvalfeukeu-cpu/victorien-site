import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;

/** Every public HTML page is a real file: good for SEO and for slow mobile networks. */
const pages = {
  home: 'index.html',
  lifestyle: 'villa-christine/index.html',
  agriculture: 'emvora-agrifoods/index.html',
  catalog: 'catalogue/index.html',
  category: 'category/index.html',
  product: 'produit/index.html',
  about: 'a-propos/index.html',
  contact: 'contact/index.html',
  privacy: 'confidentialite/index.html',
  admin: 'admin/index.html',
  notFound: '404.html',
};

/** Old English addresses (first version) -> French addresses: 301, as in netlify.toml. */
const OLD_SECTIONS = {
  lifestyle: 'villa-christine', 'christine-villa': 'villa-christine', agriculture: 'emvora-agrifoods', product: 'produit',
  catalog: 'catalogue', about: 'a-propos', privacy: 'confidentialite',
};

/** Same clean-URL rules as netlify.toml, for `vite` and `vite preview`. */
function rewrite(url) {
  const [path, query = ''] = url.split('?');
  const q = query ? `?${query}` : '';
  if (/^\/produit\/[^/]+\/?$/.test(path)) return `/produit/index.html${q}`;
  if (/^\/(villa-christine|emvora-agrifoods)\/[^/.]+\/?$/.test(path)) return `/category/index.html${q}`;
  if (/^\/admin\/.+/.test(path) && !path.includes('.')) return `/admin/index.html${q}`;
  return url;
}

function cleanUrls() {
  // Sections are folders: /admin -> /admin/ (Netlify does the same), so both addresses work.
  const sections = new Set(['admin', 'villa-christine', 'emvora-agrifoods', 'catalogue', 'a-propos', 'contact', 'confidentialite']);
  const middleware = (req, res, next) => {
    const [path, query] = req.url.split('?');
    const old = path.match(/^\/(lifestyle|christine-villa|agriculture|product|catalog|about|privacy)(\/.*)?$/);
    if (old) {
      res.statusCode = 301;
      res.setHeader('Location', `/${OLD_SECTIONS[old[1]]}${old[2] || '/'}${query ? `?${query}` : ''}`);
      return res.end();
    }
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

/**
 * Search engine ownership tags, from Netlify environment variables (optional):
 * GOOGLE_SITE_VERIFICATION and BING_SITE_VERIFICATION. The code alone or the whole
 * <meta ...> tag copied from Search Console / Bing Webmaster Tools both work.
 */
function verificationTags(env) {
  const token = (raw) => {
    const v = String(raw || '').trim();
    const code = (v.match(/content=["']([^"']+)["']/) || [, v])[1];
    return /^[\w.-]{8,200}$/.test(code) ? code : '';
  };
  return [['google-site-verification', env.GOOGLE_SITE_VERIFICATION], ['msvalidate.01', env.BING_SITE_VERIFICATION]]
    .map(([name, raw]) => [name, token(raw)])
    .filter(([, code]) => code)
    .map(([name, code]) => `<meta name="${name}" content="${code}" />`)
    .join('\n');
}

/**
 * Opens the connection to Supabase while the page is still loading (saves a round trip on mobile
 * data). Only the project address, never a key. Not added to the admin (it uses its own client).
 */
function supabasePreconnect(env) {
  try {
    const origin = new URL(String(env.VITE_SUPABASE_URL || '').trim()).origin;
    return /^https:\/\/[\w.-]+$/.test(origin) ? `<link rel="preconnect" href="${origin}" crossorigin />` : '';
  } catch {
    return '';
  }
}

function htmlPartials(siteUrl, verification = '') {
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
        return html.replaceAll('%SITE_URL%', siteUrl).replace('<!-- @verification -->', verification);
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
    plugins: [htmlPartials(siteUrl, [supabasePreconnect({ ...process.env, ...env }), verificationTags({ ...process.env, ...env })].filter(Boolean).join('\n')), cleanUrls(), preloadFonts()],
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
