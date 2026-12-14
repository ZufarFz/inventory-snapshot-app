import React, { useEffect, useState } from 'react';
import { Plus, ShieldCheck, Users } from 'lucide-react';
import type { AuthSessionStatus, UserRecord, UserRole } from '../../shared/types';
import { CreateUserModal } from './settings/CreateUserModal';
import { UsersTable } from './settings/UsersTable';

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
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [firstAdminUser, setFirstAdminUser] = useState('');
  const [firstAdminPass, setFirstAdminPass] = useState('');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    if (!authStatus.hasUsers) {
      setUsers([]);
      return;
    }
    try {
      setUsers(await window.electronAPI.listUsers());
    } catch {
      // Ignore unauthorized or network failures when not admin
    }
  };

  useEffect(() => {
    void loadData();
  }, [authStatus.hasUsers, refreshToken]);

  const handleSetupFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      await window.electronAPI.setupFirstAdmin(firstAdminUser, firstAdminPass);
      setFirstAdminUser('');
      setFirstAdminPass('');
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

  const handleCreateUser = async (username: string, password: string, role: UserRole) => {
    setNotice(null);
    setSubmitting(true);
    try {
      const created = await window.electronAPI.createUser(username, password, role);
      setShowCreateModal(false);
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

  const handleResetPassword = async (userId: number, newPassword: string) => {
    setNotice(null);
    try {
      await window.electronAPI.resetUserPassword(userId, newPassword);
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
      setNotice({ type: 'success', text: 'Akun user berhasil dihapus.' });
      await loadData();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus user.',
      });
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Manajemen Akun Pengguna</h2>
            <p className="text-xs text-slate-500">
              Kelola akun operator & admin untuk login dari PC Host, Client, maupun browser LAN
            </p>
          </div>
        </div>

        {authStatus.hasUsers && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Akun
          </button>
        )}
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
              value={firstAdminUser}
              onChange={(e) => setFirstAdminUser(e.target.value)}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={4}
              placeholder="Password (min. 4 karakter)"
              value={firstAdminPass}
              onChange={(e) => setFirstAdminPass(e.target.value)}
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
        <UsersTable
          users={users}
          currentUserId={authStatus.user?.id}
          onResetPassword={handleResetPassword}
          onDeleteUser={handleDeleteUser}
        />
      )}

      {showCreateModal && (
        <CreateUserModal
          submitting={submitting}
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateUser}
        />
      )}
    </div>
  );
};
