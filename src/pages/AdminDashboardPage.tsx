import React, { useMemo, useState } from 'react';
import {
  Package,
  Users,
  ShoppingBag,
  Settings,
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
  LogOut,
  KeyRound,
  UserCheck,
  UserX,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  Truck,
  Gift,
  Send,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AccessMode, OrderStatus, Product } from '../types/store';
import { BrandMark } from '../components/BrandMark';
import { AdminLoginGate } from './AdminLoginGate';
import { ProductEditorModal } from '../components/ProductEditorModal';
import { TelegramImportModal } from '../components/TelegramImportModal';
import { compressImageFile, formatUsd } from '../utils/imageUtils';
import {
  buildWhatsappInviteShareUrl,
  sanitizeWhatsappNumber,
} from '../utils/whatsapp';

type AdminTab = 'catalog' | 'access' | 'orders' | 'settings';

export const AdminDashboardPage: React.FC = () => {
  const {
    state,
    isAdminAuthenticated,
    logoutAdmin,
    deleteProduct,
    toggleProductActive,
    adjustVariantStock,
    createInviteCode,
    toggleInviteCode,
    deleteInviteCode,
    updateClientStatus,
    deleteClient,
    updateOrderStatus,
    updateOrderTracking,
    updateSettings,
    refreshBcvRate,
    firebaseEnabled,
    pushLocalCatalogToFirebase,
    exportStoreJson,
    importStoreJson,
    resetDemoData,
    notify,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [editorOpen, setEditorOpen] = useState(false);
  const [telegramImportOpen, setTelegramImportOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Invite code form
  const [newCode, setNewCode] = useState('');
  const [newCodeLabel, setNewCodeLabel] = useState('');
  const [newCodeMax, setNewCodeMax] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tracking inline drafts per orderId
  const [trackingDrafts, setTrackingDrafts] = useState<
    Record<string, { carrier: string; code: string }>
  >({});

  // Settings local form
  const [brandName, setBrandName] = useState(state.settings.brandName);
  const [brandSubtitle, setBrandSubtitle] = useState(state.settings.brandSubtitle);
  const [tagline, setTagline] = useState(state.settings.tagline);
  const [location, setLocation] = useState(state.settings.location);
  const [pickupPoints, setPickupPoints] = useState(state.settings.pickupPoints);
  const [instagramHandle, setInstagramHandle] = useState(state.settings.instagramHandle);
  const [tiktokHandle, setTiktokHandle] = useState(state.settings.tiktokHandle);
  const [whatsappNumber, setWhatsappNumber] = useState(state.settings.whatsappNumber);
  const [bcvRate, setBcvRate] = useState(String(state.settings.bcvRate));
  const [bcvAutoSync, setBcvAutoSync] = useState(state.settings.bcvAutoSync !== false);
  const [showBsReference, setShowBsReference] = useState(state.settings.showBsReference);
  const [welcomeNote, setWelcomeNote] = useState(state.settings.welcomeNote);

  const stats = useMemo(() => {
    const totalProducts = state.products.length;
    const totalVariants = state.products.reduce((s, p) => s + p.variants.length, 0);
    const totalUnits = state.products.reduce(
      (s, p) => s + p.variants.reduce((vs, v) => vs + v.stock, 0),
      0
    );
    const lowStock = state.products.reduce(
      (s, p) => s + p.variants.filter((v) => v.stock > 0 && v.stock <= 2).length,
      0
    );
    const pendingClients = state.clients.filter((c) => c.status === 'pending').length;
    const pendingOrders = state.orders.filter((o) => o.status === 'sent_whatsapp').length;
    return {
      totalProducts,
      totalVariants,
      totalUnits,
      lowStock,
      pendingClients,
      pendingOrders,
    };
  }, [state.products, state.clients, state.orders]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.products.filter((p) => {
      if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.variants.some((v) => v.name.toLowerCase().includes(q))
      );
    });
  }, [state.products, searchQuery, categoryFilter]);

  if (!isAdminAuthenticated) {
    return <AdminLoginGate />;
  }

  const origin = window.location.origin;
  const primaryInviteCode = state.inviteCodes.find((c) => c.active)?.code || 'VALEN2026';
  const clientStoreUrl =
    state.settings.accessMode === 'simple_pin'
      ? `${origin}/?codigo=${encodeURIComponent(primaryInviteCode)}`
      : `${origin}/`;

  const copyText = async (text: string, key: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify(message);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      notify('No se pudo copiar automáticamente.', 'error');
    }
  };

  const handleCreateCode = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createInviteCode(
      newCode,
      newCodeLabel,
      newCodeMax ? Number(newCodeMax) : undefined
    );
    if (!res.ok) {
      notify(res.error ?? 'Error al crear código.', 'error');
      return;
    }
    setNewCode('');
    setNewCodeLabel('');
    setNewCodeMax('');
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      brandName: brandName.trim() || 'Valen Shop',
      brandSubtitle: brandSubtitle.trim(),
      tagline: tagline.trim(),
      location: location.trim(),
      pickupPoints: pickupPoints.trim(),
      instagramHandle: instagramHandle.trim(),
      tiktokHandle: tiktokHandle.trim(),
      whatsappNumber: sanitizeWhatsappNumber(whatsappNumber),
      bcvRate: Math.max(0, Number(bcvRate) || 0),
      bcvAutoSync,
      showBsReference,
      welcomeNote: welcomeNote.trim(),
    });
  };

  const handleUploadBrandImage = async (field: 'logoUrl' | 'heroImageUrl', file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, field === 'logoUrl' ? 400 : 1280, 0.85);
      updateSettings({ [field]: dataUrl });
    } catch {
      notify('No se pudo procesar la imagen.', 'error');
    }
  };

  const handleExportBackup = () => {
    const json = exportStoreJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `valenshop-catalogo-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Respaldo JSON descargado.');
  };

  const handleImportBackup = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const res = importStoreJson(text);
    if (!res.ok) notify(res.error ?? 'Error al importar.', 'error');
  };

  return (
    <div className="min-h-screen bg-[#FFF8FA] flex flex-col">
      {/* Admin Top Header */}
      <header className="sticky top-0 z-30 bg-[#23191E] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark settings={state.settings} size="sm" inverted showSubtitle={false} />
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F9B9D0] whitespace-nowrap">
              Panel Admin · /admin
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Abrir tienda</span>
              <span className="sm:hidden">Tienda</span>
            </a>
            <button
              type="button"
              onClick={logoutAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full hover:bg-white/10 text-xs text-[#E4C7D2] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto">
          {[
            { id: 'catalog' as AdminTab, label: 'Catálogo', icon: Package, badge: stats.totalProducts },
            { id: 'access' as AdminTab, label: 'Enlace y Acceso', icon: Users },
            { id: 'orders' as AdminTab, label: 'Pedidos & Guías', icon: ShoppingBag, badge: stats.pendingOrders || undefined },
            { id: 'settings' as AdminTab, label: 'Configuración', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#F5A3BE] text-white'
                    : 'border-transparent text-[#BEA5B0] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-[#F5A3BE] text-[#23191E]' : 'bg-white/15 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* Shareable Client Link Banner */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#F2DCE4] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C84B78]">
              Enlace para compartir en tu bio de Instagram, TikTok o WhatsApp
            </div>
            <div className="text-sm text-[#23191E] font-mono break-all bg-[#FFF8FA] px-3 py-1.5 rounded-lg border border-[#F2DCE4]">
              {clientStoreUrl}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                copyText(clientStoreUrl, 'main-link', 'Enlace privado de clientas copiado.')
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] text-white text-xs font-semibold cursor-pointer"
            >
              {copiedKey === 'main-link' ? (
                <Check className="w-3.5 h-3.5 text-white" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copiar enlace
            </button>
            <a
              href={buildWhatsappInviteShareUrl(clientStoreUrl, primaryInviteCode, state.settings)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F8A5B] text-white text-xs font-semibold hover:bg-[#18724B]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Compartir por WhatsApp
            </a>
          </div>
        </div>

        {/* TAB 1: CATALOG */}
        {activeTab === 'catalog' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Productos cargados', value: stats.totalProducts },
                { label: 'Presentaciones / Variantes', value: stats.totalVariants },
                { label: 'Piezas en inventario', value: stats.totalUnits },
                { label: 'Variantes por agotarse', value: stats.lowStock, highlight: stats.lowStock > 0 },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white rounded-2xl border border-[#F2DCE4] p-4 sm:p-5"
                >
                  <div className="text-xs text-[#76626B]">{kpi.label}</div>
                  <div
                    className={`text-3xl font-editorial font-bold mt-1 ${
                      kpi.highlight ? 'text-amber-700' : 'text-[#23191E]'
                    }`}
                  >
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-[#A48A96] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar producto o variante..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-white border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
                >
                  <option value="Todas">Todas las categorías</option>
                  {state.settings.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTelegramImportOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#EFE0E6] hover:border-sky-400 text-[#1F151A] text-xs font-semibold shadow-2xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-sky-600" />
                  Importar Telegram
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setEditorOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] text-white text-sm font-semibold shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Subir nuevo producto
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {filteredProducts.map((product) => {
                const totalStock = product.variants.reduce((s, v) => s + v.stock, 0);
                return (
                  <div
                    key={product.id}
                    className={`bg-white rounded-2xl border p-4 sm:p-5 transition-all ${
                      product.active ? 'border-[#F2DCE4]' : 'border-dashed border-[#DFC7D0] opacity-75'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row gap-4">
                      <div className="w-24 h-24 rounded-2xl overflow-hidden bg-[#FDEEF3] shrink-0 border border-[#F2DCE4]">
                        {product.images[0] ? (
                          <img
                            src={product.images[0]}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                        ) : product.videos?.[0] ? (
                          <video
                            src={product.videos[0]}
                            muted
                            loop
                            autoPlay
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[#A8919B]">
                            Sin foto
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FDEEF3] text-[#BA426C]">
                                {product.category}
                              </span>
                              {!product.active && (
                                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-200 text-stone-700">
                                  Oculto
                                </span>
                              )}
                              <span className="text-xs font-bold text-[#23191E]">
                                Base: {formatUsd(product.basePrice)} BCV
                              </span>
                              <span className="text-xs text-[#76626B]">
                                · Stock total: <strong>{totalStock}</strong>
                              </span>
                            </div>
                            <h3 className="text-xl font-editorial font-bold text-[#23191E] mt-1">
                              {product.name}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleProductActive(product.id)}
                              className="p-2 rounded-xl border border-[#F2DCE4] hover:bg-[#FDEEF3] text-[#6A545E] cursor-pointer"
                              title={product.active ? 'Ocultar en tienda' : 'Publicar en tienda'}
                            >
                              {product.active ? (
                                <Eye className="w-4 h-4" />
                              ) : (
                                <EyeOff className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(product);
                                setEditorOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#F2DCE4] hover:border-[#D95B87] text-xs font-semibold cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar "${product.name}" del catálogo?`)) {
                                  deleteProduct(product.id);
                                }
                              }}
                              className="p-2 rounded-xl border border-[#F2DCE4] hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-[#A8919B] cursor-pointer"
                              title="Eliminar"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {product.variants.map((variant) => (
                            <div
                              key={variant.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {variant.colorHex && (
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                                    style={{ backgroundColor: variant.colorHex }}
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-[#23191E] truncate">
                                    {variant.name}
                                  </div>
                                  <div className="text-[10px] text-[#76626B]">
                                    {formatUsd(variant.price ?? product.basePrice)} BCV
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => adjustVariantStock(product.id, variant.id, -1)}
                                  className="w-6 h-6 rounded-md bg-white border border-[#F2DCE4] text-xs font-bold hover:bg-[#D95B87] hover:text-white cursor-pointer"
                                >
                                  −
                                </button>
                                <span
                                  className={`w-7 text-center text-xs font-bold ${
                                    variant.stock === 0
                                      ? 'text-rose-600'
                                      : variant.stock <= 2
                                      ? 'text-amber-700'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {variant.stock}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustVariantStock(product.id, variant.id, 1)}
                                  className="w-6 h-6 rounded-md bg-white border border-[#F2DCE4] text-xs font-bold hover:bg-[#D95B87] hover:text-white cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ACCESS & DIRECT LINK */}
        {activeTab === 'access' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white rounded-2xl border border-[#F2DCE4] p-5 space-y-3.5">
                <h3 className="text-xl font-editorial font-bold">¿Cómo entran tus clientes?</h3>
                <div className="space-y-2">
                  {[
                    {
                      mode: 'direct_catalog' as AccessMode,
                      title: 'Catálogo directo sin registro (Recomendado)',
                      desc: 'Cualquier persona toca tu enlace y ve el catálogo al instante sin crear usuario ni contraseña. Ideal para tu bio de Instagram y TikTok.',
                    },
                    {
                      mode: 'simple_pin' as AccessMode,
                      title: 'Con clave rápida de 1 paso (Sin crear cuenta)',
                      desc: 'Solo piden una palabra clave sencilla (ej. VALEN2026) o entran automático si abren tu enlace con código.',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => updateSettings({ accessMode: opt.mode })}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                        state.settings.accessMode === opt.mode
                          ? 'bg-[#FDEEF3] border-[#D95B87]'
                          : 'bg-[#FFF8FA] border-[#F2DCE4] hover:border-[#F5A3BE]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#23191E]">{opt.title}</div>
                      <div className="text-xs text-[#76626B] mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#F2DCE4] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#D95B87]" />
                  <h3 className="text-xl font-editorial font-bold">
                    Claves rápidas (si activas modo privado)
                  </h3>
                </div>

                <form onSubmit={handleCreateCode} className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                      placeholder="Ej. TIKTOK-VIP"
                      className="px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-xs font-mono uppercase focus:outline-none focus:border-[#D95B87]"
                    />
                    <input
                      type="number"
                      min="1"
                      value={newCodeMax}
                      onChange={(e) => setNewCodeMax(e.target.value)}
                      placeholder="Límite usos (opc.)"
                      className="px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-xs focus:outline-none focus:border-[#D95B87]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCodeLabel}
                      onChange={(e) => setNewCodeLabel(e.target.value)}
                      placeholder="Etiqueta (ej. Clientas Mayoristas)"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-xs focus:outline-none focus:border-[#D95B87]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#D95B87] text-white text-xs font-semibold hover:bg-[#BA426C] cursor-pointer"
                    >
                      Crear
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5 pt-2">
                  {state.inviteCodes.map((inv) => {
                    const link = `${origin}/?codigo=${encodeURIComponent(inv.code)}`;
                    return (
                      <div
                        key={inv.id}
                        className="p-3.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-bold text-sm text-[#23191E]">
                              {inv.code}
                            </span>
                            <span className="text-xs text-[#76626B] ml-2">{inv.label}</span>
                          </div>
                          <span className="text-[11px] text-[#76626B]">
                            Usos: {inv.usedCount}
                            {inv.maxUses ? `/${inv.maxUses}` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(link, inv.id, `Enlace con código ${inv.code} copiado.`)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#F2DCE4] text-[11px] font-semibold hover:border-[#D95B87] cursor-pointer"
                          >
                            {copiedKey === inv.id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Copiar enlace
                          </button>
                          <a
                            href={buildWhatsappInviteShareUrl(link, inv.code, state.settings)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold"
                          >
                            <MessageCircle className="w-3 h-3" /> Enviar
                          </a>
                          <button
                            type="button"
                            onClick={() => toggleInviteCode(inv.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              inv.active
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {inv.active ? 'Activo' : 'Pausado'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteInviteCode(inv.id)}
                            className="ml-auto text-[#A8919B] hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#F2DCE4] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-editorial font-bold">Clientas y usuarios registrados</h3>
                  <p className="text-xs text-[#76626B]">
                    Aprueba, pausa o gestiona quién puede comprar en tu catálogo.
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#FDEEF3] text-[#BA426C]">
                  {state.clients.length} usuarios
                </span>
              </div>

              <div className="space-y-3">
                {state.clients.map((client) => (
                  <div
                    key={client.id}
                    className="p-4 rounded-2xl bg-[#FFF8FA] border border-[#F2DCE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#23191E]">{client.name}</span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            client.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : client.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {client.status === 'active'
                            ? 'Activo'
                            : client.status === 'pending'
                            ? 'Pendiente'
                            : 'Pausado'}
                        </span>
                        {client.inviteCodeUsed && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-[#F2DCE4] text-[#76626B]">
                            {client.inviteCodeUsed}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#76626B]">
                        {client.email} {client.phone ? `· ${client.phone}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {client.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => updateClientStatus(client.id, 'active')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1F8A5B] text-white text-xs font-semibold hover:bg-[#18724B] cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Aprobar
                        </button>
                      )}
                      {client.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => updateClientStatus(client.id, 'blocked')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#F2DCE4] text-[#6A545E] hover:border-rose-300 hover:text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" /> Pausar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`¿Eliminar a ${client.name}?`)) {
                            deleteClient(client.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-[#A8919B] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ORDERS & MRW/ZOOM TRACKING */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-editorial font-bold">
                  Pedidos WhatsApp &amp; Guías MRW / Zoom
                </h2>
                <p className="text-xs text-[#76626B]">
                  Confirma pagos, descuenta stock en 1 clic y carga el número de guía para que el
                  cliente lo vea al instante en &quot;Mis pedidos&quot;.
                </p>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-white border border-[#F2DCE4]">
                {state.orders.length} pedidos
              </span>
            </div>

            {state.orders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#F2DCE4] p-12 text-center text-sm text-[#76626B]">
                Todavía no hay pedidos registrados.
              </div>
            ) : (
              <div className="space-y-4">
                {state.orders.map((order) => {
                  const draft = trackingDrafts[order.id] ?? {
                    carrier: order.trackingCarrier || 'MRW',
                    code: order.trackingCode || '',
                  };
                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-2xl border border-[#F2DCE4] p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#FDEEF3]">
                        <div>
                          <span className="font-bold text-base text-[#23191E]">
                            {order.orderNumber}
                          </span>
                          <span className="text-xs text-[#76626B] ml-2.5">
                            {order.clientName} · {order.clientPhone}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={order.status}
                            onChange={(e) =>
                              updateOrderStatus(order.id, e.target.value as OrderStatus, false)
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-xs font-semibold focus:outline-none"
                          >
                            <option value="sent_whatsapp">Enviado a WhatsApp</option>
                            <option value="confirmed">Pago confirmado</option>
                            <option value="shipped">Enviado con guía</option>
                            <option value="delivered">Entregado</option>
                            <option value="cancelled">Cancelado</option>
                          </select>
                          {!order.stockDeducted && order.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(order.id, 'confirmed', true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#23191E] text-white text-xs font-semibold hover:bg-[#3A2B33] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              Confirmar y descontar stock
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2">
                        {order.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-xs"
                          >
                            <div>
                              <div className="font-semibold text-[#23191E]">{item.productName}</div>
                              <div className="text-[#76626B]">
                                {item.variantName} × {item.quantity}
                              </div>
                            </div>
                            <span className="font-bold">{formatUsd(item.subtotal)}</span>
                          </div>
                        ))}
                      </div>

                      {order.isGift && (
                        <div className="flex items-start gap-2 text-xs text-[#7A2F4E] bg-[#FDEEF3]/70 p-3 rounded-xl border border-[#F3CEDD]">
                          <Gift className="w-4 h-4 text-[#D95B87] shrink-0 mt-0.5" />
                          <span>
                            <strong>Es para regalo</strong>
                            {order.giftMessage ? ` · Dedicatoria: "${order.giftMessage}"` : ''}
                          </span>
                        </div>
                      )}

                      {/* Tracking Guide Box (MRW / Zoom / Delivery) */}
                      <div className="p-3.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BA426C] shrink-0">
                          <Truck className="w-4 h-4" />
                          Guía de envío:
                        </div>
                        <select
                          value={draft.carrier}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...draft, carrier: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#F2DCE4] text-xs font-semibold"
                        >
                          <option value="MRW">MRW</option>
                          <option value="Zoom">Zoom</option>
                          <option value="Delivery Barquisimeto">Delivery Bqto</option>
                          <option value="Entrega Personal">Entrega Personal</option>
                        </select>
                        <input
                          type="text"
                          value={draft.code}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({
                              ...prev,
                              [order.id]: { ...draft, code: e.target.value },
                            }))
                          }
                          placeholder="Ej. MRW-8849201"
                          className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-[#F2DCE4] text-xs font-mono focus:outline-none focus:border-[#D95B87]"
                        />
                        <button
                          type="button"
                          onClick={() => updateOrderTracking(order.id, draft.carrier, draft.code)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#D95B87] hover:bg-[#BA426C] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Guardar guía
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#76626B]">
                        <div>
                          <span>🛵 {order.deliveryMethod}</span>
                          <span className="mx-2">•</span>
                          <span>💳 {order.paymentPreference}</span>
                          {order.notes && (
                            <span className="block mt-1 text-[#23191E]">📝 {order.notes}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {order.stockDeducted && (
                            <span className="text-[11px] text-emerald-700 font-semibold">
                              ✓ Stock descontado
                            </span>
                          )}
                          <span className="text-base font-bold text-[#23191E]">
                            Total: {formatUsd(order.totalUsd)} BCV
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 bg-white rounded-2xl border border-[#F2DCE4] p-6 space-y-4"
            >
              <h3 className="text-2xl font-editorial font-bold">
                Datos de Valen Shop, Tasa BCV &amp; WhatsApp
              </h3>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Nombre de marca
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Subtítulo / Rubro
                  </label>
                  <input
                    type="text"
                    value={brandSubtitle}
                    onChange={(e) => setBrandSubtitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    WhatsApp Business (58...)
                  </label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="584120487851"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm font-mono"
                  />
                  <span className="text-[10px] text-[#76626B] mt-1 block">
                    Puedes usar 584120487851 o 584120557854 según la línea que prefieras.
                  </span>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E]">
                      Tasa BCV del día (Bs. / USD)
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await refreshBcvRate(false);
                        if (ok) {
                          setBcvRate(String(state.settings.bcvRate));
                        }
                      }}
                      className="text-[11px] font-bold text-[#C84B78] hover:underline cursor-pointer"
                    >
                      Sincronizar BCV ahora
                    </button>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={bcvAutoSync ? String(state.settings.bcvRate) : bcvRate}
                    disabled={bcvAutoSync}
                    onChange={(e) => setBcvRate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm font-bold disabled:opacity-75"
                  />
                  <div className="mt-1.5 space-y-1">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#6A545E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bcvAutoSync}
                        onChange={(e) => setBcvAutoSync(e.target.checked)}
                        className="accent-[#D95B87]"
                      />
                      Automática BCV oficial (9:00 AM y 1:00 PM)
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#6A545E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showBsReference}
                        onChange={(e) => setShowBsReference(e.target.checked)}
                        className="accent-[#D95B87]"
                      />
                      Mostrar referencia aproximada en Bs.
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Instagram
                  </label>
                  <input
                    type="text"
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    TikTok
                  </label>
                  <input
                    type="text"
                    value={tiktokHandle}
                    onChange={(e) => setTiktokHandle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Ubicación y envíos
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Puntos de entrega personal y delivery
                  </label>
                  <input
                    type="text"
                    value={pickupPoints}
                    onChange={(e) => setPickupPoints(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Frase principal (Hero)
                  </label>
                  <textarea
                    rows={2}
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm resize-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                    Mensaje de bienvenida en acceso
                  </label>
                  <textarea
                    rows={2}
                    value={welcomeNote}
                    onChange={(e) => setWelcomeNote(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-sm resize-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] text-white text-sm font-semibold cursor-pointer"
              >
                Guardar configuración
              </button>
            </form>

            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white rounded-2xl border border-[#F2DCE4] p-6 space-y-4">
                <h3 className="text-xl font-editorial font-bold">Logo y Portada</h3>
                <p className="text-xs text-[#76626B]">
                  Sube tu logo circular rosa de Instagram y tu foto de portada principal.
                </p>

                <div className="flex items-center gap-4">
                  <BrandMark settings={state.settings} size="lg" showSubtitle={false} />
                  <label className="px-4 py-2 rounded-xl border border-[#F2DCE4] text-xs font-semibold hover:border-[#D95B87] cursor-pointer">
                    Subir logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleUploadBrandImage('logoUrl', e.target.files?.[0] ?? null)
                      }
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="pt-2 space-y-2">
                  <div className="text-xs font-semibold text-[#6A545E]">Imagen de portada (Hero)</div>
                  {state.settings.heroImageUrl && (
                    <img
                      src={state.settings.heroImageUrl}
                      alt="Portada"
                      className="w-full h-28 object-cover rounded-xl border border-[#F2DCE4]"
                    />
                  )}
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#F2DCE4] text-xs font-semibold hover:border-[#D95B87] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Cambiar foto de portada
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleUploadBrandImage('heroImageUrl', e.target.files?.[0] ?? null)
                      }
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#F2DCE4] p-6 space-y-3">
                <h3 className="text-xl font-editorial font-bold">
                  {firebaseEnabled ? 'Base de datos Firebase (valenshopweb)' : 'Respaldo de catálogo local'}
                </h3>
                <p className="text-xs text-[#76626B]">
                  {firebaseEnabled
                    ? 'Tus cambios se guardan en tiempo real en Cloud Firestore. Usa el botón de abajo una sola vez para subir los productos iniciales a la nube.'
                    : 'Exporta tu catálogo en JSON o restablece los productos de ejemplo de Valen Shop.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {firebaseEnabled && (
                    <button
                      type="button"
                      onClick={() => pushLocalCatalogToFirebase()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Subir catálogo inicial a Firestore (
                      {state.products.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#23191E] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Exportar JSON
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#F2DCE4] text-xs font-semibold hover:border-[#D95B87] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Importar JSON
                    <input
                      type="file"
                      accept="application/json"
                      onChange={(e) => handleImportBackup(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('¿Restablecer los productos y datos demo de Valen Shop?')) {
                        resetDemoData();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restablecer demo
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <ProductEditorModal
        open={editorOpen}
        editingProduct={editingProduct}
        onClose={() => setEditorOpen(false)}
      />
      <TelegramImportModal
        open={telegramImportOpen}
        onClose={() => setTelegramImportOpen(false)}
      />
    </div>
  );
};
