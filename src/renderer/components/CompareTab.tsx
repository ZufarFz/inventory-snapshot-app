import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Download, History, Search } from 'lucide-react';
import type {
  ComparisonResult,
  ItemHistoryRow,
  UploadedFileRecord,
} from '../../shared/types';
import { formatNumber } from '../format';

interface CompareTabProps {
  refreshToken: number;
}

export const CompareTab: React.FC<CompareTabProps> = ({ refreshToken }) => {
  const [mode, setMode] = useState<'compare' | 'history'>('compare');
  const [files, setFiles] = useState<UploadedFileRecord[]>([]);

  // Compare state
  const [fileIdA, setFileIdA] = useState<number | ''>('');
  const [fileIdB, setFileIdB] = useState<number | ''>('');
  const [compareFilter, setCompareFilter] = useState('');
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // History state
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyRows, setHistoryRows] = useState<ItemHistoryRow[]>([]);
  const [searchingHistory, setSearchingHistory] = useState(false);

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
      setExportMessage(`Berhasil export ${res.count.toLocaleString('id-ID')} baris ke ${res.savedPath}`);
    }
  };

  const handleSearchHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!historyQuery.trim()) return;
    setSearchingHistory(true);
    try {
      const rows = await window.electronAPI.getItemHistory(historyQuery);
      setHistoryRows(rows);
    } finally {
      setSearchingHistory(false);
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
                <label className="mb-1 block text-xs font-medium text-slate-600">File Awal (A)</label>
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
                <label className="mb-1 block text-xs font-medium text-slate-600">File Pembanding (B)</label>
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
                <label className="mb-1 block text-xs font-medium text-slate-600">Filter Code / SKU (Opsional)</label>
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
                  Total Item: <span className="font-semibold">{comparison.summary.totalCompared.toLocaleString('id-ID')}</span>
                </div>
                <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                  Berubah: <span className="font-semibold">{comparison.summary.changed.toLocaleString('id-ID')}</span>
                </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                  Baru di B: <span className="font-semibold">{comparison.summary.added.toLocaleString('id-ID')}</span>
                </div>
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-rose-900">
                  Hilang dari A: <span className="font-semibold">{comparison.summary.removed.toLocaleString('id-ID')}</span>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
                  Sama: <span className="font-semibold">{comparison.summary.unchanged.toLocaleString('id-ID')}</span>
                </div>
              </div>
            )}
          </div>

          {exportMessage && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
              {exportMessage}
            </div>
          )}

          {comparison && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Code</th>
                      <th className="px-3 py-2.5">SKU</th>
                      <th className="px-3 py-2.5">Branch / Warehouse</th>
                      <th className="px-3 py-2.5 text-right">Qty A → B (Selisih)</th>
                      <th className="px-3 py-2.5 text-right">Weight A → B (Selisih)</th>
                      <th className="px-3 py-2.5 text-right">MetalWeight A → B (Selisih)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {comparison.rows.slice(0, 500).map((r) => (
                      <tr key={r.key} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              r.status === 'changed'
                                ? 'bg-amber-100 text-amber-800'
                                : r.status === 'added'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'removed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono">{r.Code ?? '-'}</td>
                        <td className="px-3 py-2">{r.SKU ?? '-'}</td>
                        <td className="px-3 py-2">
                          {r.BranchName ?? '-'} / {r.Warehouse ?? '-'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNumber(r.qtyA)} → {formatNumber(r.qtyB)}{' '}
                          <span className={r.qtyDiff !== 0 ? 'font-semibold text-blue-700' : 'text-slate-400'}>
                            ({r.qtyDiff > 0 ? '+' : ''}
                            {formatNumber(r.qtyDiff)})
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNumber(r.weightA)} → {formatNumber(r.weightB)}{' '}
                          <span className={r.weightDiff !== 0 ? 'font-semibold text-blue-700' : 'text-slate-400'}>
                            ({r.weightDiff > 0 ? '+' : ''}
                            {formatNumber(r.weightDiff)})
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNumber(r.metalWeightA)} → {formatNumber(r.metalWeightB)}{' '}
                          <span className={r.metalWeightDiff !== 0 ? 'font-semibold text-blue-700' : 'text-slate-400'}>
                            ({r.metalWeightDiff > 0 ? '+' : ''}
                            {formatNumber(r.metalWeightDiff)})
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {comparison.rows.length > 500 && (
                <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
                  Menampilkan 500 baris pertama dari {comparison.rows.length.toLocaleString('id-ID')} baris. Gunakan tombol Export untuk melihat seluruh hasil perbandingan.
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleSearchHistory}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Masukkan Code atau SKU untuk melacak riwayat lintas file..."
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingHistory || !historyQuery.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {searchingHistory ? 'Mencari...' : 'Lacak Riwayat'}
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">File</th>
                    <th className="px-3 py-2.5">Tanggal Tag</th>
                    <th className="px-3 py-2.5">Code</th>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">Branch / Warehouse</th>
                    <th className="px-3 py-2.5 text-right">Quantity</th>
                    <th className="px-3 py-2.5 text-right">Weight</th>
                    <th className="px-3 py-2.5 text-right">MetalWeight</th>
                    <th className="px-3 py-2.5 text-right">Market Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                        Masukkan Code atau SKU untuk melihat riwayat kemunculannya di berbagai snapshot.
                      </td>
                    </tr>
                  ) : (
                    historyRows.map((r, idx) => (
                      <tr key={`${r.uploaded_file_id}-${idx}`} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-medium text-blue-700">{r.file_name}</td>
                        <td className="px-3 py-2">{r.file_date_tag ?? '-'}</td>
                        <td className="px-3 py-2 font-mono">{r.Code ?? '-'}</td>
                        <td className="px-3 py-2">{r.SKU ?? '-'}</td>
                        <td className="px-3 py-2">
                          {r.BranchName ?? '-'} / {r.Warehouse ?? '-'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.Quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.Weight)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.MetalWeight)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r['Market Price'])}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
