import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, Tags, Upload } from 'lucide-react';
import type {
  GenreImportPreview,
  GenreQueryResult,
  RuntimeContextInfo,
} from '../../shared/types';
import { GenrePreviewModal } from './GenrePreviewModal';
import { GenreTable } from './GenreTable';

const PAGE_SIZE = 50;

export interface GenreCacheState {
  key: string;
  search: string;
  selectedGroup: string;
  page: number;
  data: GenreQueryResult;
}

interface GenreTabProps {
  cache: GenreCacheState | null;
  cacheVersion: number;
  runtimeContext: RuntimeContextInfo;
  canImport: boolean;
  onUpdateCache: (next: GenreCacheState) => void;
  onGenreDataChanged: () => void;
}

export const GenreTab: React.FC<GenreTabProps> = ({
  cache,
  cacheVersion,
  runtimeContext,
  canImport,
  onUpdateCache,
  onGenreDataChanged,
}) => {
  const [search, setSearch] = useState(cache?.search ?? '');
  const [selectedGroup, setSelectedGroup] = useState(cache?.selectedGroup ?? '');
  const [page, setPage] = useState(cache?.page ?? 1);
  const [data, setData] = useState<GenreQueryResult | null>(cache?.data ?? null);
  const [loading, setLoading] = useState(false);

  const [preview, setPreview] = useState<GenreImportPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isWeb = runtimeContext.runtime === 'web';
  const buildKey = (s: string, g: string, p: number, v: number) => `${s}||${g}||${p}||${v}`;

  useEffect(() => {
    const targetKey = buildKey(search, selectedGroup, page, cacheVersion);
    if (cache && cache.key === targetKey) {
      setData(cache.data);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await window.electronAPI.queryGenreMappings(
          search,
          selectedGroup,
          page,
          PAGE_SIZE,
        );
        setData(res);
        onUpdateCache({
          key: targetKey,
          search,
          selectedGroup,
          page: res.page,
          data: res,
        });
      } finally {
        setLoading(false);
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [search, selectedGroup, page, cacheVersion]);

  const handleOpenPreview = async () => {
    if (!canImport) return;
    if (isWeb) {
      fileInputRef.current?.click();
      return;
    }

    setPreviewLoading(true);
    setMessage(null);
    try {
      const res = await window.electronAPI.previewGenreImport();
      if (res) setPreview(res);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel genre.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleBrowserFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPreviewLoading(true);
    setMessage(null);
    try {
      const res = await window.electronAPI.previewGenreImport(file);
      if (res) setPreview(res);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel genre.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    setSavingImport(true);
    setMessage(null);
    try {
      const saved = await window.electronAPI.confirmGenreImport(
        preview.filePath,
        preview.fileName,
      );
      setPreview(null);
      setSearch('');
      setSelectedGroup('');
      setPage(1);
      setMessage({
        type: 'success',
        text: `Berhasil menyimpan ${saved.fileName}: ${saved.totalGenres.toLocaleString('id-ID')} genre dalam ${saved.totalGroups.toLocaleString('id-ID')} kelompok.`,
      });
      onGenreDataChanged();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data genre.',
      });
    } finally {
      setSavingImport(false);
    }
  };

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const groups = data?.groups ?? [];
  const totalGroups = data?.totalGroups ?? 0;

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.tsv,.ods"
        onChange={handleBrowserFileSelected}
        className="hidden"
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pendataan Genre & Kelompok</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Import file Excel pola 3 baris (<span className="font-mono">^Kelompok(Value:0)</span>, daftar genre dipisah koma, dan baris <span className="font-mono">EmplWeight</span> diabaikan). Preview perbedaan tampil sebelum disimpan.
            </p>
          </div>
          {canImport ? (
            <button
              type="button"
              onClick={handleOpenPreview}
              disabled={previewLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {previewLoading ? 'Membaca File...' : 'Import Excel Genre'}
            </button>
          ) : (
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
              Mode baca saja (Import khusus Admin)
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari genre atau kelompok..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={selectedGroup}
            onChange={(e) => {
              setPage(1);
              setSelectedGroup(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">Semua Kelompok ({totalGroups})</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm text-slate-700">
            <Tags className="h-4 w-4 text-blue-600" />
            <span>
              Total: <span className="font-semibold text-slate-900 tabular-nums">{total.toLocaleString('id-ID')}</span> genre
              {loading && ' (memuat...)'}
            </span>
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            message.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <GenreTable
        rows={rows}
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        loading={loading}
        onChangePage={setPage}
      />

      {preview && (
        <GenrePreviewModal
          preview={preview}
          savingImport={savingImport}
          onClose={() => setPreview(null)}
          onConfirm={handleConfirmImport}
        />
      )}
    </div>
  );
};
