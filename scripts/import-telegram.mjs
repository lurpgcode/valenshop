import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_IMG_DIR = path.join(ROOT, 'public', 'stock', 'telegram');
const OUT_TS_FILE = path.join(ROOT, 'src', 'data', 'telegramProducts.ts');

fs.mkdirSync(OUT_IMG_DIR, { recursive: true });

// Canales públicos principales solicitados: Bolsos y Accesorios de Caballero
// (El canal privado de Pandora se integra con el stock real local + Bot de Telegram / Exportación)
const PUBLIC_CHANNELS = [
  { handle: 'bolsosvalen', category: 'Bolsos', maxProducts: 20, maxPages: 6 },
  { handle: 'Vlcaballeros', category: 'Accesorios de Caballero', maxProducts: 20, maxPages: 6 },
];

function decodeHtml(str) {
  return str
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#36;/g, '$')
    .replace(/&#036;/g, '$')
    .replace(/&#33;/g, '!')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

export function parsePrices(text) {
  const clean = text.replace(/,/g, '.');
  let retail = null;
  let wholesale = null;

  // Match "Detal: 30$", "D:30$ bcv", "14$ detal" (prioritize BCV/first match over divisa)
  const detalAfter = clean.match(/(?:detal|\bD)\s*:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const detalBefore = clean.match(/\$?\s*(\d+(?:\.\d+)?)\s*[\$€]\s*(?:al\s*)?detal/i);
  if (detalAfter) retail = parseFloat(detalAfter[1]);
  else if (detalBefore) retail = parseFloat(detalBefore[1]);

  // Match "Mayor: 26$", "M:25$ bcv", "10$ mayor"
  const mayorAfter = clean.match(/(?:mayor|\bM)\s*:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const mayorBefore = clean.match(/\$?\s*(\d+(?:\.\d+)?)\s*[\$€]\s*(?:al\s*)?mayor/i);
  if (mayorAfter) wholesale = parseFloat(mayorAfter[1]);
  else if (mayorBefore) wholesale = parseFloat(mayorBefore[1]);

  const conCaja = clean.match(/con\s+caja[^:\d]{0,25}:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const sinCaja = clean.match(/sin\s+caja[^:\d]{0,25}:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);

  if (!retail) {
    if (conCaja) retail = parseFloat(conCaja[1]);
    else {
      const anyPrice = clean.match(/(?:\$\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*[\$€])/);
      if (anyPrice) retail = parseFloat(anyPrice[1] || anyPrice[2]);
    }
  }

  return {
    retail: retail && retail >= 1 && retail <= 500 ? retail : null,
    wholesale: wholesale && wholesale >= 1 && wholesale <= 500 ? wholesale : null,
    conCaja: conCaja ? parseFloat(conCaja[1]) : null,
    sinCaja: sinCaja ? parseFloat(sinCaja[1]) : null,
  };
}

export function cleanTitle(rawText, category, msgNum) {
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
  if (title.length > 68) {
    title = title.slice(0, 65).trim() + '…';
  }
  return title || `${category} #${msgNum}`;
}

async function downloadImage(url, destPath) {
  if (fs.existsSync(destPath)) return true;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1500) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  }
}

async function fetchChannelProducts(cfg) {
  let url = `https://t.me/s/${cfg.handle}`;
  const collected = [];
  const seenPosts = new Set();

  for (let page = 0; page < cfg.maxPages && collected.length < cfg.maxProducts; page++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) break;
    const html = await res.text();
    const blocks = html.split('tgme_widget_message_wrap').slice(1);
    if (blocks.length === 0) break;

    let minId = Infinity;

    const parsedBlocks = blocks
      .map((b) => {
        const postAttr = (b.match(/data-post="([^"]+)"/) || [])[1] || '';
        const msgNum = Number(postAttr.split('/')[1] || 0);
        if (msgNum > 0 && msgNum < minId) minId = msgNum;

        const textMatch = b.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/);
        const text = textMatch ? decodeHtml(textMatch[1]) : '';
        const photos = [
          ...b.matchAll(
            /tgme_widget_message_photo_wrap[^>]*style="[^"]*background-image:url\('([^']+)'\)/g
          ),
        ].map((m) => m[1]);
        const timeMatch = b.match(/datetime="([^"]+)"/);
        const createdAt = timeMatch ? timeMatch[1] : new Date().toISOString();

        return { postAttr, msgNum, text, photos, createdAt };
      })
      .reverse();

    for (const item of parsedBlocks) {
      if (collected.length >= cfg.maxProducts) break;
      if (!item.postAttr || seenPosts.has(item.postAttr)) continue;
      seenPosts.add(item.postAttr);

      if (item.photos.length === 0 || !item.text) continue;
      const prices = parsePrices(item.text);
      if (!prices.retail) continue;

      const localImages = [];
      for (let i = 0; i < Math.min(item.photos.length, 4); i++) {
        const filename = `${cfg.handle}-${item.msgNum}-${i + 1}.jpg`;
        const ok = await downloadImage(item.photos[i], path.join(OUT_IMG_DIR, filename));
        if (ok) {
          localImages.push(`/stock/telegram/${filename}`);
        }
      }
      if (localImages.length === 0) continue;

      const isSoldOut = /\bagotado\b/i.test(item.text);
      const title = cleanTitle(item.text, cfg.category, item.msgNum);
      const description = item.text.replace(/\n{3,}/g, '\n\n').trim();

      const variants = [];
      if (prices.conCaja && prices.sinCaja && prices.conCaja !== prices.sinCaja) {
        variants.push(
          {
            id: `tg-${cfg.handle}-${item.msgNum}-concaja`,
            name: 'Presentación con Caja de Regalo',
            size: 'Listo para regalar',
            colorHex: '#C84B78',
            price: prices.conCaja,
            stock: isSoldOut ? 0 : 4,
            image: localImages[0],
          },
          {
            id: `tg-${cfg.handle}-${item.msgNum}-sincaja`,
            name: 'Presentación sin Caja',
            size: 'Opción práctica',
            colorHex: '#BF8E4A',
            price: prices.sinCaja,
            stock: isSoldOut ? 0 : 4,
            image: localImages[1] || localImages[0],
          }
        );
      } else if (localImages.length > 1) {
        localImages.forEach((imgPath, idx) => {
          variants.push({
            id: `tg-${cfg.handle}-${item.msgNum}-v${idx + 1}`,
            name: `Modelo / Color #${idx + 1}`,
            size: prices.wholesale ? `Al mayor desde $${prices.wholesale}` : 'Disponible hoy',
            colorHex: ['#1F151A', '#BF8E4A', '#C84B78', '#6F468F'][idx % 4],
            stock: isSoldOut ? 0 : 3,
            image: imgPath,
          });
        });
      } else {
        variants.push({
          id: `tg-${cfg.handle}-${item.msgNum}-v1`,
          name: 'Modelo publicado (Stock actual)',
          size: prices.wholesale ? `Al mayor desde $${prices.wholesale}` : 'Disponible hoy',
          colorHex: '#BF8E4A',
          stock: isSoldOut ? 0 : 4,
          image: localImages[0],
        });
      }

      collected.push({
        id: `tg-${cfg.handle}-${item.msgNum}`,
        name: title,
        category: cfg.category,
        description,
        basePrice: prices.retail,
        wholesalePrice: prices.wholesale ?? undefined,
        images: localImages,
        variants,
        badge: prices.wholesale ? `Mayor $${prices.wholesale}` : undefined,
        featured: collected.length < 4,
        active: true,
        sourceChannel: `@${cfg.handle}`,
        createdAt: item.createdAt,
      });
    }

    if (!Number.isFinite(minId) || minId <= 1) break;
    url = `https://t.me/s/${cfg.handle}?before=${minId}`;
  }

  return collected;
}

async function main() {
  const allProducts = [];
  for (const cfg of PUBLIC_CHANNELS) {
    console.log(`Sincronizando @${cfg.handle} (${cfg.category})...`);
    const items = await fetchChannelProducts(cfg);
    console.log(`  -> ${items.length} productos importados con fotos reales.`);
    allProducts.push(...items);
  }

  const tsContent = `import { Product } from '../types/store';

// Generado automáticamente desde los canales principales de Telegram de Valen Shop
// Canales sincronizados: @bolsosvalen (Bolsos), @Vlcaballeros (Accesorios de Caballero)
export const TELEGRAM_IMPORTED_PRODUCTS: Product[] = ${JSON.stringify(allProducts, null, 2)};
`;

  fs.writeFileSync(OUT_TS_FILE, tsContent, 'utf8');
  console.log(`\nTotal importado: ${allProducts.length} productos guardados en ${OUT_TS_FILE}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
