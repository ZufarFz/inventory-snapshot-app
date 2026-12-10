import React, { useEffect, useState } from 'react';
import { Filter, Play, Printer } from 'lucide-react';
import type {
  FilterOptionsResult,
  GenreReportFilter,
  GenreReportResult,
} from '../../shared/types';

interface ReportTabProps {
  refreshToken: number;
}

type FontSizePreset = 'small' | 'medium' | 'large';

const FONT_PRESETS: Record<
  FontSizePreset,
  { label: string; titleSize: string; metaSize: string; tableSize: string }
> = {
  small: {
    label: 'Small',
    titleSize: 'text-[13px]',
    metaSize: 'text-[10px]',
    tableSize: 'text-[10px]',
  },
  medium: {
    label: 'Medium',
    titleSize: 'text-[15px]',
    metaSize: 'text-[11px]',
    tableSize: 'text-[12px]',
  },
  large: {
    label: 'Large',
    titleSize: 'text-[17px]',
    metaSize: 'text-[12px]',
    tableSize: 'text-[14px]',
  },
};

function formatPrintDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatWeight(val: number): string {
  return Number.isInteger(val) && val === 0 ? '0' : val.toFixed(1);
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

  // Debounced autocomplete for Tanggal File
  const [dateSuggestions, setDateSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchingDates, setSearchingDates] = useState(false);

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

      // Default Tanggal File remains blank; auto-select Branch if only 1 exists
      setFilter((prev) => ({
        ...prev,
        branchName:
          prev.branchName ||
          (filterOpts.branchNames.length === 1 ? filterOpts.branchNames[0] : ''),
      }));
    });
  }, [refreshToken]);

  // Debounce query when user stops typing Tanggal File (350ms)
  useEffect(() => {
    if (!showSuggestions) return;
    const timer = setTimeout(async () => {
      setSearchingDates(true);
      try {
        const list = await window.electronAPI.searchFileDateTags(filter.fileDateTag);
        setDateSuggestions(list);
      } finally {
        setSearchingDates(false);
      }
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

  const handlePrint = () => {
    window.print();
  };

  const fontCfg = FONT_PRESETS[fontPreset];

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
          {showSuggestions && (
            <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {searchingDates ? (
                <div className="px-3 py-2 text-xs text-slate-500">Mencari tanggal...</div>
              ) : dateSuggestions.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-500">
                  Tidak ada tanggal file yang cocok.
                </div>
              ) : (
                dateSuggestions.map((tag) => (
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
                ))
              )}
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
          <label className="mb-1 block text-xs font-medium text-slate-600">Cabang (BranchName)</label>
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

        {/* Font Size Presets */}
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
            onClick={handlePrint}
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
        {report.groups.length === 0 ? (
          <div className="no-print w-full max-w-md rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Tidak ada data snapshot yang cocok dengan filter laporan ini.
          </div>
        ) : (
          <div
            id="pos-receipt-print"
            className={`w-full max-w-[360px] border border-dashed border-black bg-white p-3 font-mono text-black ${fontCfg.tableSize}`}
          >
            <div className="mb-2 text-center leading-snug">
              <div className={`font-bold tracking-wider ${fontCfg.titleSize}`}>
                INVENTORY REPORT
              </div>
              <div className={`mt-1 space-y-0.5 ${fontCfg.metaSize}`}>
                <div>Cabang: {report.branchLabel}</div>
                <div>Stock Date: {report.stockDateLabel}</div>
                <div>Print Date: {formatPrintDate(report.generatedAt)}</div>
              </div>
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            <div className="space-y-2.5">
              {report.groups.map((grp) => (
                <table
                  key={grp.kelompok}
                  className={`w-full table-fixed border-collapse border border-black ${fontCfg.tableSize}`}
                >
                  <colgroup>
                    <col style={{ width: '44%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '24%' }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-black">
                      <th className="border-r border-black px-1 py-0.5 text-left font-bold">
                        GENRE
                      </th>
                      <th className="border-r border-black px-1 py-0.5 text-right font-bold">
                        BRCD
                      </th>
                      <th className="border-r border-black px-1 py-0.5 text-right font-bold">
                        QTY
                      </th>
                      <th className="px-1 py-0.5 text-right font-bold">WEIGHT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grp.rows.map((row) => (
                      <tr key={row.genre} className="border-b border-dashed border-black">
                        <td className="truncate border-r border-black px-1 py-0.5">
                          {row.genre}
                        </td>
                        <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                          {row.brcd}
                        </td>
                        <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                          {row.qty}
                        </td>
                        <td className="px-1 py-0.5 text-right tabular-nums">
                          {formatWeight(row.weight)}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t border-black font-bold">
                      <td className="truncate border-r border-black px-1 py-0.5">
                        ^{grp.kelompok}
                      </td>
                      <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                        {grp.subtotalBrcd}
                      </td>
                      <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                        {grp.subtotalQty}
                      </td>
                      <td className="px-1 py-0.5 text-right tabular-nums">
                        {formatWeight(grp.subtotalWeight)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ))}
            </div>

            {report.groups.length > 1 && (
              <>
                <div className="my-2 border-t border-dashed border-black" />
                <table
                  className={`w-full table-fixed border-collapse border border-black font-bold ${fontCfg.tableSize}`}
                >
                  <colgroup>
                    <col style={{ width: '44%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '24%' }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="border-r border-black px-1 py-0.5">GRAND TOTAL</td>
                      <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                        {report.grandTotalBrcd}
                      </td>
                      <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                        {report.grandTotalQty}
                      </td>
                      <td className="px-1 py-0.5 text-right tabular-nums">
                        {formatWeight(report.grandTotalWeight)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
