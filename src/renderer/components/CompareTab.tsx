import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Download, History } from 'lucide-react';
import type { ComparisonResult, UploadedFileRecord } from '../../shared/types';
import { CompareResultsTable } from './CompareResultsTable';
import { ItemHistoryPanel } from './ItemHistoryPanel';

interface CompareTabProps {
  refreshToken: number;
}

export const CompareTab: React.FC<CompareTabProps> = ({ refreshToken }) => {
  const [mode, setMode] = useState<'compare' | 'history'>('compare');
  const [files, setFiles] = useState<UploadedFileRecord[]>([]);

  const [fileIdA, setFileIdA] = useState<number | ''>('');
  const [fileIdB, setFileIdB] = useState<number | ''>('');
  const [compareFilter, setCompareFilter] = useState('');
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    void window.electronAPI.listUploadedFiles().then((list) => {
      setFiles(list);
      if (list.length >= 2 && fileIdA === '' && fileIdB === '') {
        setFileIdA(list[1].id);
        setFileIdB(list[0].id);
      } else if (list.length === 1 && fileIdA === '') {
        setFileIdA(list[0].id);
      }
    });
  }, [refreshToken]);

  const handleCompare = async () => {
    if (!fileIdA || !fileIdB) return;
    setComparing(true);
    setExportMessage(null);
    try {
      const res = await window.electronAPI.compareSnapshots(
        Number(fileIdA),
        Number(fileIdB),
        compareFilter,
      );
      setComparison(res);
    } finally {
      setComparing(false);
    }
  };

  const handleExportComparison = async () => {
    if (!fileIdA || !fileIdB) return;
    const res = await window.electronAPI.exportComparison(
      Number(fileIdA),
      Number(fileIdB),
      compareFilter,
    );
    if (res) {
      setExportMessage(
        `Berhasil export ${res.count.toLocaleString('id-ID')} baris ke ${res.savedPath}`,
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode('compare')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
            mode === 'compare'
              ? 'bg-blue-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          Bandingkan 2 File / Tanggal
        </button>
        <button
          type="button"
          onClick={() => setMode('history')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
            mode === 'history'
              ? 'bg-blue-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <History className="h-4 w-4" />
          Riwayat Code / SKU
        </button>
      </div>

      {mode === 'compare' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  File Awal (A)
                </label>
                <select
                  value={fileIdA}
                  onChange={(e) => setFileIdA(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  <option value="">-- Pilih File A --</option>
                  {files.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.file_name} ({f.row_count.toLocaleString('id-ID')})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  File Pembanding (B)
                </label>
                <select
                  value={fileIdB}
                  onChange={(e) => setFileIdB(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  <option value="">-- Pilih File B --</option>
                  {files.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.file_name} ({f.row_count.toLocaleString('id-ID')})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Filter Code / SKU (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Cari Code / SKU..."
                  value={compareFilter}
                  onChange={(e) => setCompareFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={!fileIdA || !fileIdB || comparing}
                  onClick={handleCompare}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  {comparing ? 'Membandingkan...' : 'Bandingkan'}
                </button>
                <button
                  type="button"
                  disabled={!comparison || comparison.rows.length === 0}
                  onClick={handleExportComparison}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Export
                </button>
              </div>
            </div>

            {comparison && (
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                <div className="rounded-lg bg-slate-100 px-3 py-2">
                  Total Item:{' '}
                  <span className="font-semibold">
                    {comparison.summary.totalCompared.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                  Berubah:{' '}
                  <span className="font-semibold">
                    {comparison.summary.changed.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                  Baru di B:{' '}
                  <span className="font-semibold">
                    {comparison.summary.added.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-rose-900">
                  Hilang dari A:{' '}
                  <span className="font-semibold">
                    {comparison.summary.removed.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
                  Sama:{' '}
                  <span className="font-semibold">
                    {comparison.summary.unchanged.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            )}
          </div>

          {exportMessage && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
              {exportMessage}
            </div>
          )}

          {comparison && <CompareResultsTable comparison={comparison} />}
        </div>
      ) : (
        <ItemHistoryPanel />
      )}
    </div>
  );
};
