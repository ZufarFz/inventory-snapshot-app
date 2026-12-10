import React, { useEffect, useState } from 'react';
import { Lock, ShieldAlert, X } from 'lucide-react';
import type { LogsAuthStatus } from '../../shared/types';

interface ChangeLogsModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (status: LogsAuthStatus) => void;
}

export const ChangeLogsModal: React.FC<ChangeLogsModalProps> = ({
  open,
  onClose,
  onAuthenticated,
}) => {
  const [authStatus, setAuthStatus] = useState<LogsAuthStatus | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setAuthError(null);
    void window.electronAPI.getLogsAuthStatus().then((status) => {
      if (status.isAuthenticated) {
        onAuthenticated(status);
      } else {
        setAuthStatus(status);
      }
    });
  }, [open]);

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
      onAuthenticated(next);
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
      onAuthenticated(next);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">Akses Logs Perubahan</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!authStatus ? (
          <div className="p-8 text-center text-sm text-slate-500">Memeriksa status keamanan...</div>
        ) : !authStatus.isConfigured ? (
          <form onSubmit={handleSetup} className="space-y-3 p-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4" />
                Setup Awal Akun Logs
              </div>
              <p className="mt-1">
                Buat username & password Anda sendiri (disimpan terenkripsi hash <code>scrypt</code> di SQLite lokal).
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
              {submitting ? 'Menyimpan...' : 'Simpan & Buka Tab Logs'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-3 p-5">
            <p className="text-xs text-slate-600">
              Masukkan username dan password untuk membuka tab <strong>Logs Perubahan</strong>.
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
        )}
      </div>
    </div>
  );
};
