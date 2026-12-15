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
  return settings?.business_name || 'CV-EMVORA';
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
    return `Bonjour ${brand(settings)}, je souhaite des informations sur votre service agricole : ${name}.${link}`;
  }
  if (product.availability === 'unavailable') {
    return `Bonjour ${brand(settings)}, je suis intéressé(e) par « ${name} ». Sera-t-il bientôt de nouveau disponible ?${link}`;
  }
  if (price) {
    return `Bonjour ${brand(settings)}, je souhaite commander « ${name} » (${price}). Est-il disponible ?${link}`;
  }
  return `Bonjour ${brand(settings)}, je suis intéressé(e) par « ${name} ». Pouvez-vous m'indiquer le prix et la disponibilité ?${link}`;
}

export function productCtaLabel(product) {
  const isProductionShowcase = product.branch === 'agriculture' && product.category?.slug === 'production-agricole';
  if (isService(product) || product.availability === 'unavailable' || isProductionShowcase) {
    return 'Demander des informations';
  }
  return 'Commander sur WhatsApp';
}

/** Short label for narrow product cards on phones (the link keeps the full label for screen readers). */
export const productCtaShort = (product) => (productCtaLabel(product) === 'Commander sur WhatsApp' ? 'Commander' : 'Demander');

export const GENERAL_MESSAGES = {
  general: (s) => `Bonjour ${brand(s)}, je souhaite des informations sur vos produits.`,
  lifestyle: (s) => `Bonjour ${brand(s)}, je souhaite des informations sur la boutique Christine Villa.`,
  candles: (s) => `Bonjour ${brand(s)}, je souhaite des informations sur vos bougies parfumées.`,
  agriculture: (s) => `Bonjour ${brand(s)}, je souhaite des informations sur les produits EMVORA Agrifoods.`,
  services: (s) => `Bonjour ${brand(s)}, je souhaite des informations sur vos services agricoles.`,
};
