import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Tags,
  Upload,
  X,
} from 'lucide-react';
import type {
  GenreImportPreview,
  GenreQueryResult,
  RuntimeContextInfo,
} from '../../shared/types';
import { formatTimestamp } from '../format';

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
      if (res) {
        setPreview(res);
      }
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
      if (res) {
        setPreview(res);
      }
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
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const hasDiff =
    preview !== null &&
    (preview.added.length > 0 || preview.removed.length > 0 || preview.changed.length > 0);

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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
          <span>
            Menampilkan {rows.length} dari {total.toLocaleString('id-ID')} genre
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="w-16 px-4 py-3">#</th>
                <th className="px-4 py-3">Genre</th>
                <th className="px-4 py-3">Kelompok</th>
                <th className="px-4 py-3">Terakhir Diperbarui</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Belum ada data genre. Klik tombol <strong>Import Excel Genre</strong> untuk mengunggah file.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-xs text-slate-400 tabular-nums">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{r.genre}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                        {r.kelompok}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 tabular-nums">
                      {formatTimestamp(r.updated_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview Import / Diff Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {preview.isFirstImport ? 'Preview Import Genre' : 'Preview Perubahan Genre'}
                </h3>
                <p className="text-xs text-slate-500">
                  File: <span className="font-mono text-slate-700">{preview.fileName}</span> ({preview.totalIncomingGenres.toLocaleString('id-ID')} genre, {preview.totalIncomingGroups} kelompok)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs">
              <div className="rounded-lg bg-emerald-100/70 px-3 py-2 text-emerald-900">
                Ditambahkan: <strong>{preview.added.length.toLocaleString('id-ID')}</strong>
              </div>
              <div className="rounded-lg bg-amber-100/70 px-3 py-2 text-amber-900">
                Diubah Kelompok: <strong>{preview.changed.length.toLocaleString('id-ID')}</strong>
              </div>
              <div className="rounded-lg bg-rose-100/70 px-3 py-2 text-rose-900">
                Dihapus: <strong>{preview.removed.length.toLocaleString('id-ID')}</strong>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-5 space-y-4 text-xs">
              {!hasDiff ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  Tidak ada perbedaan antara file baru dengan data genre yang sudah tersimpan.
                </div>
              ) : (
                <>
                  {preview.changed.length > 0 && (
                    <div>
                      <h4 className="mb-2 font-semibold text-amber-800">
                        Diubah Kelompok ({preview.changed.length})
                      </h4>
                      <div className="overflow-hidden rounded-lg border border-amber-200">
                        <table className="min-w-full divide-y divide-amber-100">
                          <thead className="bg-amber-50 text-left">
                            <tr>
                              <th className="px-3 py-2">Genre</th>
                              <th className="px-3 py-2">Kelompok Lama ke Baru</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-amber-50">
                            {preview.changed.map((c) => (
                              <tr key={c.genre}>
                                <td className="px-3 py-1.5 font-mono font-medium">{c.genre}</td>
                                <td className="px-3 py-1.5">
                                  {c.oldGroup} ke <strong>{c.newGroup}</strong>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {preview.added.length > 0 && (
                    <div>
                      <h4 className="mb-2 font-semibold text-emerald-800">
                        Ditambahkan ({preview.added.length})
                      </h4>
                      <div className="overflow-hidden rounded-lg border border-emerald-200">
                        <table className="min-w-full divide-y divide-emerald-100">
                          <thead className="bg-emerald-50 text-left">
                            <tr>
                              <th className="px-3 py-2">Genre</th>
                              <th className="px-3 py-2">Kelompok</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-50">
                            {preview.added.slice(0, 300).map((a) => (
                              <tr key={a.genre}>
                                <td className="px-3 py-1.5 font-mono font-medium">{a.genre}</td>
                                <td className="px-3 py-1.5">{a.kelompok}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {preview.added.length > 300 && (
                          <div className="bg-emerald-50 px-3 py-1.5 text-emerald-800">
                            ...dan {preview.added.length - 300} genre lainnya.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {preview.removed.length > 0 && (
                    <div>
                      <h4 className="mb-2 font-semibold text-rose-800">
                        Dihapus ({preview.removed.length})
                      </h4>
                      <div className="overflow-hidden rounded-lg border border-rose-200">
                        <table className="min-w-full divide-y divide-rose-100">
                          <thead className="bg-rose-50 text-left">
                            <tr>
                              <th className="px-3 py-2">Genre</th>
                              <th className="px-3 py-2">Kelompok Lama</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-rose-50">
                            {preview.removed.slice(0, 300).map((r) => (
                              <tr key={r.genre}>
                                <td className="px-3 py-1.5 font-mono font-medium">{r.genre}</td>
                                <td className="px-3 py-1.5">{r.kelompok}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {preview.removed.length > 300 && (
                          <div className="bg-rose-50 px-3 py-1.5 text-rose-800">
                            ...dan {preview.removed.length - 300} genre lainnya.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setPreview(null)}
                disabled={savingImport}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={savingImport}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {savingImport ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
