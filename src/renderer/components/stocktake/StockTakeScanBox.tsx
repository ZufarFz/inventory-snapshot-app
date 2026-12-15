import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ScanBarcode } from 'lucide-react';
import type { StockTakeScanRecord } from '../../../shared/types';
import { formatNumber, formatTimestamp } from '../../format';

const InfoField: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-baseline gap-1.5">
    <span className="w-[74px] shrink-0 text-slate-500">{label}</span>
    <span className="text-slate-400">:</span>
    <span className="min-w-0 truncate font-semibold text-slate-900">{value}</span>
  </div>
);

export const StockTakeScanBox: React.FC<{
  isActive: boolean;
  scanning: boolean;
  lastScan: StockTakeScanRecord | null;
  focusTrigger: number;
  onScan: (barcode: string) => Promise<void>;
}> = ({ isActive, scanning, lastScan, focusTrigger, onScan }) => {
  const [barcodeInput, setBarcodeInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstRef = useRef<{ lastTime: number; burstCount: number; isManual: boolean }>({
    lastTime: 0,
    burstCount: 0,
    isManual: false,
  });

  const clearAutoTimer = () => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  };

  const resetBurst = () => {
    burstRef.current = { lastTime: 0, burstCount: 0, isManual: false };
  };

  useEffect(() => {
    if (isActive) {
      inputRef.current?.focus();
    }
    return () => clearAutoTimer();
  }, [isActive, focusTrigger]);

  const submitBarcode = async (raw: string) => {
    clearAutoTimer();
    resetBurst();
    const val = raw.trim();
    if (!val || scanning || !isActive) return;
    setBarcodeInput('');
    await onScan(val);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submitBarcode(barcodeInput);
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = performance.now();
      const prev = burstRef.current;
      if (barcodeInput === '' || prev.lastTime === 0) {
        burstRef.current = { lastTime: now, burstCount: 1, isManual: false };
      } else {
        const dt = now - prev.lastTime;
        if (dt <= 35) {
          burstRef.current = { ...prev, lastTime: now, burstCount: prev.burstCount + 1 };
        } else {
          burstRef.current = { ...prev, lastTime: now, isManual: true };
        }
      }
    }
  };

  const handleChange = (nextVal: string) => {
    clearAutoTimer();
    setBarcodeInput(nextVal);
    if (!nextVal) {
      resetBurst();
      return;
    }
    const { isManual, burstCount } = burstRef.current;
    if (!isManual && burstCount >= 4 && nextVal.trim().length >= 4) {
      autoTimerRef.current = setTimeout(() => {
        void submitBarcode(nextVal);
      }, 120);
    }
  };

  if (!isActive) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Scan Barcode Barang (Auto-Enter Scanner / Ketik Manual + Enter)
        </label>
        <span className="text-[11px] text-slate-400">
          Ketik manual tekan Enter • Scanner otomatis terkirim
        </span>
      </div>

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
            onKeyDown={handleKeyDown}
            onChange={(e) => handleChange(e.target.value)}
            className="w-full rounded-xl border-2 border-blue-200 py-2 pl-10 pr-4 font-mono text-base focus:border-blue-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={scanning || !barcodeInput.trim()}
          onClick={() => void submitBarcode(barcodeInput)}
          className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {scanning ? 'Memproses...' : 'Scan'}
        </button>
      </div>

      {lastScan && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-2">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Barang Terakhir Di-scan</span>
            </div>
            <span className="text-[11px] text-emerald-700">
              {lastScan.scanned_by ?? '-'} • {formatTimestamp(lastScan.scanned_at)}
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-4 text-slate-700">
            <InfoField
              label="Code"
              value={<span className="font-mono">{lastScan.barcode}</span>}
            />
            <InfoField label="SKU" value={lastScan.SKU ?? '-'} />
            <InfoField label="Genre" value={lastScan.Genre ?? '-'} />
            <InfoField
              label="Weight"
              value={<span className="tabular-nums">{formatNumber(lastScan.Weight)}</span>}
            />
            <InfoField label="Category" value={lastScan.Category ?? '-'} />
            <InfoField label="Metal" value={lastScan.Metal ?? '-'} />
            <InfoField label="Branch" value={lastScan.BranchName ?? '-'} />
            <InfoField label="Warehouse" value={lastScan.Warehouse ?? '-'} />
          </div>
        </div>
      )}
    </div>
  );
};
