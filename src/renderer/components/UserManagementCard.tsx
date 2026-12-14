import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AuditTrailQueryResult,
  AuthSessionStatus,
  UserRecord,
  UserRole,
} from '../../shared/types';
import { formatTimestamp } from '../format';

interface UserManagementCardProps {
  authStatus: AuthSessionStatus;
  refreshToken: number;
  onAuthUpdated: () => Promise<void>;
}

export const UserManagementCard: React.FC<UserManagementCardProps> = ({
  authStatus,
  refreshToken,
  onAuthUpdated,
}) => {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [audit, setAudit] = useState<AuditTrailQueryResult | null>(null);
  const [auditPage, setAuditPage] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('operator');

  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    if (!authStatus.hasUsers) {
      setUsers([]);
      setAudit(null);
      return;
    }
    try {
      const [userList, auditRes] = await Promise.all([
        window.electronAPI.listUsers(),
        window.electronAPI.queryAuditTrail(auditSearch, '', auditPage, 15),
      ]);
      setUsers(userList);
      setAudit(auditRes);
    } catch {
      // Ignore unauthorized or network failures when not admin
    }
  };

  useEffect(() => {
    void loadData();
  }, [authStatus.hasUsers, auditPage, auditSearch, refreshToken]);

  const handleSetupFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      await window.electronAPI.setupFirstAdmin(newUsername, newPassword);
      setNewUsername('');
      setNewPassword('');
      await onAuthUpdated();
      await loadData();
      setNotice({ type: 'success', text: 'Akun Admin pertama berhasil dibuat.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat akun admin.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const created = await window.electronAPI.createUser(newUsername, newPassword, newRole);
      setNewUsername('');
      setNewPassword('');
      setNotice({
        type: 'success',
        text: `Akun ${created.username} (${created.role}) berhasil ditambahkan.`,
      });
      await loadData();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menambahkan user.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;
    setNotice(null);
    try {
      await window.electronAPI.resetUserPassword(resetUserId, resetPasswordVal);
      setResetUserId(null);
      setResetPasswordVal('');
      setNotice({ type: 'success', text: 'Password berhasil direset.' });
      await loadData();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset password.',
      });
    }
  };

  const handleDeleteUser = async (userId: number) => {
    setNotice(null);
    try {
      await window.electronAPI.deleteUser(userId);
      setConfirmDeleteId(null);
      setNotice({ type: 'success', text: 'Akun user berhasil dihapus.' });
      await loadData();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus user.',
      });
    }
  };

  const totalAuditPages = audit ? Math.max(1, Math.ceil(audit.total / 15)) : 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
          <Users className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Manajemen Akun LAN & Audit Aktivitas
          </h2>
          <p className="text-xs text-slate-500">
            Kelola akun operator & admin untuk login dari PC Client atau browser LAN
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {!authStatus.hasUsers ? (
        <form
          onSubmit={handleSetupFirstAdmin}
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <ShieldCheck className="h-4 w-4" />
            Belum Ada Akun Terdaftar
          </div>
          <p className="text-xs text-amber-800">
            Buat akun Admin pertama agar perangkat Client atau browser LAN dapat login dengan aman.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              required
              minLength={3}
              placeholder="Username Admin"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={4}
              placeholder="Password (min. 4 karakter)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Buat Akun Admin'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <form
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              minLength={3}
              placeholder="Username baru"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="password"
              required
              minLength={4}
              placeholder="Password (min. 4)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="operator">Operator (Upload, Snapshot, Laporan)</option>
              <option value="admin">Admin (Akses Penuh)</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Tambah Akun
            </button>
          </form>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Username</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Dibuat</th>
                  <th className="px-3 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-900">{u.username}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                          u.role === 'admin'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">
                      {formatTimestamp(u.created_at)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {resetUserId === u.id ? (
                          <form onSubmit={handleResetPassword} className="inline-flex items-center gap-1">
                            <input
                              type="password"
                              required
                              minLength={4}
                              placeholder="Password baru"
                              value={resetPasswordVal}
                              onChange={(e) => setResetPasswordVal(e.target.value)}
                              className="w-28 rounded border border-slate-300 px-2 py-1 text-[11px]"
                            />
                            <button
                              type="submit"
                              className="rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetUserId(null);
                                setResetPasswordVal('');
                              }}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600"
                            >
                              Batal
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setResetUserId(u.id);
                              setResetPasswordVal('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="h-3 w-3" />
                            Reset Password
                          </button>
                        )}

                        {confirmDeleteId === u.id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u.id)}
                              className="rounded bg-rose-600 px-2 py-1 text-[11px] font-medium text-white"
                            >
                              Hapus Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600"
                            >
                              Batal
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={authStatus.user?.id === u.id}
                            onClick={() => setConfirmDeleteId(u.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                          >
                            <Trash2 className="h-3 w-3" />
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Audit Trail */}
          {audit && (
            <div className="space-y-2 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Audit Aktivitas ({audit.total.toLocaleString('id-ID')})
                </h3>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Cari user / aksi / IP..."
                    value={auditSearch}
                    onChange={(e) => {
                      setAuditPage(1);
                      setAuditSearch(e.target.value);
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={auditPage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-slate-300 p-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs text-slate-600 tabular-nums">
                    {auditPage} / {totalAuditPages}
                  </span>
                  <button
                    type="button"
                    disabled={auditPage >= totalAuditPages}
                    onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
                    className="rounded border border-slate-300 p-1 disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Waktu</th>
                      <th className="px-3 py-2">User</th>
                      <th className="px-3 py-2">Aksi</th>
                      <th className="px-3 py-2">Detail</th>
                      <th className="px-3 py-2">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {audit.rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                          Belum ada catatan audit aktivitas.
                        </td>
                      </tr>
                    ) : (
                      audit.rows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-1.5 text-slate-500 tabular-nums">
                            {formatTimestamp(row.created_at)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-medium text-slate-800">
                            {row.username ?? '-'}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-slate-700">
                            {row.action}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">{row.detail ?? '-'}</td>
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-slate-500">
                            {row.client_ip ?? '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
