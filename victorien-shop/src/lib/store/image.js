const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/**
 * Resize and re-encode a photo in the browser before upload
 * (max 1600 px, WebP) so the public site stays fast on mobile networks.
 * Colours are not altered.
 */
export async function optimizeImage(file, { maxSize = 1600, quality = 0.82 } = {}) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG or WebP).');
  if (file.size > MAX_INPUT_BYTES) throw new Error('This image is larger than 15 MB. Please choose a smaller one.');
  if (!ACCEPTED.includes(file.type)) throw new Error('Unsupported image format. Use JPG, PNG or WebP.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  if (blob) return blob;
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
