import React, { useEffect, useState } from 'react';
import { X, Upload, Plus, Trash2, Star, ImagePlus, Link as LinkIcon } from 'lucide-react';
import { Product, ProductVariant } from '../types/store';
import { useStore } from '../context/StoreContext';
import { compressImageFile } from '../utils/imageUtils';
import { isSafeMediaUrl } from '../config/securityConfig';

interface ProductEditorModalProps {
  open: boolean;
  editingProduct: Product | null;
  onClose: () => void;
}

const PRESET_COLORS = [
  '#151314',
  '#EFE8DF',
  '#D4AF37',
  '#C5C8CE',
  '#D9A197',
  '#B88E63',
  '#6B1D34',
  '#4A3128',
  '#7A4A27',
  '#E68A9E',
];

function createEmptyVariant(): ProductVariant {
  return {
    id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    size: '',
    colorHex: '#151314',
    stock: 3,
  };
}

export const ProductEditorModal: React.FC<ProductEditorModalProps> = ({
  open,
  editingProduct,
  onClose,
}) => {
  const { state, saveProduct, notify } = useStore();

  const [name, setName] = useState('');
  const [category, setCategory] = useState(state.settings.categories[0] || 'Accesorios');
  const [newCategoryMode, setNewCategoryMode] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [description, setDescription] = useState('');
  const [basePrice, setBasePrice] = useState('15');
  const [badge, setBadge] = useState('');
  const [featured, setFeatured] = useState(false);
  const [active, setActive] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([createEmptyVariant()]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNewCategoryMode(false);
    setCustomCategory('');
    setImageUrlInput('');

    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setDescription(editingProduct.description);
      setBasePrice(String(editingProduct.basePrice));
      setBadge(editingProduct.badge || '');
      setFeatured(Boolean(editingProduct.featured));
      setActive(editingProduct.active);
      setImages(editingProduct.images);
      setVariants(
        editingProduct.variants.length > 0 ? editingProduct.variants : [createEmptyVariant()]
      );
    } else {
      setName('');
      setCategory(state.settings.categories[0] || 'Accesorios');
      setDescription('');
      setBasePrice('18');
      setBadge('Nuevo');
      setFeatured(false);
      setActive(true);
      setImages([]);
      setVariants([
        {
          id: `var-${Date.now()}-1`,
          name: 'Presentación estándar',
          size: 'Única',
          colorHex: '#151314',
          stock: 5,
        },
      ]);
    }
  }, [open, editingProduct, state.settings.categories]);

  if (!open) return null;

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const processed: string[] = [];
      for (const file of Array.from(files)) {
        const dataUrl = await compressImageFile(file);
        processed.push(dataUrl);
      }
      setImages((prev) => [...prev, ...processed]);
      notify(`${processed.length} foto(s) cargada(s) correctamente.`);
    } catch {
      setError('No se pudo procesar alguna imagen. Intenta con JPG, PNG o WebP.');
    } finally {
      setUploading(false);
    }
  };

  const handleVariantPhotoUpload = async (variantId: string, file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 720, 0.8);
      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? { ...v, image: dataUrl } : v))
      );
      notify('Foto asignada a la presentación.');
    } catch {
      notify('No se pudo cargar la foto de la presentación.', 'error');
    }
  };

  const handleAddImageUrl = () => {
    const clean = imageUrlInput.trim();
    if (!clean) return;
    if (!isSafeMediaUrl(clean)) {
      setError('Solo se permiten enlaces seguros HTTPS o rutas internas válidas.');
      return;
    }
    setError(null);
    setImages((prev) => [...prev, clean]);
    setImageUrlInput('');
  };

  const updateVariant = (id: string, patch: Partial<ProductVariant>) => {
    setVariants((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  };

  const removeVariant = (id: string) => {
    if (variants.length <= 1) {
      setError('El producto debe tener al menos una presentación.');
      return;
    }
    setVariants((prev) => prev.filter((v) => v.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(basePrice);
    if (!name.trim()) {
      setError('Agrega un nombre para el producto.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      setError('Ingresa un precio base válido en USD.');
      return;
    }
    const finalCategory = newCategoryMode ? customCategory.trim() : category;
    if (!finalCategory) {
      setError('Selecciona o escribe una categoría.');
      return;
    }

    const cleanVariants = variants.map((v, idx) => ({
      ...v,
      name: v.name.trim() || `Presentación ${idx + 1}`,
      stock: Math.max(0, Number(v.stock) || 0),
      price: v.price && Number(v.price) > 0 ? Number(v.price) : undefined,
    }));

    const product: Product = {
      id: editingProduct?.id ?? `prod-${Date.now()}`,
      name: name.trim(),
      category: finalCategory,
      description: description.trim() || 'Joya y detalle seleccionado por Valen Shop.',
      basePrice: parsedPrice,
      images,
      videos: editingProduct?.videos,
      variants: cleanVariants,
      badge: badge.trim() || undefined,
      featured,
      active,
      createdAt: editingProduct?.createdAt ?? new Date().toISOString(),
    };

    saveProduct(product);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#151314]/60 backdrop-blur-xs p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-[#FAF7F4] rounded-3xl shadow-2xl border border-[#E8DFD6] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E8DFD6] flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-editorial font-semibold">
              {editingProduct ? 'Editar producto' : 'Subir nuevo producto'}
            </h2>
            <p className="text-xs text-[#6E6560]">
              Define fotos, precio en USD y las diferentes presentaciones con su stock.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-[#F2EBE4] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Basic Info */}
          <div className="bg-white p-5 rounded-2xl border border-[#E8DFD6] space-y-4">
            <h3 className="text-lg font-editorial font-semibold">Información general</h3>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A514C] mb-1.5">
                  Nombre del producto *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Set Collar Doble & Aretes Aura"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A514C] mb-1.5">
                  Categoría *
                </label>
                {!newCategoryMode ? (
                  <div className="flex gap-2">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                    >
                      {state.settings.categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setNewCategoryMode(true)}
                      className="px-3 py-2 rounded-xl border border-[#E8DFD6] text-xs font-semibold hover:bg-[#F2EBE4] cursor-pointer"
                      title="Crear nueva categoría"
                    >
                      + Nueva
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Nombre de categoría"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                    />
                    <button
                      type="button"
                      onClick={() => setNewCategoryMode(false)}
                      className="px-3 py-2 rounded-xl border border-[#E8DFD6] text-xs font-semibold hover:bg-[#F2EBE4] cursor-pointer"
                    >
                      Lista
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A514C] mb-1.5">
                  Precio base (USD $) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.5"
                  required
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-sm font-semibold focus:outline-none focus:border-[#151314]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A514C] mb-1.5">
                  Descripción
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe materiales, medidas, detalles de empaque o recomendaciones..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A514C] mb-1.5">
                  Etiqueta destacada (opcional)
                </label>
                <input
                  type="text"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="Ej. Nuevo, Más vendido, Edición Limitada"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                />
              </div>

              <div className="flex items-end gap-5 pb-2">
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="accent-[#151314] w-4 h-4"
                  />
                  Destacado
                </label>
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="accent-[#151314] w-4 h-4"
                  />
                  Visible en tienda
                </label>
              </div>
            </div>
          </div>

          {/* Photos Upload */}
          <div className="bg-white p-5 rounded-2xl border border-[#E8DFD6] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-editorial font-semibold">Fotos del producto</h3>
              <span className="text-[11px] text-[#6E6560]">
                La primera foto será la portada principal
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {images.map((img, idx) => (
                <div
                  key={`${img.slice(0, 24)}-${idx}`}
                  className="relative aspect-square rounded-2xl overflow-hidden border border-[#E8DFD6] bg-[#F2EBE4] group"
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                  {idx === 0 && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#151314]/85 text-white text-[10px] font-semibold">
                      Portada
                    </span>
                  )}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...images];
                          const [moved] = next.splice(idx, 1);
                          next.unshift(moved);
                          setImages(next);
                        }}
                        className="p-2 rounded-full bg-white text-[#151314] hover:bg-[#FAF7F4] cursor-pointer"
                        title="Usar como portada"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 rounded-full bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                      title="Eliminar foto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <label className="aspect-square rounded-2xl border-2 border-dashed border-[#D8CBBF] hover:border-[#151314] bg-[#FAF7F4] flex flex-col items-center justify-center gap-1.5 text-center p-3 cursor-pointer transition-colors">
                <Upload className="w-5 h-5 text-[#9A734B]" />
                <span className="text-xs font-semibold text-[#151314]">
                  {uploading ? 'Procesando...' : 'Subir fotos'}
                </span>
                <span className="text-[10px] text-[#6E6560]">JPG, PNG o WebP</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleFileUpload(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <LinkIcon className="w-3.5 h-3.5 text-[#8C817A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="O pega el enlace directo de una imagen (https://...)"
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FAF7F4] border border-[#E8DFD6] text-xs focus:outline-none focus:border-[#151314]"
                />
              </div>
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-3.5 py-2 rounded-xl border border-[#E8DFD6] text-xs font-semibold hover:bg-[#F2EBE4] cursor-pointer"
              >
                Añadir URL
              </button>
            </div>
          </div>

          {/* Presentations / Variants */}
          <div className="bg-white p-5 rounded-2xl border border-[#E8DFD6] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-editorial font-semibold">
                  Presentaciones / Variantes y Stock
                </h3>
                <p className="text-xs text-[#6E6560]">
                  Agrega colores, tamaños, acabados o combos con su stock exacto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariants((prev) => [...prev, createEmptyVariant()])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#151314] text-white text-xs font-semibold hover:bg-[#262224] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar presentación
              </button>
            </div>

            <div className="space-y-3">
              {variants.map((variant, idx) => (
                <div
                  key={variant.id}
                  className="p-4 rounded-2xl bg-[#FAF7F4] border border-[#E8DFD6] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#9A734B]">
                      Presentación #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeVariant(variant.id)}
                      className="text-xs text-[#8C817A] hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Quitar
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E6560] mb-1">
                        Nombre de presentación *
                      </label>
                      <input
                        type="text"
                        required
                        value={variant.name}
                        onChange={(e) => updateVariant(variant.id, { name: e.target.value })}
                        placeholder="Ej. Dorado 18k · Estándar"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E6560] mb-1">
                        Detalle / Talla
                      </label>
                      <input
                        type="text"
                        value={variant.size ?? ''}
                        onChange={(e) => updateVariant(variant.id, { size: e.target.value })}
                        placeholder="Ej. 20×14 cm / Talla M"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E6560] mb-1">
                        Stock *
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={variant.stock}
                        onChange={(e) =>
                          updateVariant(variant.id, { stock: Math.max(0, Number(e.target.value)) })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DFD6] text-sm font-semibold focus:outline-none focus:border-[#151314]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E6560] mb-1">
                        Precio $ (opc.)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={variant.price ?? ''}
                        onChange={(e) =>
                          updateVariant(variant.id, {
                            price: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        placeholder={basePrice}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8DFD6] text-sm focus:outline-none focus:border-[#151314]"
                      />
                    </div>
                  </div>

                  {/* Color swatch & optional variant photo */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] uppercase tracking-wider text-[#6E6560] mr-1">
                        Color:
                      </span>
                      {PRESET_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => updateVariant(variant.id, { colorHex: hex })}
                          className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                            variant.colorHex === hex
                              ? 'scale-125 ring-2 ring-[#151314] border-white'
                              : 'border-black/15'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={variant.colorHex || '#151314'}
                        onChange={(e) => updateVariant(variant.id, { colorHex: e.target.value })}
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        title="Elegir otro color"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      {variant.image && (
                        <img
                          src={variant.image}
                          alt=""
                          className="w-8 h-8 rounded-lg object-cover border border-[#E8DFD6]"
                        />
                      )}
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E8DFD6] text-[11px] font-medium hover:border-[#151314] cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5 text-[#9A734B]" />
                        {variant.image ? 'Cambiar foto' : 'Foto de variante'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            handleVariantPhotoUpload(variant.id, e.target.files?.[0] ?? null)
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {error}
            </div>
          )}

          {/* Submit Row */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl border border-[#E8DFD6] bg-white text-sm font-medium hover:bg-[#F2EBE4] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-[#151314] text-white text-sm font-semibold hover:bg-[#262224] shadow-sm cursor-pointer"
            >
              {editingProduct ? 'Guardar cambios' : 'Publicar en el catálogo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
