import React from 'react';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import type { StockTakeCompareResult } from '../../../shared/types';
import { formatNumber, formatTimestamp } from '../../format';

export const StockTakeComparePanel: React.FC<{
  compare: StockTakeCompareResult | null;
  statusFilter: 'all' | 'matched' | 'missing' | 'mine';
  search: string;
  page: number;
  loading: boolean;
  exporting: boolean;
  onChangeStatusFilter: (status: 'all' | 'matched' | 'missing' | 'mine') => void;
  onChangeSearch: (q: string) => void;
  onChangePage: (page: number) => void;
  onExport: () => void;
}> = ({
  compare,
  statusFilter,
  search,
  page,
  loading,
  exporting,
  onChangeStatusFilter,
  onChangeSearch,
  onChangePage,
  onExport,
}) => {
  const total = compare?.total ?? 0;
  const pageSize = compare?.pageSize ?? 50;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const summary = compare?.summary;

  return (
    <div className="space-y-3">
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-slate-500">Total Barang di File</div>
            <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
              {summary.totalSnapshotItems.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
            <div className="text-emerald-800">Sudah Di-scan (Cocok)</div>
            <div className="mt-1 text-lg font-bold text-emerald-900 tabular-nums">
              {summary.matchedCount.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <div className="text-amber-800">Belum Di-scan</div>
            <div className="mt-1 text-lg font-bold text-amber-900 tabular-nums">
              {summary.missingCount.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5">
            <div className="text-indigo-800">Scan Saya</div>
            <div className="mt-1 text-lg font-bold text-indigo-900 tabular-nums">
              {summary.myScannedCount.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
            <div className="text-blue-800">Progress Stock Take</div>
            <div className="mt-1 text-lg font-bold text-blue-900 tabular-nums">
              {summary.progressPercent}%
            </div>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'missing', 'matched', 'mine'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onChangeStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  statusFilter === st
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {st === 'all'
                  ? 'Semua'
                  : st === 'missing'
                    ? 'Belum Di-scan'
                    : st === 'matched'
                      ? 'Cocok'
                      : 'Scan Saya'}
              </button>
            ))}

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari Code / SKU / Genre..."
                value={search}
                onChange={(e) => onChangeSearch(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white py-1 pl-8 pr-2.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <button
              type="button"
              onClick={onExport}
              disabled={exporting || total === 0}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Export...' : 'Export'}
            </button>
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => onChangePage(Math.max(1, page - 1))}
              className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => onChangePage(Math.min(totalPages, page + 1))}
              className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Code (Barcode)</th>
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Genre</th>
                <th className="px-3 py-2.5">Branch / Warehouse</th>
                <th className="px-3 py-2.5 text-right">Weight</th>
                <th className="px-3 py-2.5">Di-scan Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!compare || compare.rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data yang cocok dengan filter ini.
                  </td>
                </tr>
              ) : (
                compare.rows.map((r) => (
                  <tr key={r.Code} className="hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          r.status === 'matched'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.status === 'matched' ? 'Cocok' : 'Belum Di-scan'}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono font-medium text-slate-900">{r.Code}</td>
                    <td className="px-3 py-2 text-slate-700">{r.SKU ?? '-'}</td>
                    <td className="px-3 py-2 text-slate-700">{r.Genre ?? '-'}</td>
                    <td className="px-3 py-2 text-slate-600">
                      {r.BranchName ?? '-'} / {r.Warehouse ?? '-'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-900">
                      {formatNumber(r.Weight)}
                    </td>
                    <td className="px-3 py-2 text-slate-500">
                      {r.scanned_by
                        ? `${r.scanned_by} (${formatTimestamp(r.scanned_at ?? '')})`
                        : '-'}
                    </td>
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
