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
        fileDateTag: prev.fileDateTag || filterOpts.fileDateTags[0] || '',
        branchName:
          prev.branchName ||
          (filterOpts.branchNames.length === 1 ? filterOpts.branchNames[0] : ''),
      }));
    });
  }, [refreshToken]);

  const handleGo = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!filter.fileDateTag) return;
    setLoading(true);
    try {
      const res = await window.electronAPI.getGenreReport(filter);
      setReport(res);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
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
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Tanggal File (tanpa prefix) <span className="text-rose-600">*</span>
          </label>
          <select
            required
            value={filter.fileDateTag}
            onChange={(e) => setFilter({ ...filter, fileDateTag: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            {options.fileDateTags.length === 0 ? (
              <option value="">Belum ada file snapshot</option>
            ) : (
              options.fileDateTags.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))
            )}
          </select>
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

      <div className="flex flex-col gap-2 pt-2">
        <button
          type="submit"
          disabled={loading || !filter.fileDateTag}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {loading ? 'Memproses...' : 'Go'}
        </button>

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

  // Initial state before clicking Go: centered filter box only
  if (!report) {
    return (
      <div className="no-print flex justify-center py-6">
        <div className="w-full max-w-md">{filterForm}</div>
      </div>
    );
  }

  // After Go: Left = sticky filter panel, Right = POS receipt preview
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="no-print w-full shrink-0 lg:w-80 lg:sticky lg:top-4">{filterForm}</div>

      <div className="flex flex-1 justify-center lg:justify-start lg:pl-8">
        {report.groups.length === 0 ? (
          <div className="no-print w-full max-w-md rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Tidak ada data snapshot yang cocok dengan filter laporan ini.
          </div>
        ) : (
          <div
            id="pos-receipt-print"
            className="w-full max-w-[340px] border border-dashed border-black bg-white p-3 font-mono text-[11px] text-black"
          >
            <div className="mb-2 text-center leading-snug">
              <div className="text-[14px] font-bold tracking-wider">INVENTORY REPORT</div>
              <div className="mt-1 space-y-0.5 text-[10px]">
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
                  className="w-full table-fixed border-collapse border border-black text-[10px]"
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
                <table className="w-full table-fixed border-collapse border border-black text-[10px] font-bold">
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
