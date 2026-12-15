import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Download, History } from 'lucide-react';
import type { ComparisonResult, UploadedFileRecord } from '../../shared/types';
import { CompareResultsTable } from './CompareResultsTable';
import { DateTagAutocomplete } from './DateTagAutocomplete';
import { ItemHistoryPanel } from './ItemHistoryPanel';

interface CompareTabProps {
  refreshToken: number;
}

function findMatchingFile(
  files: UploadedFileRecord[],
  prefix: string,
  dateTag: string,
): UploadedFileRecord | undefined {
  const cleanPrefix = prefix.trim().toUpperCase();
  const cleanDate = dateTag.trim().toUpperCase();
  return files
    .filter(
      (f) =>
        (f.file_type_prefix ?? '').trim().toUpperCase() === cleanPrefix &&
        (f.file_date_tag ?? '').trim().toUpperCase() === cleanDate,
    )
    .sort((a, b) => b.date_modified - a.date_modified)[0];
}

export const CompareTab: React.FC<CompareTabProps> = ({ refreshToken }) => {
  const [mode, setMode] = useState<'compare' | 'history'>('compare');
  const [files, setFiles] = useState<UploadedFileRecord[]>([]);
  const [prefixes, setPrefixes] = useState<string[]>([]);

  const [prefix, setPrefix] = useState('');
  const [dateTagA, setDateTagA] = useState('');
  const [dateTagB, setDateTagB] = useState('');
  const [compareFilter, setCompareFilter] = useState('');
  const [comparedPair, setComparedPair] = useState<{ fileIdA: number; fileIdB: number } | null>(
    null,
  );
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      window.electronAPI.listUploadedFiles(),
      window.electronAPI.getFilterOptions(),
    ]).then(([list, opts]) => {
      setFiles(list);
      setPrefixes(opts.fileTypePrefixes);
    });
  }, [refreshToken]);

  const canCompare = Boolean(prefix.trim() && dateTagA.trim() && dateTagB.trim()) && !comparing;

  const handleCompare = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prefix.trim() || !dateTagA.trim() || !dateTagB.trim()) return;

    setCompareError(null);
    setExportMessage(null);

    const fileA = findMatchingFile(files, prefix, dateTagA);
    if (!fileA) {
      setComparison(null);
      setComparedPair(null);
      setCompareError(`File untuk Prefix "${prefix}" tanggal "${dateTagA.trim()}" tidak ditemukan.`);
      return;
    }

    const fileB = findMatchingFile(files, prefix, dateTagB);
    if (!fileB) {
      setComparison(null);
      setComparedPair(null);
      setCompareError(`File untuk Prefix "${prefix}" tanggal "${dateTagB.trim()}" tidak ditemukan.`);
      return;
    }

    setComparing(true);
    try {
      const res = await window.electronAPI.compareSnapshots(fileA.id, fileB.id, compareFilter);
      setComparedPair({ fileIdA: fileA.id, fileIdB: fileB.id });
      setComparison(res);
    } finally {
      setComparing(false);
    }
  };

  const handleExportComparison = async () => {
    if (!comparedPair) return;
    const res = await window.electronAPI.exportComparison(
      comparedPair.fileIdA,
      comparedPair.fileIdB,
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
          <form
            onSubmit={handleCompare}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Prefix (Jenis) <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">-- Pilih Prefix --</option>
                  {prefixes.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <DateTagAutocomplete
                label="Tanggal File A"
                required
                value={dateTagA}
                refreshToken={refreshToken}
                onChange={setDateTagA}
                inputClassName="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              />

              <DateTagAutocomplete
                label="Tanggal File B"
                required
                value={dateTagB}
                refreshToken={refreshToken}
                onChange={setDateTagB}
                inputClassName="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
              />

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Filter Code / SKU (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Cari Code / SKU..."
                  value={compareFilter}
                  onChange={(e) => setCompareFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  disabled={!canCompare}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  {comparing ? 'Membandingkan...' : 'Bandingkan'}
                </button>
                <button
                  type="button"
                  disabled={!comparison || comparison.rows.length === 0}
                  onClick={handleExportComparison}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Export
                </button>
              </div>
            </div>

            {compareError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {compareError}
              </div>
            )}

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
          </form>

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
