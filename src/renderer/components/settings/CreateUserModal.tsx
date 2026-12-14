import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { UserRole } from '../../../shared/types';

export const CreateUserModal: React.FC<{
  submitting: boolean;
  onClose: () => void;
  onCreate: (username: string, password: string, role: UserRole) => Promise<void>;
}> = ({ submitting, onClose, onCreate }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('operator');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreate(username, password, role);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">Tambah Akun Baru</h3>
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
              Username (min. 3 karakter)
            </label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="Username baru"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Password (min. 4 karakter)
            </label>
            <input
              type="password"
              required
              minLength={4}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="operator">Operator (Upload, Snapshot, Stock Take, Laporan)</option>
              <option value="admin">Admin (Akses Penuh)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {submitting ? 'Menyimpan...' : 'Simpan Akun'}
          </button>
        </div>
      </form>
    </div>
  );
};
