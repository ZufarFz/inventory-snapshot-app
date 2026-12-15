import React, { useEffect, useRef, useState } from 'react';
import { Download, Play, Search } from 'lucide-react';
import type {
  FilterOptionsResult,
  InventorySnapshotRow,
  SnapshotQueryFilters,
} from '../../shared/types';
import { SnapshotsTable } from './SnapshotsTable';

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

  const hasInitializedDefaultDate = useRef(false);

  const loadMetadata = async () => {
    const opts = await window.electronAPI.getFilterOptions();
    setOptions(opts);
    if (!hasInitializedDefaultDate.current && opts.fileDateTags.length > 0) {
      hasInitializedDefaultDate.current = true;
      setFilters((prev) =>
        prev.fileDateTag ? prev : { ...prev, fileDateTag: opts.fileDateTags[0] },
      );
    }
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

      <SnapshotsTable
        rows={rows}
        total={total}
        page={filters.page}
        pageSize={filters.pageSize}
        hasQueried={hasQueried}
        loading={loading}
        onPageChange={handlePageChange}
      />
    </div>
  );
};
