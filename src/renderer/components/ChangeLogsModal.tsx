import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Lock,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ChangeLogRecord, LogsAuthStatus } from '../../shared/types';
import { formatTimestamp } from '../format';

interface ChangeLogsModalProps {
  open: boolean;
  onClose: () => void;
}

const PAGE_SIZE = 50;

export const ChangeLogsModal: React.FC<ChangeLogsModalProps> = ({ open, onClose }) => {
  const [authStatus, setAuthStatus] = useState<LogsAuthStatus | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Change password mode
  const [showChangePass, setShowChangePass] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passNotice, setPassNotice] = useState<string | null>(null);

  // Logs data
  const [rows, setRows] = useState<ChangeLogRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionType, setActionType] = useState('');
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setAuthError(null);
    setShowChangePass(false);
    setCurrentPassword('');
    setNewUsername('');
    setNewPassword('');
    setPassNotice(null);
  };

  useEffect(() => {
    if (!open) return;
    resetForm();
    void window.electronAPI.getLogsAuthStatus().then(setAuthStatus);
  }, [open]);

  const loadLogs = async (nextSearch = search, nextAction = actionType, nextPage = page) => {
    setLoading(true);
    try {
      const res = await window.electronAPI.queryChangeLogs(
        nextSearch,
        nextAction,
        nextPage,
        PAGE_SIZE,
      );
      setRows(res.rows);
      setTotal(res.total);
      setPage(res.page);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && authStatus?.isAuthenticated) {
      const timer = setTimeout(() => {
        void loadLogs(search, actionType, page);
      }, 120);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open, authStatus?.isAuthenticated, search, actionType, page]);

  const handleCloseAndLock = async () => {
    await window.electronAPI.logoutLogs();
    setRows([]);
    setTotal(0);
    resetForm();
    onClose();
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (password !== confirmPassword) {
      setAuthError('Konfirmasi password tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      const next = await window.electronAPI.setupLogsAuth(username, password);
      setAuthStatus(next);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal membuat akun logs.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const next = await window.electronAPI.loginLogs(username, password);
      setAuthStatus(next);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassNotice(null);
    try {
      const next = await window.electronAPI.changeLogsPassword(
        currentPassword,
        newUsername || authStatus?.username || '',
        newPassword,
      );
      setAuthStatus(next);
      setCurrentPassword('');
      setNewPassword('');
      setShowChangePass(false);
      setPassNotice('Username/password berhasil diperbarui.');
    } catch (err) {
      setPassNotice(err instanceof Error ? err.message : 'Gagal mengubah password.');
    }
  };

  if (!open) return null;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Audit & Logs Perubahan Data
            </h3>
            {authStatus?.isAuthenticated && authStatus.username && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                {authStatus.username}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {authStatus?.isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setNewUsername(authStatus.username ?? '');
                  setShowChangePass((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Ubah Akun
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseAndLock}
              title="Kunci & Tutup"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!authStatus ? (
          <div className="p-8 text-center text-sm text-slate-500">Memeriksa status keamanan...</div>
        ) : !authStatus.isConfigured ? (
          <form onSubmit={handleSetup} className="mx-auto w-full max-w-sm space-y-3 p-6">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4" />
                Setup Awal Akun Logs
              </div>
              <p className="mt-1">
                Belum ada akun pengelola logs. Buat username & password Anda sendiri (disimpan terenkripsi hash <code>scrypt</code> di SQLite lokal).
              </p>
            </div>
            {authError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{authError}</div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Username</label>
              <input
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Password (min. 4 karakter)</label>
              <input
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Konfirmasi Password</label>
              <input
                type="password"
                required
                minLength={4}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan & Buka Logs'}
            </button>
          </form>
        ) : !authStatus.isAuthenticated ? (
          <form onSubmit={handleLogin} className="mx-auto w-full max-w-sm space-y-3 p-6">
            <p className="text-xs text-slate-600">
              Masukkan username dan password untuk melihat riwayat perubahan upload/update data.
            </p>
            {authError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{authError}</div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Username</label>
              <input
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Memverifikasi...' : 'Masuk'}
            </button>
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {showChangePass && (
              <form
                onSubmit={handleChangePassword}
                className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50 p-4 sm:grid-cols-4"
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
              <div className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-900">
                {passNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari nama file..."
                    value={search}
                    onChange={(e) => {
                      setPage(1);
                      setSearch(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <select
                  value={actionType}
                  onChange={(e) => {
                    setPage(1);
                    setActionType(e.target.value);
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Semua Aksi</option>
                  <option value="UPLOAD_BARU">UPLOAD_BARU</option>
                  <option value="UPDATE_DATA">UPDATE_DATA</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>
                  Total: <strong>{total.toLocaleString('id-ID')}</strong> log
                  {loading && ' ...'}
                </span>
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 p-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span>
                  {page}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-300 p-1 disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Waktu Catat</th>
                    <th className="px-3 py-2.5">Aksi</th>
                    <th className="px-3 py-2.5">Nama File</th>
                    <th className="px-3 py-2.5">Date Modified Lama → Baru</th>
                    <th className="px-3 py-2.5 text-right">Baris Lama → Baru</th>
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
                        <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                          {formatTimestamp(r.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              r.action_type === 'UPDATE_DATA'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {r.action_type}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{r.file_name}</div>
                          <div className="font-mono text-[10px] text-slate-400">{r.file_path}</div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                          {r.previous_date_modified
                            ? `${formatTimestamp(r.previous_date_modified)} → `
                            : ''}
                          {formatTimestamp(r.new_date_modified)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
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
        )}
      </div>
    </div>
  );
};
