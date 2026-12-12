export type AccessMode = 'direct_catalog' | 'simple_pin';

export type ClientStatus = 'active' | 'pending' | 'blocked';

export type OrderStatus = 'sent_whatsapp' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export interface ProductVariant {
  id: string;
  name: string; // e.g. "Dorado · Tulipán Rosa (5 pzas)"
  size?: string; // e.g. "Acero inoxidable · Caja + bolsa"
  colorHex?: string;
  price?: number; // Optional override price in USD (BCV)
  stock: number;
  image?: string;
  video?: string;
  sku?: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  basePrice: number; // USD a tasa BCV
  wholesalePrice?: number; // Precio al mayor opcional (USD)
  images: string[];
  videos?: string[];
  variants: ProductVariant[];
  badge?: string; // e.g. "Viral TikTok 🌷", "Más vendido", "Mayor $26"
  featured?: boolean;
  active: boolean;
  sourceChannel?: string; // e.g. "@bolsosvalen"
  createdAt: string;
}

export interface InviteCode {
  id: string;
  code: string;
  label: string;
  active: boolean;
  maxUses?: number;
  usedCount: number;
  createdAt: string;
}

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  status: ClientStatus;
  inviteCodeUsed?: string;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface OrderItemSnapshot {
  productId: string;
  productName: string;
  variantId: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  image?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  items: OrderItemSnapshot[];
  totalUsd: number;
  totalBsEstimate?: number;
  deliveryMethod: string;
  paymentPreference: string;
  isGift?: boolean;
  giftMessage?: string;
  notes?: string;
  status: OrderStatus;
  trackingCarrier?: string; // e.g. "MRW", "Zoom", "Delivery Barquisimeto"
  trackingCode?: string; // e.g. "MRW-8849201"
  stockDeducted: boolean;
  createdAt: string;
}

export interface StoreSettings {
  brandName: string;
  brandSubtitle: string;
  tagline: string;
  location: string;
  pickupPoints: string;
  instagramHandle: string;
  tiktokHandle: string;
  whatsappNumber: string;
  bcvRate: number; // Tasa oficial BCV (Bs. / USD)
  bcvAutoSync?: boolean; // Actualización automática con BCV (9:00 AM y 1:00 PM VET)
  bcvLastUpdated?: string;
  showBsReference: boolean;
  logoUrl?: string;
  heroImageUrl?: string;
  accessMode: AccessMode;
  adminEmail: string;
  adminPassword: string;
  categories: string[];
  welcomeNote: string;
}

export interface StoreState {
  settings: StoreSettings;
  products: Product[];
  inviteCodes: InviteCode[];
  clients: ClientUser[];
  orders: Order[];
}
