import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export const StockTakeScanToast: React.FC<{
  id: number;
  title?: string;
  message: string;
  onClose: () => void;
}> = ({ id, title = 'Scan Ditolak', message, onClose }) => (
  <div className="pointer-events-none fixed top-5 left-1/2 z-50 -translate-x-1/2">
    <div
      key={id}
      role="alert"
      className="animate-toast-slide-down pointer-events-auto flex w-[92vw] max-w-md items-start gap-3 rounded-2xl border border-rose-400/50 bg-rose-600 px-4 py-3 text-white shadow-2xl shadow-rose-900/25 sm:w-auto sm:min-w-[360px]"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20">
        <AlertTriangle className="h-4 w-4 text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold tracking-wide uppercase">{title}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-rose-50">{message}</p>
      </div>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup notifikasi"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClose}
        className="rounded-lg p-1 text-rose-100 hover:bg-white/15 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  </div>
);
