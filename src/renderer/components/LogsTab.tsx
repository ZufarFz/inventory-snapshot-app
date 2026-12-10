import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Lock,
  Search,
} from 'lucide-react';
import type { ChangeLogRecord } from '../../shared/types';
import { formatTimestamp } from '../format';

interface LogsTabProps {
  username: string | null;
  onUsernameUpdated: (nextUsername: string | null) => void;
  onLockAndClose: () => Promise<void>;
}

const PAGE_SIZE = 50;

export const LogsTab: React.FC<LogsTabProps> = ({
  username,
  onUsernameUpdated,
  onLockAndClose,
}) => {
  const [rows, setRows] = useState<ChangeLogRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionType, setActionType] = useState('');
  const [loading, setLoading] = useState(false);

  // Change account form
  const [showChangePass, setShowChangePass] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(username ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [passNotice, setPassNotice] = useState<string | null>(null);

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
  }, [search, actionType, page]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassNotice(null);
    try {
      const next = await window.electronAPI.changeLogsPassword(
        currentPassword,
        newUsername || username || '',
        newPassword,
      );
      onUsernameUpdated(next.username);
      setCurrentPassword('');
      setNewPassword('');
      setShowChangePass(false);
      setPassNotice('Username/password berhasil diperbarui.');
    } catch (err) {
      setPassNotice(err instanceof Error ? err.message : 'Gagal mengubah password.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">Logs Perubahan Upload & Update</h2>
            {username && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                Admin: {username}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNewUsername(username ?? '');
                setShowChangePass((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Ubah Akun
            </button>
            <button
              type="button"
              onClick={onLockAndClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" />
              Kunci & Tutup Tab
            </button>
          </div>
        </div>

        {showChangePass && (
          <form
            onSubmit={handleChangePassword}
            className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4"
          >
            <input
              type="password"
              required
              placeholder="Password saat ini"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Username baru"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="password"
              required
              minLength={4}
              placeholder="Password baru (min. 4)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Simpan Akun Baru
            </button>
          </form>
        )}

        {passNotice && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            {passNotice}
          </div>
        )}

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
            Total: <strong>{total.toLocaleString('id-ID')}</strong> log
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
            <span>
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
                <th className="whitespace-nowrap px-4 py-3">Date Modified Lama → Baru</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Baris Lama → Baru</th>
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
                        ? `${formatTimestamp(r.previous_date_modified)} → `
                        : ''}
                      {formatTimestamp(r.new_date_modified)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {r.previous_row_count !== null
                        ? `${r.previous_row_count.toLocaleString('id-ID')} → `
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
