import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Play, Search } from 'lucide-react';
import type {
  FilterOptionsResult,
  InventorySnapshotRow,
  SnapshotQueryFilters,
} from '../../shared/types';
import { formatNumber } from '../format';

interface SnapshotsTabProps {
  refreshToken: number;
}

const DEFAULT_FILTERS: SnapshotQueryFilters = {
  fileTypePrefix: '',
  fileDateTag: '',
  branchName: '',
  metal: '',
  codeOrSku: '',
  page: 1,
  pageSize: 50,
};

const DISPLAY_COLUMNS = [
  'File',
  'BranchName',
  'Warehouse',
  'Code',
  'Genre',
  'Metal',
  'Category',
  'SKU',
  'Weight',
] as const;

function stripFileExtension(fileName?: string): string {
  if (!fileName) return '-';
  return fileName.replace(/\.[^.]+$/, '');
}

export const SnapshotsTab: React.FC<SnapshotsTabProps> = ({ refreshToken }) => {
  const [filters, setFilters] = useState<SnapshotQueryFilters>(DEFAULT_FILTERS);
  const [hasQueried, setHasQueried] = useState(false);
  const [rows, setRows] = useState<InventorySnapshotRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [options, setOptions] = useState<FilterOptionsResult>({
    fileTypePrefixes: [],
    fileDateTags: [],
    branchNames: [],
    warehouses: [],
    cargos: [],
    metals: [],
    categories: [],
  });

  const loadMetadata = async () => {
    const opts = await window.electronAPI.getFilterOptions();
    setOptions(opts);
  };

  const fetchSnapshots = async (nextFilters: SnapshotQueryFilters) => {
    setLoading(true);
    try {
      const res = await window.electronAPI.querySnapshots(nextFilters);
      setRows(res.rows);
      setTotal(res.total);
      setHasQueried(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMetadata();
    if (hasQueried) {
      void fetchSnapshots(filters);
    }
  }, [refreshToken]);

  const updateFilterField = (patch: Partial<SnapshotQueryFilters>) => {
    setFilters((prev) => ({
      ...prev,
      ...patch,
      page: 1,
    }));
  };

  const handleGo = (e?: React.FormEvent) => {
    e?.preventDefault();
    const next = { ...filters, page: 1 };
    setFilters(next);
    void fetchSnapshots(next);
  };

  const handlePageChange = (nextPage: number, nextPageSize = filters.pageSize) => {
    const next = { ...filters, page: nextPage, pageSize: nextPageSize };
    setFilters(next);
    if (hasQueried) {
      void fetchSnapshots(next);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setStatusMessage(null);
    try {
      const { page: _p, pageSize: _ps, ...filterOnly } = filters;
      const res = await window.electronAPI.exportSnapshots(filterOnly);
      if (res) {
        setStatusMessage(
          `Berhasil export ${res.count.toLocaleString('id-ID')} baris (kolom lengkap) ke ${res.savedPath}`,
        );
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal export data.');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleGo}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Filter Data Snapshot</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting || !hasQueried || total === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Mengexport...' : 'Export'}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? 'Memuat...' : 'Go'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Jenis (Prefix)</label>
            <select
              value={filters.fileTypePrefix ?? ''}
              onChange={(e) => updateFilterField({ fileTypePrefix: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Jenis</option>
              {options.fileTypePrefixes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Tanggal di Nama File
            </label>
            <select
              value={filters.fileDateTag ?? ''}
              onChange={(e) => updateFilterField({ fileDateTag: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Tanggal</option>
              {options.fileDateTags.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">BranchName</label>
            <select
              value={filters.branchName ?? ''}
              onChange={(e) => updateFilterField({ branchName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Cabang</option>
              {options.branchNames.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Metal</label>
            <select
              value={filters.metal ?? ''}
              onChange={(e) => updateFilterField({ metal: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">Semua Metal</option>
              {options.metals.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Code</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Cari Code..."
                value={filters.codeOrSku ?? ''}
                onChange={(e) => updateFilterField({ codeOrSku: e.target.value })}
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </form>

      {statusMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <div>
            Total cocok: <span className="font-semibold text-slate-900">{total.toLocaleString('id-ID')}</span> baris
            {loading && <span className="ml-2 text-blue-600">(Memuat...)</span>}
          </div>
          <div className="flex items-center gap-2">
            <span>Baris/halaman:</span>
            <select
              value={filters.pageSize}
              onChange={(e) => handlePageChange(1, Number(e.target.value))}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={250}>250</option>
            </select>
            <button
              type="button"
              disabled={!hasQueried || filters.page <= 1 || loading}
              onClick={() => handlePageChange(filters.page - 1)}
              className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span>
              Hal {filters.page} / {totalPages.toLocaleString('id-ID')}
            </span>
            <button
              type="button"
              disabled={!hasQueried || filters.page >= totalPages || loading}
              onClick={() => handlePageChange(filters.page + 1)}
              className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold text-slate-600">
              <tr>
                {DISPLAY_COLUMNS.map((col) => (
                  <th
                    key={col}
                    className={`whitespace-nowrap px-3 py-2.5 ${col === 'Weight' ? 'text-right' : ''}`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!hasQueried ? (
                <tr>
                  <td colSpan={DISPLAY_COLUMNS.length} className="px-4 py-12 text-center text-sm text-slate-500">
                    Atur filter di atas lalu klik tombol <strong>Go</strong> untuk menampilkan data snapshot.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={DISPLAY_COLUMNS.length} className="px-4 py-10 text-center text-sm text-slate-500">
                    Tidak ada data yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2 font-medium text-blue-700">
                      {stripFileExtension(row.file_name)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {row.BranchName ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {row.Warehouse ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-900">
                      {row.Code ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {row.Genre ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {row.Metal ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {row.Category ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                      {row.SKU ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-900">
                      {formatNumber(row.Weight)}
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
