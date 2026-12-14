import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { InventorySnapshotRow } from '../../shared/types';
import { formatNumber } from '../format';

const DISPLAY_COLUMNS = [
  'File',
  'BranchName',
  'Warehouse',
  'Code',
  'Genre',
  'Metal',
  'Category',
  'SKU',
  'Weight',
] as const;

function stripFileExtension(fileName?: string): string {
  if (!fileName) return '-';
  return fileName.replace(/\.[^.]+$/, '');
}

export const SnapshotsTable: React.FC<{
  rows: InventorySnapshotRow[];
  total: number;
  page: number;
  pageSize: number;
  hasQueried: boolean;
  loading: boolean;
  onPageChange: (nextPage: number, nextPageSize?: number) => void;
}> = ({ rows, total, page, pageSize, hasQueried, loading, onPageChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <div>
          Total cocok:{' '}
          <span className="font-semibold text-slate-900">{total.toLocaleString('id-ID')}</span> baris
          {loading && <span className="ml-2 text-blue-600">(Memuat...)</span>}
        </div>
        <div className="flex items-center gap-2">
          <span>Baris/halaman:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageChange(1, Number(e.target.value))}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={250}>250</option>
          </select>
          <button
            type="button"
            disabled={!hasQueried || page <= 1 || loading}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span>
            Hal {page} / {totalPages.toLocaleString('id-ID')}
          </span>
          <button
            type="button"
            disabled={!hasQueried || page >= totalPages || loading}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center rounded border border-slate-300 bg-white p-1 hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold text-slate-600">
            <tr>
              {DISPLAY_COLUMNS.map((col) => (
                <th
                  key={col}
                  className={`whitespace-nowrap px-3 py-2.5 ${col === 'Weight' ? 'text-right' : ''}`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!hasQueried ? (
              <tr>
                <td
                  colSpan={DISPLAY_COLUMNS.length}
                  className="px-4 py-12 text-center text-sm text-slate-500"
                >
                  Atur filter di atas lalu klik tombol <strong>Go</strong> untuk menampilkan data
                  snapshot.
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={DISPLAY_COLUMNS.length}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  Tidak ada data yang cocok dengan filter.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-blue-700">
                    {stripFileExtension(row.file_name)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.BranchName ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.Warehouse ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-900">
                    {row.Code ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.Genre ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.Metal ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.Category ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{row.SKU ?? '-'}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-900">
                    {formatNumber(row.Weight)}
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
