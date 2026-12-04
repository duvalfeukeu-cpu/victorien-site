import { formatPrice } from './utils.js';
import { FALLBACK_WHATSAPP } from './config.js';

/** Keep digits only: "+237 6 xx xx xx xx" -> "2376xxxxxxxx" (format expected by wa.me). */
export function normalizeNumber(n) {
  return String(n ?? '').replace(/\D/g, '').replace(/^00/, '');
}

export function whatsappNumber(settings) {
  return normalizeNumber(settings?.whatsapp_number || FALLBACK_WHATSAPP);
}

export function waUrl(settings, message) {
  const number = whatsappNumber(settings);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function brand(settings) {
  return settings?.business_name || 'VICTORIEN';
}

/** Is this item an agricultural service (inquiry wording instead of an order)? */
export function isService(product) {
  return Boolean(product?.category?.is_service);
}

export function productMessage(product, settings, pageUrl) {
  const name = product.name;
  const price = formatPrice(product.price, product.currency || settings?.currency);
  const link = pageUrl ? `\n${pageUrl}` : '';
  if (isService(product)) {
    return `Hello ${brand(settings)}, I would like more information about your agricultural service: ${name}.${link}`;
  }
  if (product.availability === 'unavailable') {
    return `Hello ${brand(settings)}, I am interested in "${name}". Will it be available again soon?${link}`;
  }
  if (price) {
    return `Hello ${brand(settings)}, I would like to order "${name}" (${price}). Is it available?${link}`;
  }
  return `Hello ${brand(settings)}, I am interested in "${name}". Could you tell me the price and availability?${link}`;
}

export function productCtaLabel(product) {
  const isProductionShowcase = product.branch === 'agriculture' && product.category?.slug === 'farm-production';
  if (isService(product) || product.availability === 'unavailable' || isProductionShowcase) {
    return 'Ask for Information';
  }
  return 'Order on WhatsApp';
}

export const GENERAL_MESSAGES = {
  general: (s) => `Hello ${brand(s)}, I would like more information about your products.`,
  lifestyle: (s) => `Hello ${brand(s)}, I would like more information about your lifestyle collection.`,
  candles: (s) => `Hello ${brand(s)}, I would like more information about your scented candles.`,
  agriculture: (s) => `Hello ${brand(s)}, I would like more information about your agricultural products.`,
  services: (s) => `Hello ${brand(s)}, I would like more information about your agricultural services.`,
};
