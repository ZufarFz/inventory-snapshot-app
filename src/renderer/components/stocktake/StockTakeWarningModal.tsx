import React, { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';

export const StockTakeWarningModal: React.FC<{
  message: string;
  onClose: () => void;
}> = ({ message, onClose }) => {
  const okBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    okBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border-2 border-rose-300 bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-rose-900">Scan Barcode Ditolak</h3>
            <p className="mt-1 text-sm text-slate-700">{message}</p>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            ref={okBtnRef}
            type="button"
            onClick={onClose}
            className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-400"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
