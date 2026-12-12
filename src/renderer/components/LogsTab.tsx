import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, ShieldCheck } from 'lucide-react';
import type { AuthSessionStatus, ChangeLogRecord } from '../../shared/types';
import { formatTimestamp } from '../format';

interface LogsTabProps {
  currentUser: AuthSessionStatus['user'];
  refreshToken: number;
}

const PAGE_SIZE = 50;

export const LogsTab: React.FC<LogsTabProps> = ({ currentUser, refreshToken }) => {
  const [rows, setRows] = useState<ChangeLogRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionType, setActionType] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await window.electronAPI.queryChangeLogs(
          search,
          actionType,
          page,
          PAGE_SIZE,
        );
        setRows(res.rows);
        setTotal(res.total);
        setPage(res.page);
      } finally {
        setLoading(false);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [search, actionType, page, refreshToken]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Logs Perubahan Upload & Update</h2>
            <p className="text-xs text-slate-500">
              Riwayat otomatis setiap snapshot baru dan pembaruan file stok di database
            </p>
          </div>
          {currentUser && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Login sebagai {currentUser.username} ({currentUser.role})
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama file atau path..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select
            value={actionType}
            onChange={(e) => {
              setPage(1);
              setActionType(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">Semua Aksi</option>
            <option value="UPLOAD_BARU">UPLOAD_BARU</option>
            <option value="UPDATE_DATA">UPDATE_DATA</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
          <span>
            Total: <strong className="tabular-nums">{total.toLocaleString('id-ID')}</strong> log
            {loading && ' (memuat...)'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-slate-300 bg-white p-1 disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold text-slate-600">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Waktu Catat</th>
                <th className="whitespace-nowrap px-4 py-3">Aksi</th>
                <th className="whitespace-nowrap px-4 py-3">Nama File</th>
                <th className="whitespace-nowrap px-4 py-3">Date Modified Lama ke Baru</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Baris Lama ke Baru</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan perubahan upload/update.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                      {formatTimestamp(r.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          r.action_type === 'UPDATE_DATA'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.action_type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="whitespace-nowrap font-medium text-slate-900">{r.file_name}</div>
                      <div
                        title={r.file_path}
                        className="max-w-[300px] truncate font-mono text-[11px] text-slate-400"
                      >
                        {r.file_path}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                      {r.previous_date_modified
                        ? `${formatTimestamp(r.previous_date_modified)} -> `
                        : ''}
                      {formatTimestamp(r.new_date_modified)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {r.previous_row_count !== null
                        ? `${r.previous_row_count.toLocaleString('id-ID')} -> `
                        : ''}
                      {r.new_row_count.toLocaleString('id-ID')}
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
