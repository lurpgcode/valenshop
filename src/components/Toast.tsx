import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-5 sm:top-5 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md anim-toast ${
            toast.type === 'error'
              ? 'bg-[#2B1218]/95 text-white border-rose-400/35'
              : toast.type === 'info'
              ? 'bg-[#1F151A]/95 text-white border-white/15'
              : 'bg-[#1F151A]/95 text-white border-[#F4A6C1]/40'
          }`}
        >
          <span className="shrink-0">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            ) : toast.type === 'info' ? (
              <Info className="w-4 h-4 text-[#F4A6C1]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            )}
          </span>
          <p className="text-xs sm:text-sm leading-snug flex-1 font-medium">{toast.text}</p>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-white/60 hover:text-white transition-colors p-1 cursor-pointer"
            aria-label="Cerrar notificación"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
