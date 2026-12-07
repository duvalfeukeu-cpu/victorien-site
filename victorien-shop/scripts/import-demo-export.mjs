/**
 * Publishes a catalogue exported from the admin in demo mode (Settings › Demo data › Export).
 *
 *   npm run import:export -- path/to/cv-emvora-catalogue-YYYY-MM-DD.json
 *
 * - checks the file (same rules as the admin import and the database constraints);
 * - saves photos added in the admin as real files in public/assets/images/uploads/;
 * - replaces public/data/seed.json (the catalogue the site shows while Supabase is not connected);
 * - regenerates supabase/seed.sql, so the same catalogue is loaded when Supabase is set up.
 * Then: rebuild and deploy (commit + push).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { validateExport } from '../src/lib/store/local.js';
import { slugify } from '../src/lib/utils.js';

const args = process.argv.slice(2);
const rootFlag = args.indexOf('--root');
const projectRoot = resolve(import.meta.dirname, '..');
const root = rootFlag >= 0 ? resolve(args.splice(rootFlag, 2)[1]) : projectRoot;
const file = args[0];
if (!file) {
  console.error('Usage: npm run import:export -- <export-file.json>');
  process.exit(1);
}

const fail = (msg) => { console.error(`Import refused: ${msg}`); process.exit(1); };
let data;
try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { fail(`cannot read ${file} (${e.message})`); }
try { data = validateExport(data); } catch (e) { fail(e.message); }

/* ---------- settings: same checks as the database ---------- */
const SETTINGS = ['business_name', 'whatsapp_number', 'email', 'phone', 'location', 'currency', 'facebook_url', 'instagram_url', 'tiktok_url', 'contact_note'];
const settings = Object.fromEntries(SETTINGS.map((k) => [k, String(data.settings[k] ?? '').trim()]));
if (!settings.business_name) fail('Business Name is empty');
if (!/^[0-9 +()-]*$/.test(settings.whatsapp_number)) fail('the WhatsApp number contains invalid characters');
if (!/^[A-Z]{3}$/.test(settings.currency || 'XAF')) fail('the currency must be a 3-letter code');
settings.currency ||= 'XAF';
for (const k of ['facebook_url', 'instagram_url', 'tiktok_url']) {
  if (settings[k] && !settings[k].startsWith('https://')) fail(`${k} must start with https://`);
}

/* ---------- photos: data URLs become files ---------- */
const uploadsDir = resolve(root, 'public/assets/images/uploads');
const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const written = new Map();
let newFiles = 0;

function imageUrl(url, name) {
  if (url == null || url === '') return null;
  if (typeof url !== 'string') fail(`an image of “${name}” is invalid`);
  const m = url.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) {
    if (url.startsWith('/') && !url.startsWith('//')) return url;
    if (url.startsWith('https://')) return url;
    fail(`an image of “${name}” has an unsupported address`);
  }
  const bytes = Buffer.from(m[2], 'base64');
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
  if (!written.has(hash)) {
    mkdirSync(uploadsDir, { recursive: true });
    const fileName = `${slugify(name) || 'image'}-${hash}.${EXT[m[1]]}`;
    writeFileSync(resolve(uploadsDir, fileName), bytes);
    written.set(hash, `/assets/images/uploads/${fileName}`);
    newFiles++;
  }
  return written.get(hash);
}

/* ---------- rows: only the known columns ---------- */
const AVAILABILITY = ['available', 'made_to_order', 'seasonal', 'unavailable'];
const now = new Date().toISOString();
const categories = data.categories.map((c, i) => ({
  id: c.id,
  name: String(c.name).trim(),
  slug: slugify(c.slug),
  branch: c.branch,
  description: c.description ?? '',
  cover_image: imageUrl(c.cover_image, c.slug),
  is_service: Boolean(c.is_service),
  sort_order: Number.isFinite(c.sort_order) ? c.sort_order : i,
  ...(c.created_at && { created_at: c.created_at }),
  ...(c.updated_at && { updated_at: c.updated_at }),
}));
const catById = new Map(categories.map((c) => [c.id, c]));

const products = data.products.map((p) => {
  const cat = catById.get(p.category_id);
  const price = p.price === null || p.price === '' || p.price === undefined ? null : Number(p.price);
  if (price !== null && !(price >= 0)) fail(`the price of “${p.name}” is invalid`);
  const main = imageUrl(p.main_image, p.slug);
  const images = (Array.isArray(p.images) ? p.images : []).map((u) => imageUrl(u, p.slug)).filter(Boolean);
  return {
    id: p.id,
    name: String(p.name).trim(),
    slug: slugify(p.slug),
    description: p.description ?? '',
    price,
    currency: /^[A-Z]{3}$/.test(p.currency || '') ? p.currency : settings.currency,
    main_image: main,
    images: images.filter((u) => u !== main),
    category_id: cat.id,
    branch: cat.branch,
    availability: AVAILABILITY.includes(p.availability) ? p.availability : 'available',
    featured: Boolean(p.featured),
    status: p.status === 'published' ? 'published' : 'draft',
    created_at: p.created_at || now,
    updated_at: p.updated_at || now,
  };
});

const seedPath = resolve(root, 'public/data/seed.json');
writeFileSync(seedPath, `${JSON.stringify({ settings, categories, products }, null, 2)}\n`);
console.log(`${relative(root, seedPath)}: ${categories.length} categories, ${products.length} products (${products.filter((p) => p.status === 'published').length} published), ${newFiles} new photo file(s).`);

if (root === projectRoot) {
  execFileSync(process.execPath, [resolve(projectRoot, 'scripts/generate-seed-sql.mjs')], { stdio: 'inherit' });
  console.log('Next: npm run build to check, then commit and push to publish.');
}
