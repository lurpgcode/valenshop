import { Order, StoreSettings } from '../types/store';
import { formatUsd } from './imageUtils';
import { resolveVerifiedWhatsappNumber } from '../config/securityConfig';

export function sanitizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  return digits;
}

export function formatBs(usd: number, bcvRate: number): string {
  if (!bcvRate || bcvRate <= 0) return '';
  const bs = usd * bcvRate;
  return `Bs. ${bs.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildWhatsappOrderMessage(order: Order, settings: StoreSettings): string {
  const lines: string[] = [
    `💗 *NUEVO PEDIDO — ${settings.brandName}* 🌷`,
    `📋 *Orden:* ${order.orderNumber}`,
    `👤 *Cliente:* ${order.clientName}`,
    order.clientPhone ? `📱 *Teléfono:* ${order.clientPhone}` : '',
    `━━━━━━━━━━━━━━━━━━`,
    `🛍️ *Detalle de mi carrito:*`,
    '',
  ].filter(Boolean);

  order.items.forEach((item, index) => {
    lines.push(
      `${index + 1}. *${item.productName}*`,
      `   • Presentación: ${item.variantName}`,
      `   • Cantidad: ${item.quantity} × ${formatUsd(item.unitPrice)} = *${formatUsd(item.subtotal)}*`
    );
  });

  const bsText =
    settings.showBsReference && settings.bcvRate > 0
      ? ` (≈ ${formatBs(order.totalUsd, settings.bcvRate)} a tasa BCV)`
      : '';

  lines.push(
    '',
    `━━━━━━━━━━━━━━━━━━`,
    `💰 *TOTAL: ${formatUsd(order.totalUsd)} USD BCV*${bsText}`,
    `🛵 *Entrega / Envío:* ${order.deliveryMethod}`,
    `💳 *Método de pago:* ${order.paymentPreference}`
  );

  if (order.isGift) {
    lines.push(`🎁 *¿Es para regalo?:* Sí`);
    if (order.giftMessage && order.giftMessage.trim()) {
      lines.push(`💌 *Dedicatoria para tarjeta:* "${order.giftMessage.trim()}"`);
    }
  }

  if (order.notes && order.notes.trim()) {
    lines.push(`📝 *Nota adicional:* ${order.notes.trim()}`);
  }

  lines.push(
    '',
    `¡Holaaa ${settings.brandName}! 🫶🏻 Quiero confirmar disponibilidad y realizar el pago de mi pedido 💕`
  );

  return lines.join('\n');
}

export function buildWhatsappOrderUrl(order: Order, settings: StoreSettings): string {
  const phone = resolveVerifiedWhatsappNumber(settings.whatsappNumber);
  const message = buildWhatsappOrderMessage(order, settings);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsappInviteShareUrl(
  inviteUrl: string,
  inviteCode: string,
  settings: StoreSettings
): string {
  const lines = [
    `💗 *¡Holaaa! Aquí tienes el catálogo web de ${settings.brandName}* 🌷✨`,
    '',
    `Entra directo sin crear cuenta, mira las fotos y videos de lo disponible hoy a tasa BCV y arma tu carrito:`,
    inviteUrl,
  ];
  if (settings.accessMode === 'simple_pin' && inviteCode) {
    lines.push('', `🔑 *Código rápido de entrada:* ${inviteCode}`);
  }
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
