import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ScanBarcode, Trash2 } from 'lucide-react';
import type { StockTakeScanRecord } from '../../../shared/types';
import { formatNumber, formatTimestamp } from '../../format';

export const StockTakeScanSection: React.FC<{
  isActive: boolean;
  scans: StockTakeScanRecord[];
  scanning: boolean;
  lastScanMessage: string | null;
  focusTrigger: number;
  onScan: (barcode: string) => Promise<void>;
  onDeleteScan: (scanId: number) => Promise<void>;
}> = ({
  isActive,
  scans,
  scanning,
  lastScanMessage,
  focusTrigger,
  onScan,
  onDeleteScan,
}) => {
  const [barcodeInput, setBarcodeInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isActive) {
      inputRef.current?.focus();
    }
  }, [isActive, focusTrigger]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = barcodeInput.trim();
    if (!val || scanning || !isActive) return;
    setBarcodeInput('');
    await onScan(val);
    inputRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      {isActive && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
        >
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Scan Barcode Barang (Auto-Focus & Tekan Enter)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="pointer-events-none absolute left-3 top-2.5 h-5 w-5 text-blue-600" />
              <input
                ref={inputRef}
                type="text"
                autoFocus
                disabled={scanning}
                placeholder="Arahkan scanner barcode atau ketik Code lalu tekan Enter..."
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                className="w-full rounded-xl border-2 border-blue-200 py-2 pl-10 pr-4 font-mono text-base focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={scanning || !barcodeInput.trim()}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {scanning ? 'Memproses...' : 'Scan'}
            </button>
          </div>

          {lastScanMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{lastScanMessage}</span>
            </div>
          )}
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
          Riwayat Scan Terbaru ({scans.length})
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Barcode (Code)</th>
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2">Genre</th>
                <th className="px-3 py-2 text-right">Weight</th>
                <th className="px-3 py-2">Petugas</th>
                <th className="px-3 py-2">Waktu Scan</th>
                {isActive && <th className="px-3 py-2 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scans.length === 0 ? (
                <tr>
                  <td colSpan={isActive ? 7 : 6} className="px-4 py-6 text-center text-slate-500">
                    Belum ada barcode yang di-scan pada sesi ini.
                  </td>
                </tr>
              ) : (
                scans.map((sc) => (
                  <tr key={sc.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                      {sc.barcode}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{sc.SKU ?? '-'}</td>
                    <td className="px-3 py-2 text-slate-700">{sc.Genre ?? '-'}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-900">
                      {formatNumber(sc.Weight)}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{sc.scanned_by ?? '-'}</td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">
                      {formatTimestamp(sc.scanned_at)}
                    </td>
                    {isActive && (
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteScan(sc.id)}
                          title="Hapus hasil scan ini"
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
