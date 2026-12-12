import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  CartItem,
  ClientStatus,
  InviteCode,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  Product,
  StoreSettings,
  StoreState,
} from '../types/store';
import { SEED_STATE } from '../data/seedData';
import {
  SECURITY_CONFIG,
  isSafeMediaUrl,
  resolveVerifiedWhatsappNumber,
} from '../config/securityConfig';
import { fetchOfficialBcvRate, msUntilNextBcvWindow } from '../services/bcvService';
import {
  isFirebaseConfigured,
  firebaseSignInAdmin,
  firebaseSignOutAdmin,
  subscribeFirebaseAdminAuth,
  subscribeProductsFromFirestore,
  subscribeStoreConfigFromFirestore,
  subscribeOrdersFromFirestore,
  saveProductToFirestore,
  deleteProductFromFirestore,
  saveStoreConfigToFirestore,
  createOrderInFirestore,
  updateOrderInFirestore,
  seedCatalogToFirestore,
} from '../lib/firebase';

const STORAGE_KEY = 'valen_shop_vzla_main3_v5';
const PIN_UNLOCK_KEY = 'valen_shop_vzla_pin_unlocked_v3';
const GUEST_PROFILE_KEY = 'valen_shop_vzla_guest_profile_v3';
const MY_ORDERS_KEY = 'valen_shop_vzla_my_orders_v3';
const ADMIN_SESSION_KEY = 'valen_shop_vzla_admin_v1';
const ADMIN_LOCKOUT_KEY = 'valen_shop_vzla_admin_lockout_v1';
const CART_STORAGE_KEY = 'valen_shop_vzla_cart_v3';

interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'error' | 'info';
}

export interface GuestProfile {
  name: string;
  phone: string;
}

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface StoreContextValue {
  state: StoreState;
  isCatalogUnlocked: boolean;
  guestProfile: GuestProfile;
  myOrderIds: string[];
  isAdminAuthenticated: boolean;
  cart: CartItem[];
  toasts: ToastMessage[];
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;

  // Optional simple PIN gate (only used if owner switches accessMode to 'simple_pin')
  unlockWithPin: (code: string) => ActionResult;
  lockCatalogSession: () => void;

  // Admin Auth
  firebaseEnabled: boolean;
  loginAdmin: (email: string, password: string) => Promise<ActionResult>;
  logoutAdmin: () => Promise<void>;
  pushLocalCatalogToFirebase: () => Promise<ActionResult<number>>;

  // Cart
  addToCart: (productId: string, variantId: string, quantity: number) => ActionResult;
  updateCartQuantity: (productId: string, variantId: string, quantity: number) => void;
  removeFromCart: (productId: string, variantId: string) => void;
  clearCart: () => void;
  getCartQuantityForVariant: (productId: string, variantId: string) => number;

  // Orders (no account required!)
  createOrderFromCart: (checkout: {
    clientName: string;
    clientPhone: string;
    deliveryMethod: string;
    paymentPreference: string;
    isGift?: boolean;
    giftMessage?: string;
    notes?: string;
  }) => ActionResult<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus, deductStock?: boolean) => void;
  updateOrderTracking: (orderId: string, carrier: string, code: string) => void;

  // Admin Product CRUD
  saveProduct: (product: Product) => void;
  deleteProduct: (productId: string) => void;
  toggleProductActive: (productId: string) => void;
  adjustVariantStock: (productId: string, variantId: string, delta: number) => void;

  // Admin Invite Codes & Clients
  createInviteCode: (code: string, label: string, maxUses?: number) => ActionResult;
  toggleInviteCode: (id: string) => void;
  deleteInviteCode: (id: string) => void;
  updateClientStatus: (clientId: string, status: ClientStatus) => void;
  deleteClient: (clientId: string) => void;

  // Admin Settings & Data management
  updateSettings: (partial: Partial<StoreSettings>) => void;
  refreshBcvRate: (silent?: boolean) => Promise<boolean>;
  addCategory: (category: string) => void;
  importStoreJson: (jsonText: string) => ActionResult;
  exportStoreJson: () => string;
  resetDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadStoreState(): StoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_STATE;
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    const rawMode = parsed.settings?.accessMode as string | undefined;
    const normalizedMode =
      rawMode === 'simple_pin' || rawMode === 'direct_catalog' ? rawMode : 'direct_catalog';

    return {
      settings: {
        ...SEED_STATE.settings,
        ...(parsed.settings ?? {}),
        // Enforce immutable official contact allowlist even if localStorage was tampered
        whatsappNumber: resolveVerifiedWhatsappNumber(parsed.settings?.whatsappNumber),
        accessMode: normalizedMode,
      },
      products: Array.isArray(parsed.products) ? parsed.products : SEED_STATE.products,
      inviteCodes: Array.isArray(parsed.inviteCodes) ? parsed.inviteCodes : SEED_STATE.inviteCodes,
      clients: Array.isArray(parsed.clients) ? parsed.clients : SEED_STATE.clients,
      orders: Array.isArray(parsed.orders) ? parsed.orders : SEED_STATE.orders,
    };
  } catch {
    return SEED_STATE;
  }
}

function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (!raw) return { name: '', phone: '' };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      phone: typeof parsed?.phone === 'string' ? parsed.phone : '',
    };
  } catch {
    return { name: '', phone: '' };
  }
}

function loadMyOrderIds(): string[] {
  try {
    const raw = localStorage.getItem(MY_ORDERS_KEY);
    if (!raw) return ['ord-demo-1'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : ['ord-demo-1'];
  } catch {
    return ['ord-demo-1'];
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StoreState>(() => loadStoreState());
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(
    () => localStorage.getItem(PIN_UNLOCK_KEY) === 'true'
  );
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(() => loadGuestProfile());
  const [myOrderIds, setMyOrderIds] = useState<string[]>(() => loadMyOrderIds());
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() =>
    isFirebaseConfigured ? false : localStorage.getItem(ADMIN_SESSION_KEY) === 'true'
  );
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistState = useCallback((updater: (prev: StoreState) => StoreState) => {
    setState((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage quota warning handled gracefully
      }
      return next;
    });
  }, []);

  // Firebase Auth listener + Real-time Cloud Firestore subscriptions
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsubAuth = subscribeFirebaseAdminAuth((user, isOwner) => {
      setIsAdminAuthenticated(Boolean(user && isOwner));
    });
    const unsubConfig = subscribeStoreConfigFromFirestore((remoteConfig) => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...remoteConfig,
          whatsappNumber: resolveVerifiedWhatsappNumber(
            remoteConfig.whatsappNumber ?? prev.settings.whatsappNumber
          ),
        },
      }));
    });
    return () => {
      unsubAuth();
      unsubConfig();
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsubProducts = subscribeProductsFromFirestore(isAdminAuthenticated, (remoteProducts) => {
      if (remoteProducts.length === 0) return; // Keep initial local catalog visible until first cloud seed
      setState((prev) => ({
        ...prev,
        products: remoteProducts,
      }));
    });
    const unsubOrders = isAdminAuthenticated
      ? subscribeOrdersFromFirestore((remoteOrders) => {
          setState((prev) => ({
            ...prev,
            orders: remoteOrders,
          }));
        })
      : () => {};

    return () => {
      unsubProducts();
      unsubOrders();
    };
  }, [isAdminAuthenticated]);

  // Cross-tab live sync (/admin -> storefront)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setState(loadStoreState());
      } else if (e.key === CART_STORAGE_KEY) {
        setCart(loadCart());
      } else if (e.key === ADMIN_SESSION_KEY) {
        setIsAdminAuthenticated(e.newValue === 'true');
      } else if (e.key === PIN_UNLOCK_KEY) {
        setPinUnlocked(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const refreshBcvRate = useCallback(
    async (silent = false): Promise<boolean> => {
      const result = await fetchOfficialBcvRate();
      if (!result) {
        if (!silent) notify('No se pudo consultar la tasa BCV en este momento.', 'error');
        return false;
      }
      persistState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          bcvRate: result.rate,
          bcvLastUpdated: result.updatedAt,
        },
      }));
      if (!silent) {
        notify(`Tasa BCV oficial actualizada: Bs. ${result.rate.toFixed(2)}`);
      }
      return true;
    },
    [persistState, notify]
  );

  // Automatic BCV sync on load + scheduled at 9:05 AM & 1:10 PM Venezuela time (UTC-4)
  useEffect(() => {
    if (state.settings.bcvAutoSync === false) return;
    let cancelled = false;
    let nextWindowTimer: number | undefined;

    const runSync = async () => {
      if (cancelled) return;
      await refreshBcvRate(true);
    };

    runSync();

    const scheduleNextWindow = () => {
      const delay = Math.min(msUntilNextBcvWindow(), 60 * 60 * 1000);
      nextWindowTimer = window.setTimeout(async () => {
        await runSync();
        if (!cancelled) scheduleNextWindow();
      }, delay);
    };
    scheduleNextWindow();

    return () => {
      cancelled = true;
      if (nextWindowTimer) window.clearTimeout(nextWindowTimer);
    };
  }, [state.settings.bcvAutoSync, refreshBcvRate]);

  // Auto-sync live products & control metadata published via Telegram Bot
  useEffect(() => {
    let active = true;
    const syncLiveTelegram = async () => {
      try {
        const [liveRes, metaRes] = await Promise.all([
          fetch(`/stock/telegram-live.json?t=${Date.now()}`),
          fetch(`/stock/telegram-sync-meta.json?t=${Date.now()}`).catch(() => null),
        ]);
        if (!liveRes.ok) return;
        const liveItems = (await liveRes.json()) as Product[];
        const meta =
          metaRes && metaRes.ok
            ? ((await metaRes.json()) as {
                hiddenIds?: string[];
                replacedCategories?: string[];
              })
            : {};

        if (!active || !Array.isArray(liveItems)) return;

        const hiddenSet = new Set(meta.hiddenIds ?? []);
        const replacedCats = new Set(meta.replacedCategories ?? []);

        setState((prev) => {
          const liveIds = new Set(liveItems.map((l) => l.id));
          const keptExisting = prev.products.filter((p) => {
            if (hiddenSet.has(p.id)) return false;
            if (liveIds.has(p.id)) return false;
            if (replacedCats.has(p.category)) return false;
            return true;
          });

          const mergedProducts = [...liveItems, ...keptExisting];
          const nextCategories = [...prev.settings.categories];
          for (const item of liveItems) {
            if (item.category && !nextCategories.includes(item.category)) {
              nextCategories.push(item.category);
            }
          }

          if (
            JSON.stringify(mergedProducts) === JSON.stringify(prev.products) &&
            JSON.stringify(nextCategories) === JSON.stringify(prev.settings.categories)
          ) {
            return prev;
          }

          const next: StoreState = {
            ...prev,
            settings: { ...prev.settings, categories: nextCategories },
            products: mergedProducts,
          };
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      } catch {
        // silent retry on next poll
      }
    };

    syncLiveTelegram();
    const timer = window.setInterval(syncLiveTelegram, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const isCatalogUnlocked = state.settings.accessMode === 'direct_catalog' || pinUnlocked;

  const unlockWithPin = useCallback(
    (code: string): ActionResult => {
      const clean = code.trim().toUpperCase();
      const matched = state.inviteCodes.find(
        (inv) => inv.code.toUpperCase() === clean && inv.active
      );
      if (!matched) {
        return {
          ok: false,
          error: 'Ese código no es válido. Pídenos la clave por WhatsApp 💕',
        };
      }
      if (matched.maxUses && matched.usedCount >= matched.maxUses) {
        return { ok: false, error: 'Este código ya alcanzó su límite de usos.' };
      }

      persistState((prev) => ({
        ...prev,
        inviteCodes: prev.inviteCodes.map((inv) =>
          inv.id === matched.id ? { ...inv, usedCount: inv.usedCount + 1 } : inv
        ),
      }));
      localStorage.setItem(PIN_UNLOCK_KEY, 'true');
      setPinUnlocked(true);
      notify(`¡Bienvenida al catálogo de ${state.settings.brandName}! 🌷`);
      return { ok: true };
    },
    [state.inviteCodes, state.settings.brandName, persistState, notify]
  );

  const lockCatalogSession = useCallback(() => {
    localStorage.removeItem(PIN_UNLOCK_KEY);
    setPinUnlocked(false);
  }, []);

  // Admin Auth (Firebase Auth server-side hashed passwords when configured, local lockout fallback)
  const loginAdmin = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      if (isFirebaseConfigured) {
        const res = await firebaseSignInAdmin(email, password);
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'Acceso denegado.' };
        }
        setIsAdminAuthenticated(true);
        notify(`Bienvenida al Panel de ${state.settings.brandName} (Firebase) 💗`);
        return { ok: true };
      }

      try {
        const rawLock = localStorage.getItem(ADMIN_LOCKOUT_KEY);
        const lockState = rawLock
          ? (JSON.parse(rawLock) as { attempts: number; lockedUntil: number })
          : { attempts: 0, lockedUntil: 0 };

        if (lockState.lockedUntil > Date.now()) {
          const mins = Math.ceil((lockState.lockedUntil - Date.now()) / 60000);
          return {
            ok: false,
            error: `Demasiados intentos fallidos. Intenta de nuevo en ${mins} minuto(s).`,
          };
        }

        if (
          email.trim().toLowerCase() === state.settings.adminEmail.toLowerCase() &&
          password === state.settings.adminPassword
        ) {
          localStorage.removeItem(ADMIN_LOCKOUT_KEY);
          localStorage.setItem(ADMIN_SESSION_KEY, 'true');
          setIsAdminAuthenticated(true);
          notify(`Bienvenida al Panel de ${state.settings.brandName} 💗`);
          return { ok: true };
        }

        const nextAttempts = lockState.attempts + 1;
        const lockedUntil =
          nextAttempts >= SECURITY_CONFIG.maxAdminLoginAttempts
            ? Date.now() + SECURITY_CONFIG.adminLockoutMs
            : 0;
        localStorage.setItem(
          ADMIN_LOCKOUT_KEY,
          JSON.stringify({ attempts: lockedUntil ? 0 : nextAttempts, lockedUntil })
        );
        return {
          ok: false,
          error: lockedUntil
            ? 'Acceso bloqueado temporalmente por 5 minutos tras varios intentos fallidos.'
            : 'Credenciales de administradora incorrectas.',
        };
      } catch {
        return { ok: false, error: 'Credenciales de administradora incorrectas.' };
      }
    },
    [state.settings.adminEmail, state.settings.adminPassword, state.settings.brandName, notify]
  );

  const logoutAdmin = useCallback(async () => {
    if (isFirebaseConfigured) {
      await firebaseSignOutAdmin();
    }
    localStorage.removeItem(ADMIN_SESSION_KEY);
    setIsAdminAuthenticated(false);
    notify('Sesión de administración cerrada.', 'info');
  }, [notify]);

  const pushLocalCatalogToFirebase = useCallback(async (): Promise<ActionResult<number>> => {
    if (!isFirebaseConfigured) {
      return { ok: false, error: 'Firebase no está configurado todavía.' };
    }
    try {
      const count = await seedCatalogToFirestore(state.products, state.settings);
      notify(`¡Listo! Se subieron ${count} productos a Cloud Firestore.`);
      return { ok: true, data: count };
    } catch {
      const err = 'No se pudo subir a Firestore. Verifica las reglas y tu UID en la colección admins.';
      notify(err, 'error');
      return { ok: false, error: err };
    }
  }, [state.products, state.settings, notify]);

  // Cart
  const getCartQuantityForVariant = useCallback(
    (productId: string, variantId: string) => {
      return cart.find((i) => i.productId === productId && i.variantId === variantId)?.quantity ?? 0;
    },
    [cart]
  );

  const addToCart = useCallback(
    (productId: string, variantId: string, quantity: number): ActionResult => {
      const product = state.products.find((p) => p.id === productId && p.active);
      const variant = product?.variants.find((v) => v.id === variantId);
      if (!product || !variant) {
        return { ok: false, error: 'Esta presentación ya no está disponible.' };
      }
      const existing = cart.find((i) => i.productId === productId && i.variantId === variantId);
      const nextQty = (existing?.quantity ?? 0) + quantity;
      if (variant.stock <= 0) {
        return { ok: false, error: 'Esta presentación está agotada.' };
      }
      if (nextQty > variant.stock) {
        return {
          ok: false,
          error: `Solo quedan ${variant.stock} unidad(es) disponibles de esta presentación.`,
        };
      }

      setCart((prev) => {
        if (existing) {
          return prev.map((i) =>
            i.productId === productId && i.variantId === variantId ? { ...i, quantity: nextQty } : i
          );
        }
        return [...prev, { productId, variantId, quantity }];
      });

      notify(`Agregado al carrito: ${product.name}`);
      return { ok: true };
    },
    [state.products, cart, notify]
  );

  const updateCartQuantity = useCallback(
    (productId: string, variantId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) =>
          prev.filter((i) => !(i.productId === productId && i.variantId === variantId))
        );
        return;
      }
      const product = state.products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      const maxStock = variant ? variant.stock : quantity;
      const clamped = Math.min(quantity, maxStock);
      setCart((prev) =>
        prev.map((i) =>
          i.productId === productId && i.variantId === variantId ? { ...i, quantity: clamped } : i
        )
      );
    },
    [state.products]
  );

  const removeFromCart = useCallback((productId: string, variantId: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variantId === variantId))
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  // Orders — works directly without creating any user account!
  const createOrderFromCart = useCallback(
    (checkout: {
      clientName: string;
      clientPhone: string;
      deliveryMethod: string;
      paymentPreference: string;
      isGift?: boolean;
      giftMessage?: string;
      notes?: string;
    }): ActionResult<Order> => {
      if (cart.length === 0) {
        return { ok: false, error: 'Tu carrito está vacío.' };
      }
      if (!checkout.clientName.trim() || !checkout.clientPhone.trim()) {
        return { ok: false, error: 'Escribe tu nombre y tu WhatsApp para enviarte el resumen.' };
      }

      const snapshots: OrderItemSnapshot[] = [];
      for (const item of cart) {
        const product = state.products.find((p) => p.id === item.productId);
        const variant = product?.variants.find((v) => v.id === item.variantId);
        if (!product || !variant) continue;
        if (item.quantity > variant.stock) {
          return {
            ok: false,
            error: `El stock de "${product.name} — ${variant.name}" cambió. Solo quedan ${variant.stock} uds.`,
          };
        }
        const unitPrice = variant.price ?? product.basePrice;
        snapshots.push({
          productId: product.id,
          productName: product.name,
          variantId: variant.id,
          variantName: variant.name,
          unitPrice,
          quantity: item.quantity,
          subtotal: unitPrice * item.quantity,
          image: variant.image || product.images[0],
        });
      }

      if (snapshots.length === 0) {
        return { ok: false, error: 'Los productos en tu carrito ya no están disponibles.' };
      }

      const cleanName = checkout.clientName.trim();
      const cleanPhone = checkout.clientPhone.trim();
      const totalUsd = snapshots.reduce((sum, s) => sum + s.subtotal, 0);
      const nextSeq = 1001 + state.orders.length;

      const newOrder: Order = {
        id: `ord-${Date.now()}`,
        orderNumber: `#VALEN-${nextSeq}`,
        clientId: `guest-${cleanPhone.replace(/\D/g, '') || Date.now()}`,
        clientName: cleanName,
        clientEmail: '',
        clientPhone: cleanPhone,
        items: snapshots,
        totalUsd,
        totalBsEstimate:
          state.settings.bcvRate > 0 ? totalUsd * state.settings.bcvRate : undefined,
        deliveryMethod: checkout.deliveryMethod,
        paymentPreference: checkout.paymentPreference,
        isGift: Boolean(checkout.isGift),
        giftMessage: checkout.isGift ? checkout.giftMessage?.trim() || undefined : undefined,
        notes: checkout.notes?.trim() || undefined,
        status: 'sent_whatsapp',
        stockDeducted: false,
        createdAt: new Date().toISOString(),
      };

      // Remember guest's name/phone on this device for convenience next time
      const nextProfile = { name: cleanName, phone: cleanPhone };
      setGuestProfile(nextProfile);
      try {
        localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(nextProfile));
      } catch {
        // ignore
      }

      setMyOrderIds((prev) => {
        const nextIds = [newOrder.id, ...prev.filter((id) => id !== newOrder.id)];
        try {
          localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(nextIds));
        } catch {
          // ignore
        }
        return nextIds;
      });

      persistState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
      }));
      if (isFirebaseConfigured) {
        createOrderInFirestore(newOrder).catch(() => {
          // Local order already preserved
        });
      }
      setCart([]);
      notify(`Pedido ${newOrder.orderNumber} listo. Abriendo WhatsApp Business...`);
      return { ok: true, data: newOrder };
    },
    [cart, state.products, state.orders.length, state.settings.bcvRate, persistState, notify]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus, deductStock = false) => {
      persistState((prev) => {
        const order = prev.orders.find((o) => o.id === orderId);
        if (!order) return prev;

        const shouldDeduct = deductStock && !order.stockDeducted;
        const nextProducts = shouldDeduct
          ? prev.products.map((prod) => {
              const matchingItems = order.items.filter((i) => i.productId === prod.id);
              if (matchingItems.length === 0) return prod;
              const updatedProd = {
                ...prod,
                variants: prod.variants.map((v) => {
                  const ordered = matchingItems.find((i) => i.variantId === v.id);
                  if (!ordered) return v;
                  return { ...v, stock: Math.max(0, v.stock - ordered.quantity) };
                }),
              };
              if (isFirebaseConfigured) saveProductToFirestore(updatedProd).catch(() => {});
              return updatedProd;
            })
          : prev.products;

        const updatedOrder = { ...order, status, stockDeducted: order.stockDeducted || shouldDeduct };
        if (isFirebaseConfigured) updateOrderInFirestore(updatedOrder).catch(() => {});

        return {
          ...prev,
          products: nextProducts,
          orders: prev.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
        };
      });
      notify(
        deductStock
          ? 'Pedido confirmado y stock descontado automáticamente.'
          : 'Estado del pedido actualizado.'
      );
    },
    [persistState, notify]
  );

  const updateOrderTracking = useCallback(
    (orderId: string, carrier: string, code: string) => {
      persistState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => {
          if (o.id !== orderId) return o;
          const updated = {
            ...o,
            trackingCarrier: carrier.trim() || undefined,
            trackingCode: code.trim() || undefined,
            status: code.trim() ? ('shipped' as OrderStatus) : o.status,
          };
          if (isFirebaseConfigured) updateOrderInFirestore(updated).catch(() => {});
          return updated;
        }),
      }));
      notify('Guía de envío guardada y visible para el cliente.');
    },
    [persistState, notify]
  );

  // Admin Product CRUD
  const saveProduct = useCallback(
    (product: Product) => {
      persistState((prev) => {
        const exists = prev.products.some((p) => p.id === product.id);
        const categories = prev.settings.categories.includes(product.category)
          ? prev.settings.categories
          : [...prev.settings.categories, product.category];
        const nextSettings = { ...prev.settings, categories };
        if (isFirebaseConfigured) {
          saveProductToFirestore(product).catch(() => {});
          saveStoreConfigToFirestore(nextSettings).catch(() => {});
        }
        return {
          ...prev,
          settings: nextSettings,
          products: exists
            ? prev.products.map((p) => (p.id === product.id ? product : p))
            : [product, ...prev.products],
        };
      });
      notify(`Producto "${product.name}" guardado en el catálogo.`);
    },
    [persistState, notify]
  );

  const deleteProduct = useCallback(
    (productId: string) => {
      persistState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
      if (isFirebaseConfigured) deleteProductFromFirestore(productId).catch(() => {});
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      notify('Producto eliminado del catálogo.', 'info');
    },
    [persistState, notify]
  );

  const toggleProductActive = useCallback(
    (productId: string) => {
      persistState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== productId) return p;
          const updated = { ...p, active: !p.active };
          if (isFirebaseConfigured) saveProductToFirestore(updated).catch(() => {});
          return updated;
        }),
      }));
    },
    [persistState]
  );

  const adjustVariantStock = useCallback(
    (productId: string, variantId: string, delta: number) => {
      persistState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== productId) return p;
          const updated = {
            ...p,
            variants: p.variants.map((v) =>
              v.id === variantId ? { ...v, stock: Math.max(0, v.stock + delta) } : v
            ),
          };
          if (isFirebaseConfigured) saveProductToFirestore(updated).catch(() => {});
          return updated;
        }),
      }));
    },
    [persistState]
  );

  // Admin Invite Codes & Clients
  const createInviteCode = useCallback(
    (code: string, label: string, maxUses?: number): ActionResult => {
      const clean = code.trim().toUpperCase().replace(/\s+/g, '-');
      if (clean.length < 3) {
        return { ok: false, error: 'El código debe tener al menos 3 caracteres.' };
      }
      if (state.inviteCodes.some((inv) => inv.code.toUpperCase() === clean)) {
        return { ok: false, error: 'Ya existe un código con ese nombre.' };
      }
      const nextCode: InviteCode = {
        id: `inv-${Date.now()}`,
        code: clean,
        label: label.trim() || 'Clave rápida',
        active: true,
        maxUses: maxUses && maxUses > 0 ? maxUses : undefined,
        usedCount: 0,
        createdAt: new Date().toISOString(),
      };
      persistState((prev) => ({
        ...prev,
        inviteCodes: [nextCode, ...prev.inviteCodes],
      }));
      notify(`Código ${clean} creado.`);
      return { ok: true };
    },
    [state.inviteCodes, persistState, notify]
  );

  const toggleInviteCode = useCallback(
    (id: string) => {
      persistState((prev) => ({
        ...prev,
        inviteCodes: prev.inviteCodes.map((inv) =>
          inv.id === id ? { ...inv, active: !inv.active } : inv
        ),
      }));
    },
    [persistState]
  );

  const deleteInviteCode = useCallback(
    (id: string) => {
      persistState((prev) => ({
        ...prev,
        inviteCodes: prev.inviteCodes.filter((inv) => inv.id !== id),
      }));
      notify('Código eliminado.', 'info');
    },
    [persistState, notify]
  );

  const updateClientStatus = useCallback(
    (clientId: string, status: ClientStatus) => {
      persistState((prev) => ({
        ...prev,
        clients: prev.clients.map((c) => (c.id === clientId ? { ...c, status } : c)),
      }));
      notify('Estado actualizado.');
    },
    [persistState, notify]
  );

  const deleteClient = useCallback(
    (clientId: string) => {
      persistState((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.id !== clientId),
      }));
      notify('Registro eliminado.', 'info');
    },
    [persistState, notify]
  );

  const updateSettings = useCallback(
    (partial: Partial<StoreSettings>) => {
      persistState((prev) => {
        const sanitizedPartial = { ...partial };
        if (sanitizedPartial.whatsappNumber !== undefined) {
          sanitizedPartial.whatsappNumber = resolveVerifiedWhatsappNumber(
            sanitizedPartial.whatsappNumber
          );
        }
        if (sanitizedPartial.logoUrl && !isSafeMediaUrl(sanitizedPartial.logoUrl)) {
          delete sanitizedPartial.logoUrl;
        }
        if (sanitizedPartial.heroImageUrl && !isSafeMediaUrl(sanitizedPartial.heroImageUrl)) {
          delete sanitizedPartial.heroImageUrl;
        }
        const nextSettings = { ...prev.settings, ...sanitizedPartial };
        if (isFirebaseConfigured) saveStoreConfigToFirestore(nextSettings).catch(() => {});
        return {
          ...prev,
          settings: nextSettings,
        };
      });
      notify('Configuración guardada.');
    },
    [persistState, notify]
  );

  const addCategory = useCallback(
    (category: string) => {
      const clean = category.trim();
      if (!clean) return;
      persistState((prev) => {
        if (prev.settings.categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
          return prev;
        }
        return {
          ...prev,
          settings: {
            ...prev.settings,
            categories: [...prev.settings.categories, clean],
          },
        };
      });
      notify(`Categoría "${clean}" agregada.`);
    },
    [persistState, notify]
  );

  const exportStoreJson = useCallback(() => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const importStoreJson = useCallback(
    (jsonText: string): ActionResult => {
      try {
        const parsed = JSON.parse(jsonText) as StoreState;
        if (!parsed.settings || !Array.isArray(parsed.products)) {
          return { ok: false, error: 'El archivo JSON no tiene el formato de Valen Shop.' };
        }
        // Prevent imported backups from hijacking official WhatsApp, admin creds, or injecting unsafe URLs
        persistState((prev) => ({
          ...parsed,
          settings: {
            ...parsed.settings,
            whatsappNumber: resolveVerifiedWhatsappNumber(parsed.settings.whatsappNumber),
            adminEmail: prev.settings.adminEmail,
            adminPassword: prev.settings.adminPassword,
          },
          products: parsed.products.map((prod) => ({
            ...prod,
            images: Array.isArray(prod.images) ? prod.images.filter(isSafeMediaUrl) : [],
          })),
        }));
        notify('Respaldo importado y validado con seguridad.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'No se pudo leer el archivo JSON.' };
      }
    },
    [persistState, notify]
  );

  const resetDemoData = useCallback(() => {
    persistState(() => SEED_STATE);
    setCart([]);
    notify('Datos de demostración restablecidos.', 'info');
  }, [persistState, notify]);

  return (
    <StoreContext.Provider
      value={{
        state,
        isCatalogUnlocked,
        guestProfile,
        myOrderIds,
        isAdminAuthenticated,
        cart,
        toasts,
        notify,
        dismissToast,
        unlockWithPin,
        lockCatalogSession,
        firebaseEnabled: isFirebaseConfigured,
        loginAdmin,
        logoutAdmin,
        pushLocalCatalogToFirebase,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        getCartQuantityForVariant,
        createOrderFromCart,
        updateOrderStatus,
        updateOrderTracking,
        saveProduct,
        deleteProduct,
        toggleProductActive,
        adjustVariantStock,
        createInviteCode,
        toggleInviteCode,
        deleteInviteCode,
        updateClientStatus,
        deleteClient,
        updateSettings,
        refreshBcvRate,
        addCategory,
        importStoreJson,
        exportStoreJson,
        resetDemoData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
