import React, { useState } from 'react';
import { ClipboardList, Lock, Play, Plus, ScanBarcode, X } from 'lucide-react';
import type { StockTakeSession, UploadedFileRecord } from '../../../shared/types';
import { formatTimestamp } from '../../format';

export const StockTakeTopBar: React.FC<{
  topTab: 'scan' | 'list';
  isAdmin: boolean;
  hasActiveSession: boolean;
  onChangeTopTab: (tab: 'scan' | 'list') => void;
  onOpenCreate: () => void;
}> = ({ topTab, isAdmin, hasActiveSession, onChangeTopTab, onOpenCreate }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => onChangeTopTab('scan')}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
          topTab === 'scan'
            ? 'bg-blue-600 text-white'
            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <ScanBarcode className="h-4 w-4" />
        Scan Barcode
      </button>
      {isAdmin && (
        <button
          type="button"
          onClick={() => onChangeTopTab('list')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
            topTab === 'list'
              ? 'bg-blue-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Daftar Stock Take
        </button>
      )}
    </div>

    {isAdmin && !hasActiveSession && (
      <button
        type="button"
        onClick={onOpenCreate}
        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Plus className="h-4 w-4" />
        New Stock Take
      </button>
    )}
  </div>
);

export function stripFileExt(name: string): string {
  return name.replace(/\.(xlsx|xls|csv)$/i, '');
}

export function formatSessionLabel(session: StockTakeSession): {
  primary: string;
  secondaryFile: string | null;
} {
  const fileBase = stripFileExt(session.file_name);
  const cleanTitle = stripFileExt((session.title ?? '').trim());
  const isRedundant =
    !cleanTitle ||
    cleanTitle.toLowerCase() === fileBase.toLowerCase() ||
    cleanTitle.toLowerCase() === `stock take ${fileBase.toLowerCase()}`;
  return isRedundant
    ? { primary: fileBase, secondaryFile: null }
    : { primary: cleanTitle, secondaryFile: fileBase };
}

export const StockTakeActiveBanner: React.FC<{
  session: StockTakeSession;
  isAdmin: boolean;
  onCloseSession: () => void;
}> = ({ session, isAdmin, onCloseSession }) => {
  const { primary, secondaryFile } = formatSessionLabel(session);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
            Sesi Aktif
          </span>
          <h2 className="text-sm font-bold text-slate-900">{primary}</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {secondaryFile && (
            <>
              <span className="font-mono text-slate-700">{secondaryFile}</span> •{' '}
            </>
          )}
          Dibuat: {formatTimestamp(session.created_at)}
        </p>
      </div>

      {isAdmin && (
        <button
          type="button"
          onClick={onCloseSession}
          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
        >
          <Lock className="h-3.5 w-3.5" />
          Tutup Sesi
        </button>
      )}
    </div>
  );
};

export const StockTakeCreateModal: React.FC<{
  files: UploadedFileRecord[];
  creating: boolean;
  onClose: () => void;
  onCreate: (uploadedFileId: number, title?: string) => Promise<void>;
}> = ({ files, creating, onClose, onCreate }) => {
  const [selectedFileId, setSelectedFileId] = useState<number | ''>(files[0]?.id ?? '');
  const [title, setTitle] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFileId) return;
    await onCreate(Number(selectedFileId), title.trim() || undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Play className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">Mulai Sesi Stock Take Baru</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Pilih File Snapshot <span className="text-rose-600">*</span>
            </label>
            <select
              value={selectedFileId}
              onChange={(e) => setSelectedFileId(e.target.value ? Number(e.target.value) : '')}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Pilih File Snapshot --</option>
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.file_name} ({f.row_count.toLocaleString('id-ID')} baris)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nama / Catatan Sesi (Opsional)
            </label>
            <input
              type="text"
              placeholder="Contoh: Stock Take Pagi..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={creating || !selectedFileId}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {creating ? 'Memulai...' : 'Mulai Stock Take'}
          </button>
        </div>
      </form>
    </div>
  );
};
