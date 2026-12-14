import React from 'react';
import { X } from 'lucide-react';
import type { GenreImportPreview } from '../../shared/types';

export const GenrePreviewModal: React.FC<{
  preview: GenreImportPreview;
  savingImport: boolean;
  onClose: () => void;
  onConfirm: () => void;
}> = ({ preview, savingImport, onClose, onConfirm }) => {
  const hasDiff =
    preview.added.length > 0 || preview.removed.length > 0 || preview.changed.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {preview.isFirstImport ? 'Preview Import Genre' : 'Preview Perubahan Genre'}
            </h3>
            <p className="text-xs text-slate-500">
              File: <span className="font-mono text-slate-700">{preview.fileName}</span> (
              {preview.totalIncomingGenres.toLocaleString('id-ID')} genre,{' '}
              {preview.totalIncomingGroups} kelompok)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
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
            onClick={onClose}
            disabled={savingImport}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={savingImport}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {savingImport ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>
    </div>
  );
};
