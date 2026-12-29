const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

async function decode(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choisissez une image (JPG, PNG ou WebP).');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Cette image dépasse 15 Mo. Choisissez-en une plus légère.');
  if (!ACCEPTED.includes(file.type)) throw new Error('Format non pris en charge. Utilisez JPG, PNG ou WebP.');
  return createImageBitmap(file);
}

/** Draws the photo at most maxW × maxH (never enlarged) and encodes it. Colours are not altered. */
async function encode(bitmap, maxW, maxH, quality) {
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  // Browsers that cannot write WebP (older Safari) silently return a PNG: use JPEG instead.
  if (blob && blob.type === 'image/webp') return blob;
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/**
 * Resize and re-encode a photo in the browser before upload (WebP) so the public site stays
 * fast on mobile networks. Colours are not altered.
 */
export async function optimizeImage(file, { maxSize = 1200, quality = 0.78 } = {}) {
  const bitmap = await decode(file);
  try {
    return await encode(bitmap, maxSize, maxSize, quality);
  } finally {
    bitmap.close?.();
  }
}

/**
 * Two sizes of the same photo, like the site's own images: "large" (960 px wide at most, for
 * product pages) and "small" (480 px, for cards and phones). The site picks the right one
 * (see imgAttrs), so a catalogue on mobile data downloads small files.
 */
export async function optimizeImageSet(file) {
  const bitmap = await decode(file);
  try {
    const large = await encode(bitmap, 960, 1280, 0.78);
    const small = await encode(bitmap, 480, 640, 0.74);
    return { large, small };
  } finally {
    bitmap.close?.();
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
