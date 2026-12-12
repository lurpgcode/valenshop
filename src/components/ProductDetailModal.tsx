import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Minus,
  Plus,
  ShoppingBag,
  Check,
  PackageCheck,
  AlertTriangle,
  Play,
  Volume2,
  VolumeX,
  Maximize2,
} from 'lucide-react';
import { Product } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatUsd } from '../utils/imageUtils';
import { formatBs } from '../utils/whatsapp';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onOpenCart: () => void;
}

interface MediaItem {
  type: 'image' | 'video';
  src: string;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onOpenCart,
}) => {
  const { state, addToCart, getCartQuantityForVariant } = useStore();
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [activeMedia, setActiveMedia] = useState<MediaItem | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(true);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [addedSuccess, setAddedSuccess] = useState(false);

  const mediaGallery = useMemo<MediaItem[]>(() => {
    if (!product) return [];
    const items: MediaItem[] = [];
    const seen = new Set<string>();

    const pushItem = (type: 'image' | 'video', src?: string) => {
      if (!src || seen.has(src)) return;
      seen.add(src);
      items.push({ type, src });
    };

    product.images.forEach((img) => pushItem('image', img));
    (product.videos ?? []).forEach((vid) => pushItem('video', vid));
    product.variants.forEach((v) => {
      pushItem('image', v.image);
      pushItem('video', v.video);
    });
    return items;
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const firstAvailable = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
    setSelectedVariantId(firstAvailable?.id ?? '');

    if (firstAvailable?.video) {
      setActiveMedia({ type: 'video', src: firstAvailable.video });
    } else if (firstAvailable?.image) {
      setActiveMedia({ type: 'image', src: firstAvailable.image });
    } else if (product.images[0]) {
      setActiveMedia({ type: 'image', src: product.images[0] });
    } else if (product.videos?.[0]) {
      setActiveMedia({ type: 'video', src: product.videos[0] });
    } else {
      setActiveMedia(null);
    }

    setQuantity(1);
    setMuted(true);
    setLightboxOpen(false);
    setError(null);
    setAddedSuccess(false);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, lightboxOpen, onClose]);

  if (!product) return null;

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const displayPrice = selectedVariant?.price ?? product.basePrice;
  const inCartQty = selectedVariant
    ? getCartQuantityForVariant(product.id, selectedVariant.id)
    : 0;
  const remainingAddable = selectedVariant ? Math.max(0, selectedVariant.stock - inCartQty) : 0;

  const handleSelectVariant = (variantId: string) => {
    setSelectedVariantId(variantId);
    setQuantity(1);
    setError(null);
    setAddedSuccess(false);
    const v = product.variants.find((item) => item.id === variantId);
    if (v?.video) {
      setActiveMedia({ type: 'video', src: v.video });
    } else if (v?.image) {
      setActiveMedia({ type: 'image', src: v.image });
    } else if (product.images[0]) {
      setActiveMedia({ type: 'image', src: product.images[0] });
    } else if (product.videos?.[0]) {
      setActiveMedia({ type: 'video', src: product.videos[0] });
    }
  };

  const handleAdd = () => {
    if (!selectedVariant) return;
    setError(null);
    const res = addToCart(product.id, selectedVariant.id, quantity);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo agregar al carrito.');
      return;
    }
    setAddedSuccess(true);
    setQuantity(1);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1F151A]/60 backdrop-blur-xs md:p-5 anim-backdrop"
        onClick={onClose}
      >
        <div
          className="relative w-full md:max-w-4xl max-h-[93dvh] bg-[#FDF9FA] rounded-t-[28px] md:rounded-3xl shadow-2xl border border-[#EFE0E6] flex flex-col overflow-hidden anim-sheet"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile Native Drag Handle Bar */}
          <div className="md:hidden pt-2.5 pb-1.5 flex justify-center bg-[#FDF9FA] shrink-0">
            <span className="w-11 h-1 rounded-full bg-[#DFC7D0]" />
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 z-30 w-9 h-9 rounded-full bg-white/95 hover:bg-white border border-[#EFE0E6] flex items-center justify-center text-[#1F151A] shadow-sm press-tactile cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto grid md:grid-cols-12 min-h-0">
            {/* Left: Media Showcase */}
            <div className="md:col-span-6 bg-[#FBEFF3]/70 p-4 sm:p-6 flex flex-col justify-between">
              <div className="relative aspect-[4/4] md:aspect-[4/5] max-h-[340px] md:max-h-[470px] rounded-2xl overflow-hidden bg-[#1A1216] border border-[#EFE0E6] flex items-center justify-center mx-auto w-full">
                {activeMedia?.type === 'video' ? (
                  <video
                    key={activeMedia.src}
                    src={activeMedia.src}
                    autoPlay
                    loop
                    muted={muted}
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : activeMedia?.type === 'image' ? (
                  <img
                    src={activeMedia.src}
                    alt={product.name}
                    className="w-full h-full object-cover cursor-zoom-in"
                    onClick={() => setLightboxOpen(true)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#A08A94] text-sm">
                    Sin multimedia
                  </div>
                )}

                {product.badge && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#1F151A]/80 backdrop-blur-md text-white text-[10px] font-semibold tracking-wider uppercase pointer-events-none">
                    {product.badge}
                  </span>
                )}

                {/* Media Quick Controls (Audio + Fullscreen) */}
                {activeMedia && (
                  <div className="absolute bottom-3 right-3 flex items-center gap-2">
                    {activeMedia.type === 'video' && (
                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        className="w-9 h-9 rounded-full bg-[#1F151A]/75 hover:bg-[#1F151A] text-white backdrop-blur-md flex items-center justify-center press-tactile cursor-pointer"
                        aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                        title={muted ? 'Activar sonido' : 'Silenciar'}
                      >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="w-9 h-9 rounded-full bg-[#1F151A]/75 hover:bg-[#1F151A] text-white backdrop-blur-md flex items-center justify-center press-tactile cursor-pointer"
                      aria-label="Ver en pantalla completa"
                      title="Ver en pantalla completa"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {mediaGallery.length > 1 && (
                <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar pb-0.5">
                  {mediaGallery.map((media, idx) => {
                    const isSelected = activeMedia?.src === media.src;
                    return (
                      <button
                        key={`${media.src}-${idx}`}
                        type="button"
                        onClick={() => setActiveMedia(media)}
                        className={`relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-all press-tactile cursor-pointer bg-[#1F151A] ${
                          isSelected
                            ? 'border-[#C84B78] ring-2 ring-[#F4A6C1]/45'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        {media.type === 'video' ? (
                          <>
                            <video
                              src={media.src}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/30 flex items-center justify-center">
                              <Play className="w-3.5 h-3.5 text-white fill-white" />
                            </span>
                          </>
                        ) : (
                          <img src={media.src} alt="" className="w-full h-full object-cover" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Editorial Details & Variant Picker */}
            <div className="md:col-span-6 p-5 sm:p-7 flex flex-col gap-5">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#C84B78]">
                  {product.category}
                </span>
                <h2 className="text-2xl sm:text-3xl font-editorial font-bold text-[#1F151A] mt-1 leading-tight pr-6">
                  {product.name}
                </h2>
                <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight text-[#1F151A]">
                    {formatUsd(displayPrice)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FBEFF3] text-[#A93761] text-[10px] font-bold uppercase tracking-wider">
                    Tasa BCV
                  </span>
                  {product.wholesalePrice && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-[10px] font-bold">
                      Al mayor: {formatUsd(product.wholesalePrice)}
                    </span>
                  )}
                  {state.settings.showBsReference && state.settings.bcvRate > 0 && (
                    <span className="text-xs text-[#725E67]">
                      Ref. {formatBs(displayPrice, state.settings.bcvRate)}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#5D4B53] leading-relaxed whitespace-pre-line">
                {product.description}
              </p>

              {/* Variants */}
              <div className="space-y-2.5 pb-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1F151A]">
                    Elige tu presentación
                  </span>
                  {selectedVariant && (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        selectedVariant.stock === 0
                          ? 'bg-rose-50 text-rose-700'
                          : selectedVariant.stock <= 2
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {selectedVariant.stock === 0 ? (
                        <>
                          <AlertTriangle className="w-3 h-3" /> Agotado
                        </>
                      ) : selectedVariant.stock <= 2 ? (
                        <>Últimas {selectedVariant.stock} uds</>
                      ) : (
                        <>
                          <PackageCheck className="w-3 h-3" /> {selectedVariant.stock} disponibles
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div className="grid gap-2">
                  {product.variants.map((variant) => {
                    const isSelected = variant.id === selectedVariant?.id;
                    const soldOut = variant.stock <= 0;
                    const varPrice = variant.price ?? product.basePrice;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => handleSelectVariant(variant.id)}
                        className={`w-full min-h-[54px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border text-left press-tactile cursor-pointer ${
                          isSelected
                            ? 'bg-white border-[#C84B78] ring-1 ring-[#C84B78] shadow-xs'
                            : soldOut
                            ? 'bg-[#F8EFF2]/70 border-[#EFE0E6] opacity-55'
                            : 'bg-white/85 border-[#EFE0E6] hover:border-[#E7B6C8]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {variant.colorHex && (
                            <span
                              className="w-5 h-5 rounded-full border border-black/15 shrink-0 shadow-inner"
                              style={{ backgroundColor: variant.colorHex }}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#1F151A] leading-snug">
                              {variant.name}
                            </div>
                            {variant.size && (
                              <div className="text-[11px] text-[#725E67] mt-0.5">{variant.size}</div>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-[#1F151A]">
                            {formatUsd(varPrice)}
                          </div>
                          <div
                            className={`text-[11px] font-semibold ${
                              soldOut
                                ? 'text-rose-600'
                                : variant.stock <= 2
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {soldOut ? 'Agotado' : `${variant.stock} disp.`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Thumb-Zone Footer CTA */}
          <div className="shrink-0 bg-white/95 backdrop-blur-md border-t border-[#EFE0E6] px-5 sm:px-7 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5">
            {inCartQty > 0 && (
              <div className="text-xs text-[#6B3A4E] bg-[#FBEFF3] px-3.5 py-2 rounded-xl flex items-center justify-between">
                <span>Tienes {inCartQty} unidad(es) de esta presentación en tu carrito.</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCart();
                  }}
                  className="font-bold text-[#A93761] underline cursor-pointer ml-2 shrink-0"
                >
                  Ver carrito
                </button>
              </div>
            )}

            {error && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                {error}
              </div>
            )}

            <div className="flex items-center gap-3">
              {/* Touch-friendly Quantity Stepper */}
              <div className="inline-flex items-center rounded-2xl border border-[#EFE0E6] bg-[#FDF9FA] h-12">
                <button
                  type="button"
                  disabled={quantity <= 1 || remainingAddable === 0}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-11 h-full flex items-center justify-center text-[#1F151A] disabled:opacity-30 hover:bg-white rounded-l-2xl press-tactile cursor-pointer"
                  aria-label="Restar cantidad"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center text-sm font-bold">
                  {remainingAddable === 0 ? 0 : quantity}
                </span>
                <button
                  type="button"
                  disabled={quantity >= remainingAddable}
                  onClick={() => setQuantity((q) => Math.min(remainingAddable, q + 1))}
                  className="w-11 h-full flex items-center justify-center text-[#1F151A] disabled:opacity-30 hover:bg-white rounded-r-2xl press-tactile cursor-pointer"
                  aria-label="Sumar cantidad"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Primary Add Button */}
              <button
                type="button"
                disabled={!selectedVariant || remainingAddable === 0}
                onClick={handleAdd}
                className="flex-1 h-12 px-5 rounded-2xl bg-[#C84B78] hover:bg-[#A93761] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:bg-[#DFC9D2] disabled:cursor-not-allowed shadow-sm press-tactile cursor-pointer"
              >
                {addedSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-white" />
                    Agregado al carrito
                  </>
                ) : selectedVariant?.stock === 0 ? (
                  'Presentación agotada'
                ) : remainingAddable === 0 ? (
                  'Stock máximo en carrito'
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    Agregar · {formatUsd(displayPrice * quantity)}
                  </>
                )}
              </button>
            </div>

            {addedSuccess && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCart();
                }}
                className="w-full h-11 rounded-2xl bg-[#1F151A] text-white text-xs font-semibold tracking-wide uppercase hover:bg-[#34242C] press-tactile cursor-pointer"
              >
                Ir a mi carrito para enviar a WhatsApp →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox for crisp mobile inspection */}
      {lightboxOpen && activeMedia && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center p-4 anim-backdrop"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            aria-label="Cerrar pantalla completa"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="max-w-3xl max-h-[88dvh] w-full flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {activeMedia.type === 'video' ? (
              <video
                src={activeMedia.src}
                controls
                autoPlay
                loop
                playsInline
                className="max-h-[85dvh] max-w-full rounded-2xl shadow-2xl"
              />
            ) : (
              <img
                src={activeMedia.src}
                alt={product.name}
                className="max-h-[85dvh] max-w-full object-contain rounded-2xl shadow-2xl"
              />
            )}
          </div>
        </div>
      )}
    </>
  );
};
