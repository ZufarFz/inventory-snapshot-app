import React from 'react';
import {
  Database,
  DownloadCloud,
  FolderOpen,
  FolderPlus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { DatabaseInfo, UpdateStatusEvent } from '../../../shared/types';
import { formatBytes } from '../../format';

export const DatabaseWatchCard: React.FC<{
  dbInfo: DatabaseInfo | null;
  watchFolders: string[];
  isHostDesktop: boolean;
  onAddWatchFolder: () => void;
  onRemoveWatchFolder: (folder: string) => void;
}> = ({
  dbInfo,
  watchFolders,
  isHostDesktop,
  onAddWatchFolder,
  onRemoveWatchFolder,
}) => (
  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
        <Database className="h-4 w-4" />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">
          Database SQLite & Folder Pantauan
        </h2>
        <p className="text-xs text-slate-500">Penyimpanan database Host (WAL mode)</p>
      </div>
    </div>

    {dbInfo && (
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Lokasi File DB:</dt>
          <dd className="break-all text-right font-mono text-xs text-slate-800">
            {dbInfo.dbPath}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Ukuran Database:</dt>
          <dd className="font-medium text-slate-900 tabular-nums">
            {formatBytes(dbInfo.sizeBytes)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Total File Terupload:</dt>
          <dd className="font-medium text-slate-900 tabular-nums">
            {dbInfo.uploadedFilesCount.toLocaleString('id-ID')}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Total Baris Snapshot:</dt>
          <dd className="font-medium text-slate-900 tabular-nums">
            {dbInfo.totalSnapshotRows.toLocaleString('id-ID')}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Versi Skema:</dt>
          <dd className="font-medium text-slate-900 tabular-nums">v{dbInfo.schemaVersion}</dd>
        </div>
      </dl>
    )}

    {isHostDesktop && (
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={() => window.electronAPI.openDataFolder()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <FolderOpen className="h-4 w-4" />
          Buka Folder Database
        </button>
        <button
          type="button"
          onClick={onAddWatchFolder}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <FolderPlus className="h-4 w-4" />
          Tambah Folder Pantauan
        </button>
      </div>
    )}

    {watchFolders.length > 0 && (
      <div className="space-y-1">
        <p className="text-xs font-medium text-slate-500">Folder Pantauan Aktif (Host):</p>
        <div className="flex flex-wrap gap-1.5">
          {watchFolders.map((folder) => (
            <span
              key={folder}
              className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-700"
            >
              {folder}
              {isHostDesktop && (
                <button
                  type="button"
                  onClick={() => onRemoveWatchFolder(folder)}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      </div>
    )}
  </div>
);

export const AppUpdateCard: React.FC<{
  appVersion: string;
  updateStatus: UpdateStatusEvent;
  isAdmin: boolean;
  isHostDesktop: boolean;
}> = ({ appVersion, updateStatus, isAdmin, isHostDesktop }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
        <DownloadCloud className="h-4 w-4" />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Versi & Informasi Aplikasi</h2>
        <p className="text-xs text-slate-500">
          {isHostDesktop
            ? 'Pembaruan otomatis desktop via GitHub Releases'
            : 'Terhubung ke database Host melalui API LAN'}
        </p>
      </div>
    </div>

    <p className="text-sm text-slate-600">
      Versi Aplikasi Saat Ini: <span className="font-semibold text-slate-900">v{appVersion}</span>
    </p>

    {updateStatus.message && (
      <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
        {updateStatus.message}
      </div>
    )}

    {isAdmin && isHostDesktop && (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => window.electronAPI.checkForUpdates()}
          disabled={updateStatus.status === 'checking' || updateStatus.status === 'downloading'}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${updateStatus.status === 'checking' ? 'animate-spin' : ''}`}
          />
          Cek Update
        </button>
        {updateStatus.status === 'downloaded' && (
          <button
            type="button"
            onClick={() => window.electronAPI.quitAndInstallUpdate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Restart & Pasang v{updateStatus.version}
          </button>
        )}
      </div>
    )}
  </div>
);
