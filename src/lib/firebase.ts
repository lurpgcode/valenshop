import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  collection,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { Order, Product, StoreSettings } from '../types/store';

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim(),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.authDomain
);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  dbInstance = getFirestore(app);
}

export const firebaseAuth = authInstance;
export const firestoreDb = dbInstance;

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (Array.isArray(val)) {
      out[key] = val.map((item) =>
        item && typeof item === 'object' ? stripUndefined(item as Record<string, unknown>) : item
      );
    } else if (val && typeof val === 'object') {
      out[key] = stripUndefined(val as Record<string, unknown>);
    } else {
      out[key] = val;
    }
  }
  return out;
}

export async function verifyAdminUidInFirestore(uid: string): Promise<boolean> {
  if (!firestoreDb) return false;
  try {
    const snap = await getDoc(doc(firestoreDb, 'admins', uid));
    return snap.exists() && snap.data()?.role === 'owner';
  } catch {
    return false;
  }
}

export async function firebaseSignInAdmin(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; uid?: string }> {
  if (!firebaseAuth) {
    return { ok: false, error: 'Firebase Authentication no está configurado.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
    const isOwner = await verifyAdminUidInFirestore(cred.user.uid);
    if (!isOwner) {
      await signOut(firebaseAuth);
      return {
        ok: false,
        error: 'Esta cuenta no está autorizada como administradora en Firestore (colección admins).',
      };
    }
    return { ok: true, uid: cred.user.uid };
  } catch {
    return { ok: false, error: 'Correo o contraseña incorrectos.' };
  }
}

export async function firebaseSignOutAdmin(): Promise<void> {
  if (!firebaseAuth) return;
  await signOut(firebaseAuth);
}

export function subscribeFirebaseAdminAuth(
  callback: (user: User | null, isOwner: boolean) => void
): Unsubscribe {
  if (!firebaseAuth) return () => {};
  return onAuthStateChanged(firebaseAuth, async (user) => {
    if (!user) {
      callback(null, false);
      return;
    }
    const isOwner = await verifyAdminUidInFirestore(user.uid);
    callback(user, isOwner);
  });
}

export function subscribeProductsFromFirestore(
  includeInactive: boolean,
  onProducts: (products: Product[]) => void
): Unsubscribe {
  if (!firestoreDb) return () => {};
  const col = collection(firestoreDb, 'products');
  const q = includeInactive
    ? query(col, orderBy('createdAt', 'desc'))
    : query(col, where('active', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Product[] = snapshot.docs.map((d) => ({
        ...(d.data() as Product),
        id: d.id,
      }));
      list.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      onProducts(list);
    },
    () => {
      // Fallback silently to local state if rules/network deny
    }
  );
}

export function subscribeStoreConfigFromFirestore(
  onConfig: (partial: Partial<StoreSettings>) => void
): Unsubscribe {
  if (!firestoreDb) return () => {};
  return onSnapshot(
    doc(firestoreDb, 'store', 'config'),
    (snap) => {
      if (snap.exists()) {
        onConfig(snap.data() as Partial<StoreSettings>);
      }
    },
    () => {
      // ignore
    }
  );
}

export function subscribeOrdersFromFirestore(onOrders: (orders: Order[]) => void): Unsubscribe {
  if (!firestoreDb) return () => {};
  const q = query(collection(firestoreDb, 'orders'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Order[] = snapshot.docs.map((d) => ({
        ...(d.data() as Order),
        id: d.id,
      }));
      onOrders(list);
    },
    () => {
      // ignore if not authenticated as admin
    }
  );
}

export async function saveProductToFirestore(product: Product): Promise<void> {
  if (!firestoreDb) return;
  const payload = stripUndefined({ ...product });
  delete payload.id;
  await setDoc(doc(firestoreDb, 'products', product.id), payload, { merge: true });
}

export async function deleteProductFromFirestore(productId: string): Promise<void> {
  if (!firestoreDb) return;
  await deleteDoc(doc(firestoreDb, 'products', productId));
}

export async function saveStoreConfigToFirestore(settings: StoreSettings): Promise<void> {
  if (!firestoreDb) return;
  // NEVER write admin credentials into public store/config document!
  const safePublicConfig: Record<string, unknown> = stripUndefined({
    brandName: settings.brandName,
    brandSubtitle: settings.brandSubtitle,
    tagline: settings.tagline,
    location: settings.location,
    pickupPoints: settings.pickupPoints,
    instagramHandle: settings.instagramHandle,
    tiktokHandle: settings.tiktokHandle,
    bcvRate: settings.bcvRate,
    bcvAutoSync: settings.bcvAutoSync,
    bcvLastUpdated: settings.bcvLastUpdated,
    showBsReference: settings.showBsReference,
    logoUrl: settings.logoUrl,
    heroImageUrl: settings.heroImageUrl,
    accessMode: settings.accessMode,
    categories: settings.categories,
    welcomeNote: settings.welcomeNote,
  });
  await setDoc(doc(firestoreDb, 'store', 'config'), safePublicConfig, { merge: true });
}

export async function createOrderInFirestore(order: Order): Promise<void> {
  if (!firestoreDb) return;
  // Matches exact hardened schema in firestore.rules (no client-set tracking fields!)
  const safeOrderPayload = stripUndefined({
    orderNumber: order.orderNumber,
    clientName: order.clientName,
    clientPhone: order.clientPhone,
    items: order.items,
    totalUsd: order.totalUsd,
    totalBsEstimate: order.totalBsEstimate,
    deliveryMethod: order.deliveryMethod,
    paymentPreference: order.paymentPreference,
    isGift: Boolean(order.isGift),
    giftMessage: order.giftMessage,
    notes: order.notes,
    status: 'sent_whatsapp',
    stockDeducted: false,
    createdAt: order.createdAt,
  });
  await setDoc(doc(firestoreDb, 'orders', order.id), safeOrderPayload);
}

export async function updateOrderInFirestore(order: Order): Promise<void> {
  if (!firestoreDb) return;
  const payload = stripUndefined({
    status: order.status,
    stockDeducted: order.stockDeducted,
    trackingCarrier: order.trackingCarrier,
    trackingCode: order.trackingCode,
  });
  await setDoc(doc(firestoreDb, 'orders', order.id), payload, { merge: true });

  // Also publish non-PII tracking lookup doc at orderTracking/{cleanCode}
  const cleanCode = order.orderNumber.replace(/^#/, '').trim().toUpperCase();
  if (cleanCode) {
    const trackingPayload = stripUndefined({
      orderNumber: order.orderNumber,
      status: order.status,
      trackingCarrier: order.trackingCarrier || '',
      trackingCode: order.trackingCode || '',
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(firestoreDb, 'orderTracking', cleanCode), trackingPayload, { merge: true });
  }
}

export async function lookupOrderTrackingInFirestore(orderCodeInput: string): Promise<{
  orderNumber: string;
  status: Order['status'];
  trackingCarrier?: string;
  trackingCode?: string;
  updatedAt?: string;
} | null> {
  if (!firestoreDb) return null;
  const cleanCode = orderCodeInput.replace(/^#/, '').trim().toUpperCase();
  if (!cleanCode) return null;
  try {
    const snap = await getDoc(doc(firestoreDb, 'orderTracking', cleanCode));
    if (!snap.exists()) return null;
    return snap.data() as {
      orderNumber: string;
      status: Order['status'];
      trackingCarrier?: string;
      trackingCode?: string;
      updatedAt?: string;
    };
  } catch {
    return null;
  }
}

export async function seedCatalogToFirestore(
  products: Product[],
  settings: StoreSettings
): Promise<number> {
  if (!firestoreDb) return 0;
  await saveStoreConfigToFirestore(settings);

  // Batch writes (max 450 docs per batch)
  const batch = writeBatch(firestoreDb);
  products.slice(0, 400).forEach((prod) => {
    const payload = stripUndefined({ ...prod });
    delete payload.id;
    batch.set(doc(firestoreDb!, 'products', prod.id), payload, { merge: true });
  });
  await batch.commit();
  return products.length;
}
