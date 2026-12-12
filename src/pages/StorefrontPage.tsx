import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  ShoppingBag,
  ClipboardList,
  MapPin,
  Instagram,
  MessageCircle,
  SlidersHorizontal,
  ShieldCheck,
  Truck,
  BadgeDollarSign,
  Star,
  Play,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import { BrandMark } from '../components/BrandMark';
import { ClientAuthGate } from '../components/ClientAuthGate';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { CartDrawer } from '../components/CartDrawer';
import { ClientOrdersModal } from '../components/ClientOrdersModal';
import { formatUsd } from '../utils/imageUtils';
import { formatBs } from '../utils/whatsapp';
import { SECURITY_CONFIG, resolveVerifiedWhatsappNumber } from '../config/securityConfig';

type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'newest';

export const StorefrontPage: React.FC = () => {
  const { state, isCatalogUnlocked, myOrderIds, cart } = useStore();

  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);

  const cartSummary = useMemo(() => {
    let count = 0;
    let totalUsd = 0;
    for (const item of cart) {
      const product = state.products.find((p) => p.id === item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) continue;
      count += item.quantity;
      totalUsd += (variant.price ?? product.basePrice) * item.quantity;
    }
    return { count, totalUsd };
  }, [cart, state.products]);

  const visibleProducts = useMemo(() => {
    return state.products.filter((p) => p.active);
  }, [state.products]);

  const categories = useMemo(() => {
    const used = new Set(visibleProducts.map((p) => p.category));
    const ordered = state.settings.categories.filter((c) => used.has(c));
    used.forEach((c) => {
      if (!ordered.includes(c)) ordered.push(c);
    });
    return ['Todas', ...ordered];
  }, [visibleProducts, state.settings.categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = visibleProducts.filter((product) => {
      if (selectedCategory !== 'Todas' && product.category !== selectedCategory) return false;
      const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
      if (onlyInStock && totalStock <= 0) return false;
      if (q) {
        const hay = [
          product.name,
          product.category,
          product.description,
          ...product.variants.map((v) => v.name),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.basePrice - b.basePrice;
      if (sortBy === 'price_desc') return b.basePrice - a.basePrice;
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    });
  }, [visibleProducts, selectedCategory, onlyInStock, searchQuery, sortBy]);

  if (!isCatalogUnlocked) {
    return <ClientAuthGate />;
  }

  const instagramClean = SECURITY_CONFIG.officialInstagramHandle.replace(/^@/, '');
  const tiktokClean = SECURITY_CONFIG.officialTiktokHandle.replace(/^@/, '');
  const verifiedWhatsapp = resolveVerifiedWhatsappNumber(state.settings.whatsappNumber);
  const whatsappDirectUrl = `https://wa.me/${verifiedWhatsapp}?text=${encodeURIComponent(
    `¡Holaaa ${state.settings.brandName}! 💗 Tengo una consulta sobre el catálogo web.`
  )}`;

  const myOrdersCount = state.orders.filter((o) => myOrderIds.includes(o.id)).length;
  const showFloatingCartBar = cartSummary.count > 0 && !cartOpen && !activeProduct;

  return (
    <div className="min-h-screen flex flex-col bg-[#FDF9FA]">
      {/* Restrained Luxury Announcement Strip */}
      <div className="bg-[#1F151A] text-[#F9E4EC] text-[11px] tracking-[0.06em] py-1.5 px-4 text-center">
        <span className="font-semibold">Precios a Tasa BCV</span>
        <span className="mx-2 text-[#E79CB8]">·</span>
        <span>Envíos MRW &amp; Zoom</span>
        <span className="hidden sm:inline">
          <span className="mx-2 text-[#E79CB8]">·</span>
          Entregas en Capital Plaza y Teatro Juárez
        </span>
      </div>

      {/* Compact Sticky Glass Header */}
      <header className="sticky top-0 z-30 bg-[#FDF9FA]/92 backdrop-blur-md border-b border-[#EFE0E6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('Todas');
              setSearchQuery('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-left cursor-pointer press-tactile"
          >
            <BrandMark settings={state.settings} size="md" />
          </button>

          {/* Desktop Search */}
          <div className="hidden md:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-[#9B828D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar sets tulipán, girasol, anillos..."
                className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white border border-[#EFE0E6] text-sm placeholder:text-[#A48B96] focus:outline-none focus:border-[#C84B78] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9B828D] hover:text-[#1F151A] cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right Touch-Optimized Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              className="md:hidden w-10 h-10 rounded-full bg-white border border-[#EFE0E6] text-[#1F151A] flex items-center justify-center press-tactile cursor-pointer"
              aria-label="Buscar en catálogo"
            >
              {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setOrdersOpen(true)}
              className="relative h-10 px-3 sm:px-3.5 rounded-full bg-white border border-[#EFE0E6] hover:border-[#C84B78] text-[#1F151A] text-xs font-semibold inline-flex items-center gap-1.5 press-tactile cursor-pointer"
              title="Consultar mi pedido o guía MRW/Zoom"
            >
              <ClipboardList className="w-4 h-4 text-[#C84B78]" />
              <span className="hidden sm:inline">Pedidos / Guía</span>
              {myOrdersCount > 0 && (
                <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-[#FBEFF3] text-[#A93761] text-[10px] font-bold flex items-center justify-center">
                  {myOrdersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative h-10 px-3.5 sm:px-4 rounded-full bg-[#C84B78] hover:bg-[#A93761] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs press-tactile cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Carrito</span>
              <span className="min-w-5 h-5 px-1 rounded-full bg-white text-[#A93761] text-[11px] font-bold flex items-center justify-center">
                {cartSummary.count}
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Mobile Search Bar */}
        {mobileSearchOpen && (
          <div className="md:hidden px-4 pb-3 anim-backdrop">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9B828D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar sets tulipán, girasol, anillos..."
                className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white border border-[#E7C2D0] text-sm focus:outline-none focus:border-[#C84B78]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9B828D]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Compact Editorial Hero — keeps products visible right below on mobile! */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-[#26141D] text-white min-h-[195px] sm:min-h-[290px] flex items-end shadow-md border border-[#EFE0E6]">
          {state.settings.heroImageUrl && (
            <img
              src={state.settings.heroImageUrl}
              alt={state.settings.brandName}
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#211119]/90 via-[#211119]/55 to-[#211119]/15" />
          <div className="relative z-10 p-5 sm:p-10 max-w-xl space-y-2.5 sm:space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#FFE4EE]">
                Stock Real · Barquisimeto
              </span>
              {state.settings.showBsReference && state.settings.bcvRate > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#C84B78]/90 text-[10px] font-semibold tracking-wider uppercase text-white">
                  BCV · Bs. {state.settings.bcvRate.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              )}
            </div>
            <h1 className="text-[28px] sm:text-5xl font-editorial font-semibold leading-[1.06] tracking-tight">
              Joyas y detalles para <span className="italic font-medium">regalar(te)</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#F4DCE6] leading-relaxed max-w-md line-clamp-2 sm:line-clamp-none">
              {state.settings.tagline}
            </p>
          </div>
        </div>

        {/* Sleek Single-Row Scrollable Trust Ribbon (Zero tall mobile stacking!) */}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {[
            { icon: BadgeDollarSign, label: 'Precios Tasa BCV' },
            { icon: Truck, label: 'Envíos MRW & Zoom' },
            { icon: MapPin, label: 'Capital Plaza y Teatro Juárez' },
            { icon: ShieldCheck, label: '+18K en TikTok · Acero Inoxidable' },
          ].map((pill) => {
            const Icon = pill.icon;
            return (
              <span
                key={pill.label}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#EFE0E6] text-[11px] font-medium text-[#5A4650] whitespace-nowrap shrink-0"
              >
                <Icon className="w-3.5 h-3.5 text-[#C84B78] shrink-0" />
                {pill.label}
              </span>
            );
          })}
        </div>
      </section>

      {/* Sticky Category Bar for Effortless Thumb Navigation */}
      <div className="sticky top-16 sm:top-[72px] z-20 bg-[#FDF9FA]/95 backdrop-blur-md border-b border-[#EFE0E6]/80 mt-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`h-9 px-3.5 sm:px-4 rounded-full text-xs font-semibold whitespace-nowrap press-tactile cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#1F151A] text-white shadow-xs'
                    : 'bg-white text-[#67525C] border border-[#EFE0E6] hover:border-[#D9A2B7] hover:text-[#1F151A]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-white border border-[#EFE0E6] text-xs font-medium text-[#1F151A] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
                className="accent-[#C84B78]"
              />
              Solo disponibles
            </label>

            <div className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white border border-[#EFE0E6] text-xs">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#C84B78]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-transparent font-medium text-[#1F151A] focus:outline-none cursor-pointer"
              >
                <option value="featured">Destacados</option>
                <option value="newest">Recién llegados</option>
                <option value="price_asc">Menor precio</option>
                <option value="price_desc">Mayor precio</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Main Catalog Grid */}
      <main
        id="catalogo"
        className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 pb-12"
      >
        {/* Mobile Filter Row + Count */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-3xl font-editorial font-bold text-[#1F151A] leading-none">
              {selectedCategory === 'Todas' ? 'Catálogo Disponible' : selectedCategory}
            </h2>
            <p className="text-[11px] text-[#725E67] mt-1">
              {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'producto' : 'productos'} · Toca cualquiera para ver
              colores y videos
            </p>
          </div>

          <div className="flex sm:hidden items-center gap-1.5">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Ordenar productos"
              className="h-8 px-2.5 rounded-full bg-white border border-[#EFE0E6] text-[11px] font-semibold text-[#1F151A] focus:outline-none"
            >
              <option value="featured">Destacados</option>
              <option value="price_asc">$ Menor</option>
              <option value="price_desc">$ Mayor</option>
            </select>
          </div>
        </div>

        {/* 2-Column Mobile Boutique Grid -> 3 Columns Tablet/Desktop */}
        {filteredProducts.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-3xl border border-[#EFE0E6] space-y-3">
            <p className="text-2xl font-editorial font-bold">No encontramos productos</p>
            <p className="text-sm text-[#725E67]">
              Prueba otra categoría o borra el texto del buscador.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Todas');
                setSearchQuery('');
                setOnlyInStock(false);
              }}
              className="px-5 py-2.5 rounded-full bg-[#C84B78] text-white text-xs font-semibold press-tactile cursor-pointer"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6">
            {filteredProducts.map((product) => {
              const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
              const prices = product.variants.map((v) => v.price ?? product.basePrice);
              const minPrice = prices.length ? Math.min(...prices) : product.basePrice;
              const maxPrice = prices.length ? Math.max(...prices) : product.basePrice;
              const isSoldOut = totalStock <= 0;
              const hasVideo = Boolean(product.videos && product.videos.length > 0);

              return (
                <article
                  key={product.id}
                  onClick={() => setActiveProduct(product)}
                  className="group bg-white rounded-2xl sm:rounded-3xl border border-[#EFE0E6] overflow-hidden hover:shadow-lg hover:border-[#E2B9C8] transition-all duration-300 flex flex-col cursor-pointer press-tactile"
                >
                  {/* Portrait 4:5 Media Frame — ideal for reels & jewelry boxes */}
                  <div className="relative aspect-[4/5] bg-[#FBEFF3] overflow-hidden">
                    {product.images[0] ? (
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        loading="lazy"
                        className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                          isSoldOut ? 'grayscale-[45%] opacity-75' : ''
                        }`}
                      />
                    ) : product.videos?.[0] ? (
                      <video
                        src={product.videos[0]}
                        muted
                        loop
                        autoPlay
                        playsInline
                        preload="metadata"
                        className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                          isSoldOut ? 'grayscale-[45%] opacity-75' : ''
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#A8919B] text-xs">
                        Sin foto
                      </div>
                    )}

                    {/* Top Left Minimal Badge */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      {isSoldOut ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#1F151A]/85 text-white text-[9px] sm:text-[10px] font-semibold tracking-wider uppercase">
                          Agotado
                        </span>
                      ) : hasVideo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1F151A]/75 backdrop-blur-md text-white text-[9px] sm:text-[10px] font-semibold">
                          <Play className="w-2.5 h-2.5 fill-white" />
                          Video
                        </span>
                      ) : product.badge ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/90 backdrop-blur-md text-[#1F151A] text-[9px] sm:text-[10px] font-semibold shadow-2xs">
                          {product.badge}
                        </span>
                      ) : null}
                    </div>

                    {/* Low Stock Pill */}
                    {!isSoldOut && totalStock <= 3 && (
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-amber-50/95 text-amber-900 border border-amber-200/80 text-[9px] sm:text-[10px] font-semibold">
                        Últimas {totalStock}
                      </span>
                    )}
                  </div>

                  {/* Clean Card Info */}
                  <div className="p-3 sm:p-4.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.12em] text-[#C84B78] truncate">
                        {product.category}
                      </div>
                      <h3 className="text-[15px] sm:text-lg font-editorial font-bold text-[#1F151A] mt-0.5 leading-snug line-clamp-2 group-hover:text-[#C84B78] transition-colors">
                        {product.name}
                      </h3>
                    </div>

                    <div className="space-y-2">
                      {/* Refined Swatch Dots */}
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center -space-x-1">
                          {product.variants.slice(0, 5).map((v) => (
                            <span
                              key={v.id}
                              title={v.name}
                              className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border border-white ring-1 ring-black/10"
                              style={{ backgroundColor: v.colorHex || '#E7B6C8' }}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] sm:text-[11px] text-[#725E67] truncate">
                          {product.variants.length}{' '}
                          {product.variants.length === 1 ? 'modelo' : 'modelos'}
                        </span>
                      </div>

                      {/* Price Row */}
                      <div className="pt-2 border-t border-[#F7EAEE] flex items-end justify-between gap-1">
                        <div className="leading-none">
                          <div className="flex items-baseline gap-1">
                            <span className="text-base sm:text-lg font-bold text-[#1F151A]">
                              {minPrice === maxPrice
                                ? formatUsd(minPrice)
                                : `${formatUsd(minPrice)}–${formatUsd(maxPrice)}`}
                            </span>
                            <span className="text-[9px] sm:text-[10px] font-bold text-[#C84B78]">
                              BCV
                            </span>
                          </div>
                          {state.settings.showBsReference && state.settings.bcvRate > 0 && (
                            <div className="text-[9px] sm:text-[10px] text-[#8E7681] mt-0.5">
                              ≈ {formatBs(minPrice, state.settings.bcvRate)}
                            </div>
                          )}
                        </div>

                        <span className="hidden sm:inline-flex items-center justify-center h-8 px-3.5 rounded-full bg-[#1F151A] text-white text-[11px] font-semibold group-hover:bg-[#C84B78] transition-colors">
                          Escoger
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Simple 3-Step Guide + Verified Community Reputation (Cleanly below catalog!) */}
        <section className="mt-12 sm:mt-16 grid lg:grid-cols-12 gap-5">
          {/* How to Buy */}
          <div className="lg:col-span-5 bg-white rounded-3xl border border-[#EFE0E6] p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#C84B78]">
                Sin crear cuenta · 1 minuto
              </span>
              <h2 className="text-2xl sm:text-3xl font-editorial font-bold text-[#1F151A] mt-1">
                Cómo hacer tu pedido
              </h2>
            </div>
            <ol className="space-y-4">
              {[
                {
                  n: '01',
                  title: 'Escoge tu pieza y color',
                  desc: 'Toca cualquier joya o set para ver fotos, videos reales y disponibilidad.',
                },
                {
                  n: '02',
                  title: 'Agrégala al carrito',
                  desc: 'Puedes sumar varios regalos y añadir una dedicatoria para tarjeta.',
                },
                {
                  n: '03',
                  title: 'Finaliza por WhatsApp Business',
                  desc: 'Se envía el resumen listo para coordinar pago BCV y entrega o envío MRW/Zoom.',
                },
              ].map((step) => (
                <li key={step.n} className="flex items-start gap-3.5">
                  <span className="text-xs font-mono font-bold text-[#C84B78] bg-[#FBEFF3] px-2.5 py-1 rounded-lg shrink-0 mt-0.5">
                    {step.n}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[#1F151A]">{step.title}</div>
                    <p className="text-xs text-[#725E67] mt-0.5 leading-relaxed">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Community Trust / Reviews */}
          <div className="lg:col-span-7 rounded-3xl bg-gradient-to-br from-[#FBEFF3] via-[#FDF6F8] to-[#F7E2EB] border border-[#EFE0E6] p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#C84B78]">
                  Reputación verificada
                </span>
                <h2 className="text-2xl sm:text-3xl font-editorial font-bold text-[#1F151A] mt-1">
                  Entregas reales en toda Venezuela
                </h2>
              </div>
              <span className="text-xs text-[#725E67]">{state.settings.pickupPoints}</span>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {[
                {
                  quote: '“Pedí desde Falcón y llegó súper bien empacado, 100% recomendada.”',
                  author: 'Envío MRW · Falcón',
                },
                {
                  quote: '“A mi novia le encantó su Set Pandora de tulipanes, tal cual el video.”',
                  author: 'Entrega Barquisimeto',
                },
                {
                  quote: '“Excelente atención, precios a tasa BCV y presentación impecable.”',
                  author: 'Comunidad @valen.shop.vzla',
                },
              ].map((rev, idx) => (
                <div
                  key={idx}
                  className="bg-white/92 rounded-2xl border border-[#EFE0E6] p-4 space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-0.5 text-[#D89B35]">
                      {[0, 1, 2, 3, 4].map((s) => (
                        <Star key={s} className="w-3 h-3 fill-current" />
                      ))}
                    </div>
                    <p className="text-xs text-[#2B1F25] leading-relaxed">{rev.quote}</p>
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9F4E6C]">
                    {rev.author}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer with extra bottom clearance when floating cart bar is active */}
      <footer
        className={`bg-[#1F151A] text-[#F7E3EB] transition-all ${
          showFloatingCartBar ? 'pb-24 md:pb-12' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 flex flex-col md:flex-row items-center justify-between gap-6">
          <BrandMark settings={state.settings} size="md" inverted />
          <div className="text-center md:text-left text-xs text-[#D4B4C1] space-y-1">
            <p>{state.settings.location}</p>
            <p>{state.settings.pickupPoints}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={`https://www.instagram.com/${instagramClean}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
            >
              <Instagram className="w-4 h-4" />
              Instagram
            </a>
            <a
              href={`https://www.tiktok.com/@${tiktokClean}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#F4A6C1]" />
              TikTok
            </a>
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1F8A5B] hover:bg-[#18724B] text-xs font-semibold text-white transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </a>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Floating Cart Bar (Thumb-Zone) */}
      {showFloatingCartBar && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2 pointer-events-none anim-float-bar">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="pointer-events-auto max-w-md mx-auto w-full h-14 px-4 rounded-2xl bg-[#1F151A]/96 backdrop-blur-md text-white shadow-2xl border border-[#F4A6C1]/30 flex items-center justify-between gap-3 press-tactile cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-[#C84B78] text-white text-xs font-bold flex items-center justify-center">
                {cartSummary.count}
              </span>
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-white">Ver mi carrito</div>
                <div className="text-[10px] text-[#E8C5D3]">
                  Listo para enviar a WhatsApp
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-right leading-tight">
                <div className="text-sm font-bold text-white">
                  {formatUsd(cartSummary.totalUsd)} <span className="text-[10px] text-[#F4A6C1]">BCV</span>
                </div>
                {state.settings.showBsReference && state.settings.bcvRate > 0 && (
                  <div className="text-[10px] text-[#D7B5C3]">
                    ≈ {formatBs(cartSummary.totalUsd, state.settings.bcvRate)}
                  </div>
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-[#F4A6C1]" />
            </div>
          </button>
        </div>
      )}

      {/* Non-Overlapping Floating Direct WhatsApp Button */}
      {!cartOpen && !activeProduct && (
        <a
          href={whatsappDirectUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Consultar por WhatsApp Business"
          title="Escríbenos por WhatsApp"
          className={`fixed right-4 z-40 h-12 px-4 sm:px-4.5 rounded-full bg-[#1F8A5B] hover:bg-[#18724B] text-white shadow-xl border border-white/20 inline-flex items-center gap-2 text-xs font-semibold press-tactile transition-all duration-300 ${
            showFloatingCartBar ? 'bottom-20 sm:bottom-22' : 'bottom-5'
          }`}
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span className="hidden sm:inline">¿Dudas? WhatsApp</span>
        </a>
      )}

      {/* Modals & Drawers */}
      <ProductDetailModal
        product={activeProduct}
        onClose={() => setActiveProduct(null)}
        onOpenCart={() => setCartOpen(true)}
      />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
      <ClientOrdersModal open={ordersOpen} onClose={() => setOrdersOpen(false)} />
    </div>
  );
};
