import React, { useState } from 'react';
import { ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BrandMark } from '../components/BrandMark';
import { SECURITY_CONFIG } from '../config/securityConfig';

export const AdminLoginGate: React.FC = () => {
  const { state, firebaseEnabled, loginAdmin } = useStore();
  const [email, setEmail] = useState(
    SECURITY_CONFIG.isProduction || firebaseEnabled ? '' : state.settings.adminEmail
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginAdmin(email, password);
      if (!res.ok) setError(res.error ?? 'Acceso denegado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#23191E] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#FFF8FA] text-[#23191E] rounded-3xl p-8 sm:p-10 shadow-2xl border border-[#F2DCE4]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark settings={state.settings} size="lg" />
          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDEEF3] text-[#BA426C] text-[11px] font-semibold uppercase tracking-[0.14em]">
            <ShieldCheck className="w-3.5 h-3.5" />
            Enlace Privado · Administración
          </div>
          <h1 className="text-3xl font-editorial font-bold mt-3">Panel de Gestión</h1>
          <p className="text-xs text-[#76626B] mt-1">
            Sube tu catálogo, actualiza tasa BCV, gestiona accesos y carga guías MRW/Zoom.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1.5">
              Correo de administradora
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-white border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A545E] mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 pr-11 rounded-xl bg-white border border-[#F2DCE4] text-sm focus:outline-none focus:border-[#D95B87]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#76626B] hover:text-[#23191E]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#D95B87] hover:bg-[#BA426C] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {submitting ? 'Verificando acceso...' : 'Entrar al panel de carga'}
          </button>
        </form>

        {firebaseEnabled && (
          <div className="mt-5 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 text-center font-medium">
            🔒 Protegido con Firebase Authentication (contraseña cifrada en servidor · proyecto{' '}
            <strong>valenshopweb</strong>)
          </div>
        )}

        {!SECURITY_CONFIG.isProduction && !firebaseEnabled && (
          <div className="mt-6 p-4 rounded-2xl bg-[#FDEEF3] border border-[#F3CEDD] text-xs text-[#6B3A4E] space-y-2">
            <div className="font-semibold uppercase tracking-wider text-[10px] text-[#BA426C]">
              Credenciales demo (solo modo local)
            </div>
            <div className="font-mono text-[11px] space-y-0.5">
              <div>Correo: {state.settings.adminEmail}</div>
              <div>Clave: {state.settings.adminPassword}</div>
            </div>
            <button
              type="button"
              onClick={() => loginAdmin(state.settings.adminEmail, state.settings.adminPassword)}
              className="w-full py-2 rounded-lg bg-white border border-[#EBC0D1] text-[#23191E] font-semibold hover:bg-[#FFF8FA] transition-colors cursor-pointer"
            >
              Entrar en 1 clic (Demo)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
