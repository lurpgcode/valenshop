import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KeyRound, Sparkles, MessageCircle, ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BrandMark } from './BrandMark';
import { sanitizeWhatsappNumber } from '../utils/whatsapp';

/**
 * Optional ultra-simple 1-field access screen (NO email, NO password, NO registration).
 * Only shown if the store owner switches accessMode to "simple_pin" in /admin.
 * If the visitor opens an invite link (?codigo=VALEN2026), it unlocks automatically!
 */
export const ClientAuthGate: React.FC = () => {
  const { state, unlockWithPin } = useStore();
  const [searchParams] = useSearchParams();
  const urlCode = searchParams.get('codigo') || searchParams.get('code') || '';

  const [code, setCode] = useState(urlCode.toUpperCase());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (urlCode) {
      const res = unlockWithPin(urlCode);
      if (!res.ok) {
        setCode(urlCode.toUpperCase());
        setError(res.error ?? 'Código no válido.');
      }
    }
  }, [urlCode, unlockWithPin]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = unlockWithPin(code);
    if (!res.ok) {
      setError(res.error ?? 'Código no válido.');
    }
  };

  const requestAccessUrl = `https://wa.me/${sanitizeWhatsappNumber(
    state.settings.whatsappNumber
  )}?text=${encodeURIComponent(
    `¡Holaaa ${state.settings.brandName}! 💗 Me podrías pasar el código para entrar al catálogo?`
  )}`;

  return (
    <div className="min-h-screen bg-[#FFF8FA] flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#F2DCE4] shadow-xl overflow-hidden">
        {state.settings.heroImageUrl && (
          <div className="relative h-44 bg-[#2B1721]">
            <img
              src={state.settings.heroImageUrl}
              alt={state.settings.brandName}
              className="w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#2B1721]/85 to-transparent" />
            <div className="absolute bottom-4 left-6">
              <BrandMark settings={state.settings} size="md" inverted />
            </div>
          </div>
        )}

        <div className="p-7 sm:p-8 space-y-5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-[#C84B78]">
              <Sparkles className="w-3.5 h-3.5" />
              Acceso rápido · Sin crear cuenta
            </span>
            <h1 className="text-3xl font-editorial font-bold text-[#23191E] mt-1">
              Ingresa tu código de acceso
            </h1>
            <p className="text-sm text-[#76626B] mt-1">
              Solo escribe la clave que te enviamos y entra directo a ver el catálogo disponible 💕
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#D95B87]" />
                Código del catálogo
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ej. VALEN2026"
                className="w-full px-4 py-3.5 rounded-xl bg-[#FFF8FA] border border-[#F2DCE4] text-base font-mono tracking-widest uppercase text-center focus:outline-none focus:border-[#D95B87]"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 px-5 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
            >
              Ver catálogo disponible
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-[#FDEEF3] text-center space-y-2">
            <p className="text-xs text-[#76626B]">¿No tienes el código a la mano?</p>
            <a
              href={requestAccessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F8A5B] hover:underline"
            >
              <MessageCircle className="w-4 h-4" />
              Pedir código por WhatsApp Business
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
