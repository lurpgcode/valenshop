/**
 * Immutable security configuration for Valen Shop.
 * Official contact destinations are locked via Vercel/Vite environment variables
 * (or frozen defaults) so tampered localStorage, malicious JSON imports, or
 * client-side state edits CANNOT redirect customer carts to an imposter account.
 */

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  return digits;
}

function sanitizeHandle(raw: string, fallback: string): string {
  const clean = raw.trim().replace(/^@/, '');
  return /^[a-zA-Z0-9._]{2,30}$/.test(clean) ? `@${clean}` : fallback;
}

const envWhatsapp = import.meta.env.VITE_OFFICIAL_WHATSAPP_NUMBER as string | undefined;
const envInstagram = import.meta.env.VITE_OFFICIAL_INSTAGRAM as string | undefined;
const envTiktok = import.meta.env.VITE_OFFICIAL_TIKTOK as string | undefined;
const envAllowlist = import.meta.env.VITE_ALLOWED_WHATSAPP_NUMBERS as string | undefined;

const primaryWhatsapp = normalizePhone(envWhatsapp || '584120487851');

const parsedAllowlist = (envAllowlist || `${primaryWhatsapp},584120557854`)
  .split(',')
  .map((n) => normalizePhone(n))
  .filter((n) => /^58\d{10}$/.test(n));

export const SECURITY_CONFIG = Object.freeze({
  officialWhatsappNumber: primaryWhatsapp,
  allowedWhatsappNumbers: Object.freeze(Array.from(new Set([primaryWhatsapp, ...parsedAllowlist]))),
  officialInstagramHandle: sanitizeHandle(envInstagram || '@valen.shop.vzla', '@valen.shop.vzla'),
  officialTiktokHandle: sanitizeHandle(envTiktok || '@valen.shop.vzla', '@valen.shop.vzla'),
  isProduction: Boolean(import.meta.env.PROD),
  maxAdminLoginAttempts: 5,
  adminLockoutMs: 5 * 60 * 1000, // 5 minutos de bloqueo tras 5 intentos fallidos
});

/**
 * Guarantees that any WhatsApp checkout URL ALWAYS resolves to an allowlisted
 * official Valen Shop phone number, blocking any redirect hijacking attempt.
 */
export function resolveVerifiedWhatsappNumber(candidate?: string): string {
  if (candidate) {
    const normalized = normalizePhone(candidate);
    if (SECURITY_CONFIG.allowedWhatsappNumbers.includes(normalized)) {
      return normalized;
    }
  }
  return SECURITY_CONFIG.officialWhatsappNumber;
}

/**
 * Validates product/brand image URLs so only safe local paths, HTTPS URLs,
 * or compressed image data URLs are accepted (blocks javascript: / svg injection).
 */
export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/stock/') || trimmed.startsWith('/images/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatWhatsappDisplay(digits: string): string {
  const clean = normalizePhone(digits);
  if (clean.length === 12 && clean.startsWith('58')) {
    return `+58 ${clean.slice(2, 5)}-${clean.slice(5)}`;
  }
  return `+${clean}`;
}
