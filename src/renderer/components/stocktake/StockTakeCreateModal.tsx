import React, { useState } from 'react';
import { Play, X } from 'lucide-react';
import type { UploadedFileRecord } from '../../../shared/types';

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
