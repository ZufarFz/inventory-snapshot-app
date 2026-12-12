import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Lock,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type {
  RuntimeContextInfo,
  UploadProgressEvent,
  WatchFolderFile,
} from '../../shared/types';
import { formatBytes, formatTimestamp } from '../format';

interface WatchTabProps {
  watchFolders: string[];
  runtimeContext: RuntimeContextInfo;
  refreshToken: number;
  onUploadComplete: () => Promise<void>;
}

export const WatchTab: React.FC<WatchTabProps> = ({
  watchFolders,
  runtimeContext,
  refreshToken,
  onUploadComplete,
}) => {
  const [files, setFiles] = useState<WatchFolderFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgressEvent | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isWeb = runtimeContext.runtime === 'web';

  const scan = async () => {
    setLoading(true);
    try {
      const list = await window.electronAPI.scanWatchFolder();
      setFiles(list);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memindai folder pantauan.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void scan();
  }, [watchFolders, refreshToken]);

  useEffect(() => {
    const unsub = window.electronAPI.onUploadProgress((evt) => {
      setProgress(evt);
    });
    return unsub;
  }, []);

  const handleUploadSingle = async (file: WatchFolderFile) => {
    setUploading(true);
    setMessage(null);
    try {
      const saved = await window.electronAPI.uploadFile(file.file_path);
      setMessage({
        type: 'success',
        text: `Berhasil menyimpan ${saved.file_name} (${saved.row_count.toLocaleString('id-ID')} baris).`,
      });
      await scan();
      await onUploadComplete();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : `Gagal upload ${file.file_name}.`,
      });
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const handleBatch = async (targets: WatchFolderFile[], label: string) => {
    if (targets.length === 0) return;

    setUploading(true);
    setMessage(null);
    try {
      const res = await window.electronAPI.uploadBatch(targets.map((f) => f.file_path));
      if (res.failed.length > 0) {
        setMessage({
          type: 'error',
          text: `${res.uploaded.length} file berhasil, ${res.failed.length} gagal: ${res.failed[0].error}`,
        });
      } else {
        setMessage({
          type: 'success',
          text: `${res.uploaded.length} file ${label} berhasil diproses ke SQLite.`,
        });
      }
      await scan();
      await onUploadComplete();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : `Gagal memproses batch ${label}.`,
      });
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const processUploadResult = async (
    res: { uploaded: Array<{ file_name: string; row_count: number }>; failed: Array<{ filePath: string; error: string }> } | null,
  ) => {
    if (!res) return;
    if (res.failed.length > 0) {
      setMessage({
        type: 'error',
        text: `${res.uploaded.length} file berhasil, ${res.failed.length} gagal: ${res.failed[0].error}`,
      });
    } else if (res.uploaded.length > 0) {
      setMessage({
        type: 'success',
        text: `${res.uploaded.length} file berhasil diunggah ke database Host.`,
      });
    }
    await scan();
    await onUploadComplete();
  };

  const handleManualUploadClick = async () => {
    if (isWeb) {
      fileInputRef.current?.click();
      return;
    }
    setUploading(true);
    setMessage(null);
    try {
      const res = await window.electronAPI.uploadPickedOrBrowserFiles();
      await processUploadResult(res);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah file.',
      });
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const handleBrowserFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selected.length === 0) return;

    setUploading(true);
    setMessage(null);
    try {
      const res = await window.electronAPI.uploadPickedOrBrowserFiles(selected);
      await processUploadResult(res);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunggah file dari browser.',
      });
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const newFiles = files.filter((f) => f.status === 'new');
  const updateFiles = files.filter((f) => f.status === 'reupload_recommended');
  const lockedCount = files.filter((f) => f.status === 'locked').length;

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,.xls,.csv,.tsv,.ods"
        onChange={handleBrowserFilesSelected}
        className="hidden"
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Deteksi File Export & Upload</h2>
            {watchFolders.length === 0 && (
              <p className="mt-0.5 text-sm text-amber-700">
                Folder pantauan Host belum dikonfigurasi. Gunakan tombol Upload File Manual untuk mengunggah snapshot langsung.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualUploadClick}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              <FileUp className="h-4 w-4" />
              Pilih & Upload File
            </button>
            <button
              type="button"
              onClick={scan}
              disabled={loading || uploading || watchFolders.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Scan Ulang
            </button>
            {updateFiles.length > 0 && (
              <button
                type="button"
                onClick={() => handleBatch(updateFiles, 'update')}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                Update Semua ({updateFiles.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => handleBatch(newFiles, 'baru')}
              disabled={uploading || newFiles.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              Upload Semua File Baru ({newFiles.length})
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
            <span className="font-semibold tabular-nums">{newFiles.length}</span> File Baru / Siap Diupload
          </div>
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
            <span className="font-semibold tabular-nums">{updateFiles.length}</span> Direkomendasikan Upload Ulang
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700">
            <span className="font-semibold tabular-nums">{lockedCount}</span> Sudah Sama / Terkunci
          </div>
        </div>
      </div>

      {progress && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center justify-between text-sm font-medium text-blue-900">
            <span>{progress.message ?? `Memproses ${progress.fileName}...`}</span>
            {progress.totalRows > 0 && (
              <span className="tabular-nums">
                {progress.processedRows.toLocaleString('id-ID')} /{' '}
                {progress.totalRows.toLocaleString('id-ID')} baris
              </span>
            )}
          </div>
          {progress.totalRows > 0 && (
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-200">
              <div
                className="h-full bg-blue-600 transition-all"
                style={{
                  width: `${Math.min(100, Math.round((progress.processedRows / progress.totalRows) * 100))}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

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
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Nama File</th>
                <th className="whitespace-nowrap px-4 py-3">Jenis / Tanggal</th>
                <th className="whitespace-nowrap px-4 py-3">Ukuran</th>
                <th className="whitespace-nowrap px-4 py-3">Date Modified</th>
                <th className="whitespace-nowrap px-4 py-3">Disimpan di DB</th>
                <th className="whitespace-nowrap px-4 py-3">Status</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {files.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    {watchFolders.length > 0
                      ? 'Tidak ada file .xlsx, .xls, .csv, .tsv, atau .ods di folder pantauan Host.'
                      : 'Belum ada file di folder pantauan. Klik "Pilih & Upload File" untuk mengunggah file dari komputer ini.'}
                  </td>
                </tr>
              ) : (
                files.map((file) => (
                  <tr key={file.file_path} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="whitespace-nowrap font-medium text-slate-900">
                        {file.file_name}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      <span className="font-mono text-xs">
                        {file.file_type_prefix || '-'} / {file.file_date_tag || '-'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600 tabular-nums">
                      {formatBytes(file.size_bytes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatTimestamp(file.date_modified)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {file.existing ? (
                        <div>
                          <div className="tabular-nums">{formatTimestamp(file.existing.created_at)}</div>
                          <div className="text-[11px] text-slate-400">
                            {file.existing.row_count.toLocaleString('id-ID')} baris
                          </div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {file.status === 'new' && (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          Baru / Siap Diupload
                        </span>
                      )}
                      {file.status === 'reupload_recommended' && (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          Perlu Upload Ulang
                        </span>
                      )}
                      {file.status === 'locked' && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          <Lock className="h-3 w-3" /> Terkunci
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {file.status === 'locked' ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Terkunci
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => handleUploadSingle(file)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
                            file.status === 'reupload_recommended'
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-blue-600 hover:bg-blue-700'
                          }`}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {file.status === 'reupload_recommended' ? 'Upload Ulang' : 'Upload Now'}
                        </button>
                      )}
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
