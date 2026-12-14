import React, { useState } from 'react';
import { KeyRound, Trash2 } from 'lucide-react';
import type { UserRecord } from '../../../shared/types';
import { formatTimestamp } from '../../format';

export const UsersTable: React.FC<{
  users: UserRecord[];
  currentUserId?: number;
  onResetPassword: (userId: number, newPassword: string) => Promise<void>;
  onDeleteUser: (userId: number) => Promise<void>;
}> = ({ users, currentUserId, onResetPassword, onDeleteUser }) => {
  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const handleSubmitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;
    await onResetPassword(resetUserId, resetPasswordVal);
    setResetUserId(null);
    setResetPasswordVal('');
  };

  return (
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
                    <form onSubmit={handleSubmitReset} className="inline-flex items-center gap-1">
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
                        onClick={async () => {
                          await onDeleteUser(u.id);
                          setConfirmDeleteId(null);
                        }}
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
                      disabled={currentUserId === u.id}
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
  );
};
