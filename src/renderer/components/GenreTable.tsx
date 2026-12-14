import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { GenreMappingRecord } from '../../shared/types';
import { formatTimestamp } from '../format';

export const GenreTable: React.FC<{
  rows: GenreMappingRecord[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  onChangePage: (page: number) => void;
}> = ({ rows, total, page, pageSize, loading, onChangePage }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
        <span>
          Menampilkan {rows.length} dari {total.toLocaleString('id-ID')} genre
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => onChangePage(Math.max(1, page - 1))}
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
            onClick={() => onChangePage(Math.min(totalPages, page + 1))}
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
                  Belum ada data genre. Klik tombol <strong>Import Excel Genre</strong> untuk
                  mengunggah file.
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-xs text-slate-400 tabular-nums">
                    {(page - 1) * pageSize + idx + 1}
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
  );
};
