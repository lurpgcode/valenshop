import React, { useMemo, useState } from 'react';
import {
  X,
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  MessageCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  CheckCircle2,
  Gift,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types/store';
import { formatUsd } from '../utils/imageUtils';
import { buildWhatsappOrderMessage, buildWhatsappOrderUrl, formatBs } from '../utils/whatsapp';
import { formatWhatsappDisplay, resolveVerifiedWhatsappNumber } from '../config/securityConfig';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
}

const DELIVERY_OPTIONS = [
  'Delivery en Barquisimeto / Cabudare 🛵',
  'Entrega personal — Capital Plaza (Barquisimeto)',
  'Entrega personal — Teatro Juárez (Barquisimeto)',
  'Envío nacional — MRW 🇻🇪',
  'Envío nacional — Zoom 🇻🇪',
];

const PAYMENT_OPTIONS = ['Pago Móvil (Tasa BCV)', 'Efectivo USD', 'Zelle', 'Zinli'];

export const CartDrawer: React.FC<CartDrawerProps> = ({ open, onClose }) => {
  const {
    state,
    guestProfile,
    cart,
    updateCartQuantity,
    removeFromCart,
    createOrderFromCart,
    notify,
  } = useStore();

  const [clientName, setClientName] = useState(guestProfile.name);
  const [clientPhone, setClientPhone] = useState(guestProfile.phone);
  const [deliveryMethod, setDeliveryMethod] = useState(DELIVERY_OPTIONS[0]);
  const [paymentPreference, setPaymentPreference] = useState(PAYMENT_OPTIONS[0]);
  const [isGift, setIsGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [notes, setNotes] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [copied, setCopied] = useState(false);

  const enrichedItems = useMemo(() => {
    return cart
      .map((item) => {
        const product = state.products.find((p) => p.id === item.productId);
        const variant = product?.variants.find((v) => v.id === item.variantId);
        if (!product || !variant) return null;
        const unitPrice = variant.price ?? product.basePrice;
        return {
          ...item,
          product,
          variant,
          unitPrice,
          subtotal: unitPrice * item.quantity,
          image: variant.image || product.images[0],
          video: variant.video || product.videos?.[0],
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, state.products]);

  const totalUsd = enrichedItems.reduce((sum, item) => sum + item.subtotal, 0);

  const previewOrder: Order = useMemo(
    () => ({
      id: 'preview',
      orderNumber: `#VALEN-${1001 + state.orders.length}`,
      clientId: 'guest',
      clientName: clientName || guestProfile.name || 'Cliente',
      clientEmail: '',
      clientPhone: clientPhone || guestProfile.phone || '',
      items: enrichedItems.map((i) => ({
        productId: i.productId,
        productName: i.product.name,
        variantId: i.variantId,
        variantName: i.variant.name,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        subtotal: i.subtotal,
        image: i.image,
      })),
      totalUsd,
      deliveryMethod,
      paymentPreference,
      isGift,
      giftMessage,
      notes,
      status: 'sent_whatsapp',
      stockDeducted: false,
      createdAt: new Date().toISOString(),
    }),
    [
      state.orders.length,
      guestProfile,
      clientName,
      clientPhone,
      enrichedItems,
      totalUsd,
      deliveryMethod,
      paymentPreference,
      isGift,
      giftMessage,
      notes,
    ]
  );

  if (!open) return null;

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = createOrderFromCart({
      clientName: clientName || guestProfile.name,
      clientPhone: clientPhone || guestProfile.phone,
      deliveryMethod,
      paymentPreference,
      isGift,
      giftMessage,
      notes,
    });

    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo procesar el pedido.');
      return;
    }

    const order = res.data;
    setCompletedOrder(order);
    const url = buildWhatsappOrderUrl(order, state.settings);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopySummary = async (order: Order) => {
    const text = buildWhatsappOrderMessage(order, state.settings);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify('Resumen copiado al portapapeles.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('No se pudo copiar automáticamente.', 'error');
    }
  };

  const handleClose = () => {
    setCompletedOrder(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1F151A]/55 backdrop-blur-xs anim-backdrop"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg bg-[#FDF9FA] h-[100dvh] flex flex-col shadow-2xl border-l border-[#EFE0E6] anim-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#F2DCE4] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#D95B87]" />
            <h2 className="text-2xl font-editorial font-bold text-[#23191E]">Tu Carrito</h2>
            {!completedOrder && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#FDEEF3] text-[#BA426C]">
                {enrichedItems.reduce((s, i) => s + i.quantity, 0)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-full hover:bg-[#FDEEF3] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Cerrar carrito"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {completedOrder ? (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col justify-center space-y-5">
            <div className="text-center space-y-2.5">
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-200">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C84B78]">
                Pedido {completedOrder.orderNumber}
              </span>
              <h3 className="text-3xl font-editorial font-bold text-[#23191E]">
                ¡Resumen listo para WhatsApp! 💕
              </h3>
              <p className="text-sm text-[#76626B]">
                Abrimos el WhatsApp Business de <strong>{state.settings.brandName}</strong> (+
                {state.settings.whatsappNumber}) con tu pedido completo para confirmar pago y envío.
                Luego podrás ver tu <strong>guía MRW/Zoom</strong> directo en &quot;Mis pedidos&quot;.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#F2DCE4] p-4">
              <pre className="whitespace-pre-wrap font-sans text-xs text-[#2E2228] leading-relaxed max-h-60 overflow-y-auto">
                {buildWhatsappOrderMessage(completedOrder, state.settings)}
              </pre>
            </div>

            <div className="space-y-2.5">
              <a
                href={buildWhatsappOrderUrl(completedOrder, state.settings)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-5 rounded-xl bg-[#1F8A5B] hover:bg-[#18724B] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <MessageCircle className="w-4 h-4" />
                Abrir WhatsApp Business ahora
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => handleCopySummary(completedOrder)}
                className="w-full py-3 px-4 rounded-xl bg-white border border-[#F2DCE4] text-sm font-medium text-[#23191E] hover:bg-[#FDEEF3] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? '¡Resumen copiado!' : 'Copiar resumen del pedido'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-full py-2.5 text-xs font-semibold uppercase tracking-wider text-[#76626B] hover:text-[#23191E] cursor-pointer"
              >
                Seguir explorando el catálogo
              </button>
            </div>
          </div>
        ) : enrichedItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-[#FDEEF3] flex items-center justify-center text-[#D95B87]">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <h3 className="text-2xl font-editorial font-bold">Tu carrito está vacío</h3>
            <p className="text-sm text-[#76626B] max-w-xs">
              Explora nuestros sets Pandora tulipán, anillos promesa, lámparas y relojes disponibles
              a tasa BCV.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-2 px-6 py-3 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Explorar catálogo
            </button>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Items */}
              <div className="space-y-3">
                {enrichedItems.map((item) => (
                  <div
                    key={`${item.productId}-${item.variantId}`}
                    className="flex gap-3.5 p-3.5 rounded-2xl bg-white border border-[#F2DCE4]"
                  >
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#FDEEF3] shrink-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : item.video ? (
                        <video
                          src={item.video}
                          muted
                          loop
                          autoPlay
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-[#23191E] truncate">
                            {item.product.name}
                          </h4>
                          <p className="text-xs text-[#76626B] mt-0.5 truncate">
                            {item.variant.name}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId, item.variantId)}
                          className="text-[#A8919B] hover:text-rose-600 transition-colors p-1 cursor-pointer"
                          aria-label="Eliminar producto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between mt-2.5">
                        <div className="inline-flex items-center rounded-lg border border-[#F2DCE4] bg-[#FFF8FA]">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(item.productId, item.variantId, item.quantity - 1)
                            }
                            className="p-1.5 hover:bg-white rounded-l-lg cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= item.variant.stock}
                            onClick={() =>
                              updateCartQuantity(item.productId, item.variantId, item.quantity + 1)
                            }
                            className="p-1.5 hover:bg-white rounded-r-lg disabled:opacity-35 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-right">
                          <div className="text-sm font-bold text-[#23191E]">
                            {formatUsd(item.subtotal)}
                          </div>
                          {item.quantity > 1 && (
                            <div className="text-[11px] text-[#76626B]">
                              {formatUsd(item.unitPrice)} c/u
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Delivery, Gift & Payment Details */}
              <div className="p-4 rounded-2xl bg-white border border-[#F2DCE4] space-y-3.5">
                <div>
                  <h3 className="text-base font-editorial font-bold text-[#23191E]">
                    Tus datos para enviarte el pedido por WhatsApp
                  </h3>
                  <p className="text-[11px] text-[#76626B]">
                    Sin contraseñas ni registro — solo tu nombre y WhatsApp para atenderte 💕
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#76626B] mb-1">
                      Tu nombre *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. María Pérez"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#76626B] mb-1">
                      Tu WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="Ej. 0412-1234567"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#76626B] mb-1">
                    Entrega o envío nacional
                  </label>
                  <select
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
                  >
                    {DELIVERY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#76626B] mb-1">
                    Método de pago
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {PAYMENT_OPTIONS.map((pay) => (
                      <button
                        key={pay}
                        type="button"
                        onClick={() => setPaymentPreference(pay)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          paymentPreference === pay
                            ? 'bg-[#D95B87] text-white border-[#D95B87]'
                            : 'bg-[#FFF8FA] text-[#23191E] border-[#F2DCE4] hover:border-[#F5A3BE]'
                        }`}
                      >
                        {pay}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Gift Option — tailored to Valen Shop's huge gifting audience! */}
                <div className="p-3 rounded-xl bg-[#FDEEF3]/80 border border-[#F3CEDD] space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#7A2F4E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isGift}
                      onChange={(e) => setIsGift(e.target.checked)}
                      className="accent-[#D95B87] w-4 h-4"
                    />
                    <Gift className="w-4 h-4 text-[#D95B87]" />
                    ¿Es para regalo? Incluir dedicatoria especial 💌
                  </label>
                  {isGift && (
                    <textarea
                      rows={2}
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      placeholder="Escribe el mensaje que quieres en la tarjeta (ej. Feliz aniversario mi amor 🌷)..."
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#F2DCE4] text-xs focus:outline-none focus:border-[#D95B87] resize-none"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#76626B] mb-1">
                    Nota adicional (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ej. Ciudad de envío MRW, horario de retiro o si enviarás foto para lámpara..."
                    className="w-full px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87] resize-none"
                  />
                </div>

                {/* Live WhatsApp Message Preview Toggle */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C84B78] hover:text-[#23191E] cursor-pointer"
                  >
                    {showPreview ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    {showPreview ? 'Ocultar vista previa' : 'Ver vista previa del mensaje de WhatsApp'}
                  </button>
                  {showPreview && (
                    <pre className="mt-2 p-3 rounded-xl bg-[#EEF8F2] border border-emerald-200 whitespace-pre-wrap font-sans text-[11px] text-[#193B2C] leading-relaxed">
                      {buildWhatsappOrderMessage(previewOrder, state.settings)}
                    </pre>
                  )}
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {error}
                </div>
              )}
            </div>

            {/* Footer Checkout CTA */}
            <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-white border-t border-[#EFE0E6] space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-[#725E67]">Total a pagar (Tasa BCV)</span>
                <div className="text-right">
                  <span className="text-2xl font-bold text-[#1F151A]">
                    {formatUsd(totalUsd)}
                  </span>
                  <span className="text-xs text-[#C84B78] font-bold ml-1.5">USD BCV</span>
                  {state.settings.showBsReference && state.settings.bcvRate > 0 && (
                    <div className="text-[11px] text-[#725E67]">
                      Ref. {formatBs(totalUsd, state.settings.bcvRate)}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-13 px-5 rounded-2xl bg-[#1F8A5B] hover:bg-[#18724B] text-white text-sm font-semibold flex items-center justify-center gap-2.5 shadow-sm press-tactile cursor-pointer"
              >
                <MessageCircle className="w-5 h-5" />
                Finalizar y pagar por WhatsApp Business
              </button>
              <p className="text-[11px] text-center text-[#5A4850] inline-flex items-center justify-center gap-1.5 w-full">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  Línea oficial verificada:{' '}
                  <strong className="font-mono">
                    {formatWhatsappDisplay(
                      resolveVerifiedWhatsappNumber(state.settings.whatsappNumber)
                    )}
                  </strong>
                </span>
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
