import React from 'react';
import { AlertTriangle, CheckCircle2, Lock, Upload } from 'lucide-react';
import type { UploadProgressEvent, WatchFolderFile } from '../../shared/types';
import { formatBytes, formatTimestamp } from '../format';

export const WatchStatusBanners: React.FC<{
  progress: UploadProgressEvent | null;
  message: { type: 'success' | 'error'; text: string } | null;
}> = ({ progress, message }) => (
  <>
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
  </>
);

export const WatchFilesTable: React.FC<{
  files: WatchFolderFile[];
  hasWatchFolders: boolean;
  uploading: boolean;
  onUploadSingle: (file: WatchFolderFile) => void;
}> = ({ files, hasWatchFolders, uploading, onUploadSingle }) => (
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
                {hasWatchFolders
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
                      onClick={() => onUploadSingle(file)}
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
);
