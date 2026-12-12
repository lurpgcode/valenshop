import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

/**
 * Vercel Serverless Webhook: /api/telegram-webhook
 * Sincroniza 24/7 los canales de Telegram (Pandora, Bolsos, Accesorios de Caballero)
 * directo hacia Cloud Firestore (proyecto valenshopweb) sin necesidad de PC encendida.
 *
 * Seguridad:
 * - Verifica obligatoriamente el header X-Telegram-Bot-Api-Secret-Token.
 * - Escribe en Firestore solo usando FIREBASE_SERVICE_ACCOUNT_JSON del servidor.
 * - Soporta comandos auto-borrables: /pausar, /publicar, /actualizar, /reemplazar, /directo, /agotado, /ocultar.
 */

interface TelegramChat {
  id: number;
  title?: string;
  username?: string;
}

interface TelegramPhoto {
  file_id: string;
}

interface TelegramPost {
  message_id: number;
  date?: number;
  chat: TelegramChat;
  text?: string;
  caption?: string;
  media_group_id?: string;
  photo?: TelegramPhoto[];
  video?: { file_id: string };
  reply_to_message?: { message_id: number; media_group_id?: string };
}

interface ProductVariantDoc {
  id: string;
  name: string;
  size?: string;
  colorHex?: string;
  price?: number;
  stock: number;
  image?: string;
  video?: string;
}

interface ProductDoc {
  id: string;
  name: string;
  category: string;
  description: string;
  basePrice: number;
  wholesalePrice?: number;
  images: string[];
  videos?: string[];
  variants: ProductVariantDoc[];
  badge?: string;
  featured?: boolean;
  active: boolean;
  sourceChannel?: string;
  createdAt: string;
}

function getAdminDb(): Firestore {
  if (getApps().length === 0) {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!rawJson) {
      throw new Error('Missing FIREBASE_SERVICE_ACCOUNT_JSON');
    }
    const parsed = JSON.parse(rawJson);
    if (typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    initializeApp({ credential: cert(parsed) });
  }
  return getFirestore();
}

function detectCategory(chat: TelegramChat): string {
  const hay = `${chat.title || ''} ${chat.username || ''}`.toLowerCase();
  if (hay.includes('pandora') || hay.includes('anillo')) return 'Pandora';
  if (hay.includes('bolso') || hay.includes('cartera')) return 'Bolsos';
  if (hay.includes('caballero') || hay.includes('hombre')) return 'Accesorios de Caballero';
  return chat.title?.trim() || 'Pandora';
}

function getChannelSlug(chat: TelegramChat): string {
  return (chat.username || String(chat.id).replace('-', 'ch')).toLowerCase();
}

function parsePrices(text: string): { retail: number | null; wholesale?: number } {
  const clean = text.replace(/,/g, '.');
  let retail: number | null = null;
  let wholesale: number | undefined;

  const detalAfter = clean.match(/(?:detal|\bD)\s*:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const detalBefore = clean.match(/\$?\s*(\d+(?:\.\d+)?)\s*[\$€]\s*(?:al\s*)?detal/i);
  if (detalAfter) retail = parseFloat(detalAfter[1]);
  else if (detalBefore) retail = parseFloat(detalBefore[1]);

  const mayorAfter = clean.match(/(?:mayor|\bM)\s*:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const mayorBefore = clean.match(/\$?\s*(\d+(?:\.\d+)?)\s*[\$€]\s*(?:al\s*)?mayor/i);
  if (mayorAfter) wholesale = parseFloat(mayorAfter[1]);
  else if (mayorBefore) wholesale = parseFloat(mayorBefore[1]);

  if (!retail) {
    const anyPrice = clean.match(/(?:\$\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*[\$€])/);
    if (anyPrice) retail = parseFloat(anyPrice[1] || anyPrice[2]);
  }

  return {
    retail: retail && retail >= 1 && retail <= 10000 ? retail : null,
    wholesale: wholesale && wholesale >= 1 && wholesale <= 10000 ? wholesale : undefined,
  };
}

function cleanTitle(rawText: string, category: string, msgNum: number): string {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter(
      (l) =>
        !/^(precio|detal|mayor|descuento|medidas|tasa|envios|envíos|ubicados|disponible|pago|https?:)/i.test(
          l
        )
    );
  let title = lines[0] || `${category} #${msgNum}`;
  title = title.replace(/^[\s!‼️✨⭐🏷️🤩🔥]+/, '').replace(/\s+/g, ' ').trim();
  if (title.length > 68) title = `${title.slice(0, 65).trim()}…`;
  return title || `${category} #${msgNum}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v.map((i) =>
        i && typeof i === 'object' ? stripUndefined(i as Record<string, unknown>) : i
      );
    } else if (v && typeof v === 'object') {
      out[k] = stripUndefined(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

async function deleteChannelMessage(token: string, chatId: number, messageId: number) {
  try {
    await fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
    });
  } catch {
    // ignore
  }
}

export default async function handler(
  req: {
    method?: string;
    headers?: Record<string, string | string[] | undefined>;
    body?: { channel_post?: TelegramPost; edited_channel_post?: TelegramPost };
  },
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const receivedSecret = req.headers?.['x-telegram-bot-api-secret-token'];

  if (!botToken || !expectedSecret || receivedSecret !== expectedSecret) {
    return res.status(401).json({ ok: false, error: 'Unauthorized webhook request' });
  }

  const post = req.body?.channel_post || req.body?.edited_channel_post;
  const isEdit = Boolean(req.body?.edited_channel_post);
  if (!post || !post.chat) {
    return res.status(200).json({ ok: true, ignored: true });
  }

  try {
    const db = getAdminDb();
    const slug = getChannelSlug(post.chat);
    const category = detectCategory(post.chat);
    const caption = (post.caption || post.text || '').trim();
    const stateRef = db.collection('telegramSync').doc(slug);
    const stateSnap = await stateRef.get();
    const syncState = (stateSnap.data() as { mode?: 'direct' | 'draft' } | undefined) || {
      mode: 'direct',
    };

    // Handle auto-deleting channel commands
    if (!isEdit && caption.startsWith('/')) {
      const cmd = caption.split(/\s+/)[0].toLowerCase().replace(/@\w+$/, '');
      await deleteChannelMessage(botToken, post.chat.id, post.message_id);

      if (cmd === '/pausar' || cmd === '/borrador' || cmd === '/esperar') {
        await stateRef.set({ mode: 'draft', category, updatedAt: new Date().toISOString() }, { merge: true });
        return res.status(200).json({ ok: true, mode: 'draft' });
      }

      if (cmd === '/directo' || cmd === '/auto') {
        await stateRef.set({ mode: 'direct', category, updatedAt: new Date().toISOString() }, { merge: true });
        return res.status(200).json({ ok: true, mode: 'direct' });
      }

      if (cmd === '/publicar' || cmd === '/actualizar' || cmd === '/reemplazar') {
        const draftsSnap = await db.collection('telegramSync').doc(slug).collection('drafts').get();
        const batch = db.batch();

        if (cmd === '/reemplazar') {
          const oldSnap = await db
            .collection('products')
            .where('category', '==', category)
            .get();
          oldSnap.docs.forEach((d) => batch.delete(d.ref));
        }

        draftsSnap.docs.forEach((draftDoc) => {
          batch.set(db.collection('products').doc(draftDoc.id), draftDoc.data(), { merge: true });
          batch.delete(draftDoc.ref);
        });

        await batch.commit();
        return res.status(200).json({ ok: true, published: draftsSnap.size });
      }

      if ((cmd === '/ocultar' || cmd === '/agotado') && post.reply_to_message) {
        const targetId = post.reply_to_message.media_group_id
          ? `tg-live-${slug}-grp-${post.reply_to_message.media_group_id}`
          : `tg-live-${slug}-${post.reply_to_message.message_id}`;
        const prodRef = db.collection('products').doc(targetId);
        const prodSnap = await prodRef.get();
        if (prodSnap.exists) {
          if (cmd === '/ocultar') {
            await prodRef.set({ active: false }, { merge: true });
          } else {
            const existing = prodSnap.data() as ProductDoc;
            await prodRef.set(
              { variants: (existing.variants || []).map((v) => ({ ...v, stock: 0 })) },
              { merge: true }
            );
          }
        }
        return res.status(200).json({ ok: true, action: cmd });
      }

      return res.status(200).json({ ok: true });
    }

    // Build product from photo/video post
    const bestPhotoId =
      Array.isArray(post.photo) && post.photo.length > 0
        ? post.photo[post.photo.length - 1].file_id
        : null;
    const videoId = post.video?.file_id || null;
    const photoUrl = bestPhotoId ? `/api/tg-file?id=${bestPhotoId}` : null;
    const videoUrl = videoId ? `/api/tg-file?id=${videoId}` : null;

    const docId = post.media_group_id
      ? `tg-live-${slug}-grp-${post.media_group_id}`
      : `tg-live-${slug}-${post.message_id}`;

    const targetRef =
      syncState.mode === 'draft'
        ? db.collection('telegramSync').doc(slug).collection('drafts').doc(docId)
        : db.collection('products').doc(docId);

    const existingSnap = await targetRef.get();
    const prices = parsePrices(caption);
    const isSoldOut = /\bagotado\b/i.test(caption);

    if (existingSnap.exists) {
      const current = existingSnap.data() as ProductDoc;
      const images = photoUrl && !current.images.includes(photoUrl)
        ? [...current.images, photoUrl]
        : current.images;
      const videos = videoUrl
        ? Array.from(new Set([...(current.videos || []), videoUrl]))
        : current.videos;

      let variants = [...(current.variants || [])];
      if (photoUrl && !current.images.includes(photoUrl)) {
        variants.push({
          id: `${docId}-v${variants.length + 1}`,
          name: `Modelo / Color #${variants.length + 1}`,
          size: current.wholesalePrice ? `Al mayor desde $${current.wholesalePrice}` : 'Disponible hoy',
          colorHex: ['#1F151A', '#BF8E4A', '#C84B78', '#6F468F'][variants.length % 4],
          stock: isSoldOut ? 0 : 3,
          image: photoUrl,
        });
      }
      if (isSoldOut) {
        variants = variants.map((v) => ({ ...v, stock: 0 }));
      }

      const nextDoc = stripUndefined({
        ...current,
        name: caption ? cleanTitle(caption, category, post.message_id) : current.name,
        description: caption || current.description,
        basePrice: prices.retail ?? current.basePrice,
        wholesalePrice: prices.wholesale ?? current.wholesalePrice,
        badge: prices.wholesale ? `Mayor $${prices.wholesale}` : current.badge,
        images,
        videos,
        variants,
      });

      await targetRef.set(nextDoc, { merge: true });
      return res.status(200).json({ ok: true, updated: docId, mode: syncState.mode });
    }

    if (!photoUrl && !videoUrl) {
      return res.status(200).json({ ok: true, skipped: 'no-media' });
    }

    const createdDoc = stripUndefined({
      name: caption ? cleanTitle(caption, category, post.message_id) : `${category} Nuevo #${post.message_id}`,
      category,
      description: caption || `Nuevo ingreso publicado en ${post.chat.title || category}.`,
      basePrice: prices.retail ?? 15,
      wholesalePrice: prices.wholesale,
      images: photoUrl ? [photoUrl] : [],
      videos: videoUrl ? [videoUrl] : undefined,
      variants: [
        {
          id: `${docId}-v1`,
          name: 'Modelo / Color #1',
          size: prices.wholesale ? `Al mayor desde $${prices.wholesale}` : 'Nuevo ingreso',
          colorHex: '#C84B78',
          stock: isSoldOut ? 0 : 4,
          image: photoUrl || undefined,
          video: videoUrl || undefined,
        },
      ],
      badge: prices.wholesale ? `Mayor $${prices.wholesale}` : 'Nuevo',
      featured: true,
      active: true,
      sourceChannel: post.chat.username ? `@${post.chat.username}` : post.chat.title || 'Telegram',
      createdAt: new Date((post.date || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    });

    await targetRef.set(createdDoc);
    return res.status(200).json({ ok: true, created: docId, mode: syncState.mode });
  } catch (err) {
    console.error('Telegram webhook error:', err);
    return res.status(500).json({ ok: false, error: 'Webhook processing failed' });
  }
}
