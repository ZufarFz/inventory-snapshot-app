import React, { useEffect, useState } from 'react';
import { Filter, Play, Printer } from 'lucide-react';
import type {
  FilterOptionsResult,
  GenreReportFilter,
  GenreReportResult,
} from '../../shared/types';
import {
  FONT_PRESETS,
  PosReceiptPreview,
  type FontSizePreset,
} from './PosReceiptPreview';

interface ReportTabProps {
  refreshToken: number;
}

export const ReportTab: React.FC<ReportTabProps> = ({ refreshToken }) => {
  const [options, setOptions] = useState<FilterOptionsResult>({
    fileTypePrefixes: [],
    fileDateTags: [],
    branchNames: [],
    warehouses: [],
    cargos: [],
    metals: [],
    categories: [],
  });
  const [groups, setGroups] = useState<string[]>([]);

  const [filter, setFilter] = useState<GenreReportFilter>({
    fileDateTag: '',
    fileTypePrefix: '',
    branchName: '',
    kelompok: '',
  });

  const [dateSuggestions, setDateSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [fontPreset, setFontPreset] = useState<FontSizePreset>('medium');
  const [report, setReport] = useState<GenreReportResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void Promise.all([
      window.electronAPI.getFilterOptions(),
      window.electronAPI.queryGenreMappings('', '', 1, 10),
    ]).then(([filterOpts, genreRes]) => {
      setOptions(filterOpts);
      setGroups(genreRes.groups);

      setFilter((prev) => ({
        ...prev,
        branchName:
          prev.branchName ||
          (filterOpts.branchNames.length === 1 ? filterOpts.branchNames[0] : ''),
      }));
    });
  }, [refreshToken]);

  useEffect(() => {
    const q = filter.fileDateTag.trim();
    if (!showSuggestions || q === '') {
      if (q === '') {
        setDateSuggestions([]);
      }
      return;
    }

    const timer = setTimeout(async () => {
      const list = await window.electronAPI.searchFileDateTags(q);
      setDateSuggestions(list);
    }, 350);

    return () => clearTimeout(timer);
  }, [filter.fileDateTag, showSuggestions, refreshToken]);

  const handleGo = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!filter.fileDateTag.trim()) return;
    setShowSuggestions(false);
    setLoading(true);
    try {
      const res = await window.electronAPI.getGenreReport({
        ...filter,
        fileDateTag: filter.fileDateTag.trim(),
      });
      setReport(res);
    } finally {
      setLoading(false);
    }
  };

  const filterForm = (
    <form
      onSubmit={handleGo}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Filter className="h-4 w-4 text-blue-600" />
        <h3 className="text-sm font-semibold text-slate-900">Filter Laporan POS</h3>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Tanggal File <span className="text-rose-600">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="Ketik tanggal (mis. 20261210)..."
            value={filter.fileDateTag}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => {
              setTimeout(() => setShowSuggestions(false), 180);
            }}
            onChange={(e) => {
              setFilter({ ...filter, fileDateTag: e.target.value });
              setShowSuggestions(true);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
          {showSuggestions && filter.fileDateTag.trim() !== '' && dateSuggestions.length > 0 && (
            <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {dateSuggestions.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setFilter({ ...filter, fileDateTag: tag });
                    setShowSuggestions(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left font-mono text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Prefix (Jenis)</label>
          <select
            value={filter.fileTypePrefix ?? ''}
            onChange={(e) => setFilter({ ...filter, fileTypePrefix: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All (Semua Prefix)</option>
            {options.fileTypePrefixes.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Cabang (BranchName)
          </label>
          <select
            value={filter.branchName ?? ''}
            onChange={(e) => setFilter({ ...filter, branchName: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            {options.branchNames.length !== 1 && <option value="">Semua Cabang</option>}
            {options.branchNames.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Kelompok Genre</label>
          <select
            value={filter.kelompok ?? ''}
            onChange={(e) => setFilter({ ...filter, kelompok: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Kelompok (Semua)</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
            <option value="Tanpa Kelompok">Tanpa Kelompok</option>
          </select>
        </div>
      </div>

      <div className="space-y-2.5 pt-2">
        <button
          type="submit"
          disabled={loading || !filter.fileDateTag.trim()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {loading ? 'Memproses...' : 'Go'}
        </button>

        <div>
          <div className="mb-1 text-[11px] font-medium text-slate-500">Ukuran Font Struk POS</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['small', 'medium', 'large'] as FontSizePreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setFontPreset(preset)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                  fontPreset === preset
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {FONT_PRESETS[preset].label}
              </button>
            ))}
          </div>
        </div>

        {report && (
          <button
            type="button"
            disabled={report.groups.length === 0}
            onClick={() => window.print()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            Print Format Kertas POS
          </button>
        )}
      </div>
    </form>
  );

  if (!report) {
    return (
      <div className="no-print flex justify-center py-6">
        <div className="w-full max-w-md">{filterForm}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="no-print w-full shrink-0 lg:sticky lg:top-0 lg:w-80">{filterForm}</div>

      <div className="flex flex-1 justify-center lg:justify-start lg:pl-8">
        <PosReceiptPreview report={report} fontPreset={fontPreset} />
      </div>
    </div>
  );
};
