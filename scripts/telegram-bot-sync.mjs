import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePrices, cleanTitle } from './import-telegram.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LIVE_MEDIA_DIR = path.join(ROOT, 'public', 'stock', 'telegram-live');
const LIVE_JSON_PATH = path.join(ROOT, 'public', 'stock', 'telegram-live.json');
const SYNC_META_PATH = path.join(ROOT, 'public', 'stock', 'telegram-sync-meta.json');
const DRAFT_STATE_PATH = path.join(ROOT, 'scripts', '.telegram-draft-state.json');
const ENV_PATH = path.join(ROOT, '.env');

fs.mkdirSync(LIVE_MEDIA_DIR, { recursive: true });

function loadDotEnv() {
  if (!fs.existsSync(ENV_PATH)) return;
  const lines = fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadDotEnv();

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!BOT_TOKEN || BOT_TOKEN === 'PEGA_AQUI_TU_TOKEN_DE_BOTFATHER') {
  console.error('\n❌ Falta TELEGRAM_BOT_TOKEN en el archivo .env');
  process.exit(1);
}

const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;
const FILE_BASE = `https://api.telegram.org/file/bot${BOT_TOKEN}`;

function detectCategory(chat) {
  const hay = `${chat?.title || ''} ${chat?.username || ''}`.toLowerCase();
  if (hay.includes('pandora') || hay.includes('anillo')) return 'Pandora';
  if (hay.includes('bolso') || hay.includes('cartera')) return 'Bolsos';
  if (hay.includes('caballero') || hay.includes('hombre')) return 'Accesorios de Caballero';
  if (hay.includes('pareja')) return 'Parejas';
  if (hay.includes('skin') || hay.includes('maquillaje')) return 'Skin Care & Belleza';
  if (hay.includes('perfume')) return 'Perfumes 1.1';
  if (hay.includes('peluche')) return 'Peluches';
  return chat?.title?.trim() || 'Pandora';
}

function getChannelSlug(chat) {
  return (chat.username || String(chat.id).replace('-', 'ch')).toLowerCase();
}

function loadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function loadDraftState() {
  return loadJson(DRAFT_STATE_PATH, {
    channelModes: {}, // { [channelSlug]: 'direct' | 'draft' }
    draftQueues: {}, // { [channelSlug]: Product[] }
    hiddenIds: [],
    replacedCategories: [],
  });
}

function persistSyncMeta(draftState) {
  saveJson(SYNC_META_PATH, {
    updatedAt: new Date().toISOString(),
    channelModes: draftState.channelModes,
    pendingCounts: Object.fromEntries(
      Object.entries(draftState.draftQueues).map(([k, arr]) => [k, Array.isArray(arr) ? arr.length : 0])
    ),
    hiddenIds: draftState.hiddenIds || [],
    replacedCategories: draftState.replacedCategories || [],
  });
}

async function deleteCommandMessage(chatId, messageId) {
  try {
    const res = await fetch(`${API_BASE}/deleteMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
    });
    const data = await res.json();
    if (data.ok) {
      console.log(`🧹 Comando auto-borrado del canal (msg #${messageId}).`);
    } else {
      console.log(
        `ℹ️ Comando ejecutado, pero Telegram no dejó borrarlo (${data.description}). Activa "Delete Messages" en los permisos del bot.`
      );
    }
  } catch {
    // ignore network error on delete
  }
}

async function downloadTelegramFile(fileId, prefix, fallbackExt) {
  const infoRes = await fetch(`${API_BASE}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const info = await infoRes.json();
  if (!info.ok || !info.result?.file_path) return null;

  const remotePath = info.result.file_path;
  const ext = path.extname(remotePath) || fallbackExt;
  const filename = `${prefix}${ext}`;
  const dest = path.join(LIVE_MEDIA_DIR, filename);

  if (!fs.existsSync(dest)) {
    const fileRes = await fetch(`${FILE_BASE}/${remotePath}`);
    if (!fileRes.ok) return null;
    const buf = Buffer.from(await fileRes.arrayBuffer());
    fs.writeFileSync(dest, buf);
  }
  return `/stock/telegram-live/${filename}`;
}

function normalizeComparableTitle(name) {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSimilarProductName(a, b) {
  const na = normalizeComparableTitle(a);
  const nb = normalizeComparableTitle(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const wordsA = na.split(' ').filter((w) => w.length >= 3);
  const wordsB = nb.split(' ').filter((w) => w.length >= 3);
  if (wordsA.length === 0 || wordsB.length === 0) return false;
  // Catch typos like "poedagar" vs "podeagar" when sharing main word + same first 2 chars
  const shared = wordsA.filter((wa) =>
    wordsB.some((wb) => wb === wa || (wa.slice(0, 2) === wb.slice(0, 2) && Math.abs(wa.length - wb.length) <= 1))
  );
  return shared.length >= Math.min(wordsA.length, wordsB.length);
}

function upsertProductInList(list, incoming, draftState) {
  const idx = list.findIndex((p) => p.id === incoming.id);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = incoming;
    return next;
  }
  // Auto-deduplicate if the owner deleted an older post in the same channel and re-uploaded the same product
  const dupIdx = list.findIndex(
    (p) =>
      p.category === incoming.category &&
      p.sourceChannel === incoming.sourceChannel &&
      isSimilarProductName(p.name, incoming.name)
  );
  if (dupIdx >= 0) {
    const oldId = list[dupIdx].id;
    if (draftState && oldId && !draftState.hiddenIds.includes(oldId)) {
      draftState.hiddenIds.push(oldId);
    }
    const next = list.filter((_, i) => i !== dupIdx);
    return [incoming, ...next];
  }
  return [incoming, ...list];
}

async function handleChannelCommand(post, cmdText) {
  const chat = post.chat;
  const slug = getChannelSlug(chat);
  const category = detectCategory(chat);
  const cmd = cmdText.split(/\s+/)[0].toLowerCase().replace(/@\w+$/, '');
  const draftState = loadDraftState();

  // Always auto-delete the command message immediately so subscribers never see it!
  await deleteCommandMessage(chat.id, post.message_id);

  if (cmd === '/pausar' || cmd === '/borrador' || cmd === '/esperar') {
    draftState.channelModes[slug] = 'draft';
    if (!Array.isArray(draftState.draftQueues[slug])) draftState.draftQueues[slug] = [];
    saveJson(DRAFT_STATE_PATH, draftState);
    persistSyncMeta(draftState);
    console.log(
      `⏸️ [${category}] MODO ESPERA ACTIVADO — Tus próximos cambios se guardarán en borrador sin alterar la web hasta que envíes /publicar.`
    );
    return true;
  }

  if (cmd === '/directo' || cmd === '/auto') {
    draftState.channelModes[slug] = 'direct';
    saveJson(DRAFT_STATE_PATH, draftState);
    persistSyncMeta(draftState);
    console.log(`⚡ [${category}] MODO DIRECTO ACTIVADO — Cada nuevo producto se publicará al instante.`);
    return true;
  }

  if (cmd === '/publicar' || cmd === '/actualizar') {
    const queued = Array.isArray(draftState.draftQueues[slug]) ? draftState.draftQueues[slug] : [];
    let liveProducts = loadJson(LIVE_JSON_PATH, []);

    for (const item of [...queued].reverse()) {
      liveProducts = upsertProductInList(liveProducts, item, draftState);
    }

    saveJson(LIVE_JSON_PATH, liveProducts);
    draftState.draftQueues[slug] = [];
    saveJson(DRAFT_STATE_PATH, draftState);
    persistSyncMeta(draftState);
    console.log(
      `🚀 [${category}] WEB ACTUALIZADA — Se publicaron ${queued.length} producto(s) nuevos/actualizados SIN borrar el catálogo anterior.`
    );
    return true;
  }

  if (cmd === '/reemplazar' || cmd === '/publicar_nuevo') {
    const queued = Array.isArray(draftState.draftQueues[slug]) ? draftState.draftQueues[slug] : [];
    let liveProducts = loadJson(LIVE_JSON_PATH, []);

    // Replace ONLY this category's products with the new batch, leaving other categories untouched!
    liveProducts = liveProducts.filter((p) => p.category !== category);
    for (const item of [...queued].reverse()) {
      liveProducts = upsertProductInList(liveProducts, item, draftState);
    }

    if (!draftState.replacedCategories.includes(category)) {
      draftState.replacedCategories.push(category);
    }
    saveJson(LIVE_JSON_PATH, liveProducts);
    draftState.draftQueues[slug] = [];
    saveJson(DRAFT_STATE_PATH, draftState);
    persistSyncMeta(draftState);
    console.log(
      `✨ [${category}] CATÁLOGO RENOVADO — Se reemplazó solo la categoría "${category}" con ${queued.length} producto(s) nuevos (los demás canales siguen intactos).`
    );
    return true;
  }

  if (cmd === '/ocultar' || cmd === '/agotado') {
    const reply = post.reply_to_message;
    if (!reply) {
      console.log(`ℹ️ [${category}] Para usar ${cmd}, responde directamente al mensaje del producto.`);
      return true;
    }
    const targetId = reply.media_group_id
      ? `tg-live-${slug}-grp-${reply.media_group_id}`
      : `tg-live-${slug}-${reply.message_id}`;

    let liveProducts = loadJson(LIVE_JSON_PATH, []);
    if (cmd === '/ocultar') {
      liveProducts = liveProducts.filter((p) => p.id !== targetId);
      if (!draftState.hiddenIds.includes(targetId)) draftState.hiddenIds.push(targetId);
      console.log(`🙈 [${category}] Producto ocultado de la web (${targetId}).`);
    } else {
      liveProducts = liveProducts.map((p) =>
        p.id === targetId
          ? { ...p, variants: p.variants.map((v) => ({ ...v, stock: 0 })) }
          : p
      );
      console.log(`🏷️ [${category}] Producto marcado AGOTADO (${targetId}).`);
    }
    saveJson(LIVE_JSON_PATH, liveProducts);
    saveJson(DRAFT_STATE_PATH, draftState);
    persistSyncMeta(draftState);
    return true;
  }

  return false;
}

async function processChannelPost(post, isEdit = false) {
  const chat = post.chat;
  const caption = (post.caption || post.text || '').trim();

  // Check if message is a control command (/pausar, /publicar, /actualizar, /directo, /reemplazar, /agotado, /ocultar)
  if (!isEdit && caption.startsWith('/')) {
    const handled = await handleChannelCommand(post, caption);
    if (handled) return;
  }

  const category = detectCategory(chat);
  const channelSlug = getChannelSlug(chat);
  const groupKey = post.media_group_id
    ? `tg-live-${channelSlug}-grp-${post.media_group_id}`
    : `tg-live-${channelSlug}-${post.message_id}`;

  const hasPhoto = Array.isArray(post.photo) && post.photo.length > 0;
  const hasVideo = Boolean(post.video?.file_id);

  let localPhoto = null;
  let localVideo = null;

  if (hasPhoto) {
    const bestPhoto = post.photo[post.photo.length - 1];
    localPhoto = await downloadTelegramFile(
      bestPhoto.file_id,
      `${channelSlug}-${post.message_id}`,
      '.jpg'
    );
  }
  if (hasVideo) {
    localVideo = await downloadTelegramFile(
      post.video.file_id,
      `${channelSlug}-${post.message_id}`,
      '.mp4'
    );
  }

  const draftState = loadDraftState();
  const mode = draftState.channelModes[channelSlug] || 'direct';
  const targetList =
    mode === 'draft'
      ? Array.isArray(draftState.draftQueues[channelSlug])
        ? [...draftState.draftQueues[channelSlug]]
        : []
      : loadJson(LIVE_JSON_PATH, []);

  // When editing in draft mode, also check live products so price edits queue cleanly
  let existingIdx = targetList.findIndex((p) => p.id === groupKey);
  let baseExisting = existingIdx >= 0 ? targetList[existingIdx] : null;
  if (!baseExisting && mode === 'draft') {
    const liveList = loadJson(LIVE_JSON_PATH, []);
    baseExisting = liveList.find((p) => p.id === groupKey) || null;
  }

  const isSoldOut = /\bagotado\b/i.test(caption);
  const prices = parsePrices(caption);

  let updatedProduct;

  if (baseExisting) {
    const current = { ...baseExisting };
    if (localPhoto && !current.images.includes(localPhoto)) {
      current.images = [...current.images, localPhoto];
      current.variants = [
        ...current.variants,
        {
          id: `${groupKey}-v${current.variants.length + 1}`,
          name: `Modelo / Color #${current.variants.length + 1}`,
          size: current.wholesalePrice
            ? `Al mayor desde $${current.wholesalePrice}`
            : 'Disponible hoy',
          colorHex: ['#1F151A', '#BF8E4A', '#C84B78', '#6F468F'][current.variants.length % 4],
          stock: isSoldOut ? 0 : 3,
          image: localPhoto,
        },
      ];
    }
    if (localVideo) {
      current.videos = Array.from(new Set([...(current.videos || []), localVideo]));
    }
    if (caption) {
      current.name = cleanTitle(caption, category, post.message_id);
      current.description = caption;
      if (prices.retail) current.basePrice = prices.retail;
      if (prices.wholesale) {
        current.wholesalePrice = prices.wholesale;
        current.badge = `Mayor $${prices.wholesale}`;
        current.variants = current.variants.map((v) => ({
          ...v,
          size: `Al mayor desde $${prices.wholesale}`,
        }));
      }
      if (isSoldOut) {
        current.variants = current.variants.map((v) => ({ ...v, stock: 0 }));
      }
    }
    updatedProduct = current;
  } else {
    if (!localPhoto && !localVideo) return;
    const priceUsd = prices.retail ?? 15;
    const title = caption
      ? cleanTitle(caption, category, post.message_id)
      : `${category} Nuevo #${post.message_id}`;

    updatedProduct = {
      id: groupKey,
      name: title,
      category,
      description: caption || `Nuevo ingreso publicado en ${chat.title || category}.`,
      basePrice: priceUsd,
      wholesalePrice: prices.wholesale ?? undefined,
      images: localPhoto ? [localPhoto] : [],
      videos: localVideo ? [localVideo] : undefined,
      variants: [
        {
          id: `${groupKey}-v1`,
          name: 'Modelo publicado',
          size: prices.wholesale ? `Al mayor desde $${prices.wholesale}` : 'Nuevo ingreso',
          colorHex: '#C84B78',
          stock: isSoldOut ? 0 : 4,
          image: localPhoto || undefined,
          video: localVideo || undefined,
        },
      ],
      badge: prices.wholesale ? `Mayor $${prices.wholesale}` : 'Nuevo',
      featured: true,
      active: true,
      sourceChannel: chat.username ? `@${chat.username}` : chat.title || 'Telegram',
      createdAt: new Date((post.date || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    };
  }

  const nextList = upsertProductInList(targetList, updatedProduct, draftState);

  if (mode === 'draft') {
    draftState.draftQueues[channelSlug] = nextList;
    saveJson(DRAFT_STATE_PATH, draftState);
    persistSyncMeta(draftState);
    console.log(
      `📝 [${category} · EN BORRADOR] Guardado "${updatedProduct.name}" ($${updatedProduct.basePrice}${
        updatedProduct.wholesalePrice ? ` / Mayor $${updatedProduct.wholesalePrice}` : ''
      }). Pendientes: ${nextList.length}. Envía /publicar cuando termines.`
    );
  } else {
    saveJson(LIVE_JSON_PATH, nextList);
    persistSyncMeta(draftState);
    console.log(
      `${isEdit ? '🔄' : '✅'} [${category} · DIRECTO] "${updatedProduct.name}" ($${updatedProduct.basePrice}${
        updatedProduct.wholesalePrice ? ` / Mayor $${updatedProduct.wholesalePrice}` : ''
      }${isSoldOut ? ' · AGOTADO' : ''})`
    );
  }
}

async function startPolling() {
  const meRes = await fetch(`${API_BASE}/getMe`);
  const me = await meRes.json();
  if (!me.ok) {
    console.error('❌ Token inválido:', me.description);
    process.exit(1);
  }
  const initialDraft = loadDraftState();
  persistSyncMeta(initialDraft);

  console.log(`\n🤖 Bot conectado: @${me.result.username}`);
  console.log('📡 Escuchando publicaciones, ediciones y comandos auto-borrables:');
  console.log('   • /pausar      -> Guarda tus cambios en borrador sin cambiar la web aún');
  console.log('   • /publicar    -> Sube todo lo nuevo a la web SIN borrar lo anterior');
  console.log('   • /reemplazar  -> Renueva SOLO esa categoría con el lote nuevo');
  console.log('   • /directo     -> Vuelve a publicar en vivo al instante\n');

  let offset = 0;
  while (true) {
    try {
      const res = await fetch(
        `${API_BASE}/getUpdates?timeout=30&offset=${offset}&allowed_updates=${encodeURIComponent(
          JSON.stringify(['channel_post', 'edited_channel_post'])
        )}`
      );
      const data = await res.json();
      if (data.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          if (update.channel_post) {
            await processChannelPost(update.channel_post, false);
          } else if (update.edited_channel_post) {
            await processChannelPost(update.edited_channel_post, true);
          }
        }
      }
    } catch (err) {
      console.error('⚠️ Reintentando conexión con Telegram...', err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

startPolling();
