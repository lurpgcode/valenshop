import React, { useState } from 'react';
import { X, Upload, CheckCircle2, Send, Info } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import { compressImageFile } from '../utils/imageUtils';

interface TelegramImportModalProps {
  open: boolean;
  onClose: () => void;
}

interface TelegramExportMessage {
  id: number;
  type: string;
  date?: string;
  photo?: string;
  text?: string | Array<string | { text?: string }>;
}

function flattenTelegramText(text: TelegramExportMessage['text']): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  if (Array.isArray(text)) {
    return text.map((part) => (typeof part === 'string' ? part : part.text || '')).join('');
  }
  return '';
}

function parsePriceFromCaption(text: string): { retail: number | null; wholesale?: number } {
  const clean = text.replace(/,/g, '.');
  let retail: number | null = null;
  let wholesale: number | undefined;

  const detalAfter = clean.match(/detal\s*:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const detalBefore = clean.match(/\$?\s*(\d+(?:\.\d+)?)\s*[\$€]\s*(?:al\s*)?detal/i);
  if (detalAfter) retail = parseFloat(detalAfter[1]);
  else if (detalBefore) retail = parseFloat(detalBefore[1]);

  const mayorAfter = clean.match(/mayor\s*:?\s*\$?\s*(\d+(?:\.\d+)?)\s*[\$€]?/i);
  const mayorBefore = clean.match(/\$?\s*(\d+(?:\.\d+)?)\s*[\$€]\s*(?:al\s*)?mayor/i);
  if (mayorAfter) wholesale = parseFloat(mayorAfter[1]);
  else if (mayorBefore) wholesale = parseFloat(mayorBefore[1]);

  if (!retail) {
    const anyPrice = clean.match(/(?:\$\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*[\$€])/);
    if (anyPrice) retail = parseFloat(anyPrice[1] || anyPrice[2]);
  }

  return { retail: retail && retail >= 1 ? retail : null, wholesale };
}

export const TelegramImportModal: React.FC<TelegramImportModalProps> = ({ open, onClose }) => {
  const { state, saveProduct, notify } = useStore();
  const [category, setCategory] = useState(state.settings.categories[0] || 'Accesorios');
  const [customCategory, setCustomCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFolderSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    setImportedCount(null);

    try {
      const fileArray = Array.from(files);
      const jsonFile = fileArray.find((f) => f.name.toLowerCase() === 'result.json');
      if (!jsonFile) {
        setError(
          'No encontramos el archivo result.json. En Telegram Desktop elige: Exportar historial del chat → Formato: JSON legible por máquina + Fotos.'
        );
        setBusy(false);
        return;
      }

      const rawJson = JSON.parse(await jsonFile.text()) as {
        name?: string;
        messages?: TelegramExportMessage[];
      };

      const targetCategory = customCategory.trim() || rawJson.name?.trim() || category;
      const messages = Array.isArray(rawJson.messages) ? rawJson.messages : [];

      // Map relative photo paths (e.g. photos/photo_1.jpg) to File objects
      const photoMap = new Map<string, File>();
      fileArray.forEach((f) => {
        const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        const normalized = rel.replace(/\\/g, '/');
        photoMap.set(f.name.toLowerCase(), f);
        const parts = normalized.split('/');
        if (parts.length >= 2) {
          photoMap.set(parts.slice(-2).join('/').toLowerCase(), f);
        }
      });

      let count = 0;
      const recentWithMedia = messages
        .filter((m) => m.type === 'message' && m.photo)
        .slice(-25)
        .reverse();

      for (const msg of recentWithMedia) {
        const text = flattenTelegramText(msg.text).trim();
        const { retail, wholesale } = parsePriceFromCaption(text);
        if (!retail) continue;

        const photoKey = (msg.photo || '').replace(/\\/g, '/').toLowerCase();
        const basename = photoKey.split('/').pop() || '';
        const matchedFile = photoMap.get(photoKey) || photoMap.get(basename);
        if (!matchedFile) continue;

        const dataUrl = await compressImageFile(matchedFile, 800, 0.78);
        const firstLine =
          text
            .split('\n')
            .map((l) => l.trim())
            .find((l) => l && !/^(precio|detal|mayor)/i.test(l)) ||
          `${targetCategory} #${msg.id}`;

        const product: Product = {
          id: `tg-priv-${Date.now()}-${msg.id}`,
          name: firstLine.slice(0, 65),
          category: targetCategory,
          description: text || firstLine,
          basePrice: retail,
          wholesalePrice: wholesale,
          images: [dataUrl],
          variants: [
            {
              id: `tg-priv-v-${msg.id}`,
              name: 'Modelo publicado',
              size: wholesale ? `Al mayor desde $${wholesale}` : 'Disponible hoy',
              colorHex: '#C84B78',
              stock: 4,
              image: dataUrl,
            },
          ],
          badge: wholesale ? `Mayor $${wholesale}` : 'Telegram',
          active: true,
          sourceChannel: rawJson.name || 'Canal Privado Telegram',
          createdAt: msg.date || new Date().toISOString(),
        };

        saveProduct(product);
        count++;
      }

      if (count === 0) {
        setError(
          'Leímos result.json pero no encontramos publicaciones con foto y precio (ej. 12$ o Detal: 20$).'
        );
      } else {
        setImportedCount(count);
        notify(`¡Se importaron ${count} productos automáticamente desde Telegram!`);
      }
    } catch {
      setError('No se pudo leer la exportación de Telegram. Verifica que seleccionaste la carpeta completa.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F151A]/60 backdrop-blur-xs p-4 anim-backdrop"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#FDF9FA] rounded-3xl shadow-2xl border border-[#EFE0E6] overflow-hidden anim-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 bg-white border-b border-[#EFE0E6] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-xl font-editorial font-bold text-[#1F151A]">
                Importar canales privados de Telegram
              </h2>
              <p className="text-xs text-[#725E67]">
                Sube la carpeta exportada de Telegram Desktop (JSON + Fotos) en 1 clic.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-[#FBEFF3] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 text-xs text-sky-950 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Info className="w-4 h-4 text-sky-600 shrink-0" />
              Cómo exportar tus canales privados (Pandora, Perfumes, Skin Care, Maquillaje, Peluches):
            </div>
            <ol className="list-decimal list-inside space-y-1 text-sky-900">
              <li>Abre el canal en <strong>Telegram Desktop</strong> (en tu PC).</li>
              <li>Toca los <strong>3 puntitos (⋮) → Exportar historial del chat</strong>.</li>
              <li>Marca <strong>Fotos</strong> y en Formato elige <strong>JSON legible por máquina</strong>.</li>
              <li>Selecciona la carpeta exportada aquí abajo y la web carga todo sola.</li>
            </ol>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                Categoría destino
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EFE0E6] text-sm"
              >
                {state.settings.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6A545E] mb-1">
                O crear categoría nueva (opc.)
              </label>
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Ej. Skin Care, Perfumes 1.1..."
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#EFE0E6] text-sm"
              />
            </div>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 p-7 rounded-2xl border-2 border-dashed border-[#DFB9C8] hover:border-[#C84B78] bg-white text-center cursor-pointer transition-colors">
            <Upload className="w-6 h-6 text-[#C84B78]" />
            <span className="text-sm font-semibold text-[#1F151A]">
              {busy ? 'Importando fotos y precios...' : 'Seleccionar carpeta exportada de Telegram'}
            </span>
            <span className="text-xs text-[#725E67]">
              Detecta automáticamente result.json, fotos, precio detal y precio mayor
            </span>
            <input
              type="file"
              multiple
              {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
              onChange={(e) => handleFolderSelect(e.target.files)}
              className="hidden"
            />
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          {importedCount !== null && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ¡Listo! Se agregaron {importedCount} productos nuevos a tu catálogo.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
