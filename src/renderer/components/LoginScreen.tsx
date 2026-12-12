import React, { useState } from 'react';
import { Database, KeyRound, Network, Radio, Server } from 'lucide-react';
import type {
  AuthLoginResponse,
  AuthSessionStatus,
  DiscoveredHost,
  RuntimeContextInfo,
} from '../../shared/types';

interface LoginScreenProps {
  runtimeContext: RuntimeContextInfo;
  authStatus: AuthSessionStatus;
  onAuthenticated: (res: AuthLoginResponse) => Promise<void>;
  onHostChanged?: () => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  runtimeContext,
  authStatus,
  onAuthenticated,
  onHostChanged,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Client Host editor
  const [editingHost, setEditingHost] = useState(false);
  const [hostUrlDraft, setHostUrlDraft] = useState(runtimeContext.hostUrl);
  const [discovered, setDiscovered] = useState<DiscoveredHost[]>([]);
  const [scanning, setScanning] = useState(false);
  const [pingMessage, setPingMessage] = useState<string | null>(null);

  const isElectronClient = runtimeContext.runtime === 'electron-client';
  const isSetupMode = !authStatus.hasUsers;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isSetupMode && password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      const res = isSetupMode
        ? await window.electronAPI.setupFirstAdmin(username, password)
        : await window.electronAPI.loginUser(username, password);
      await onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melakukan autentikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const hosts = await window.electronAPI.scanLanHosts();
      setDiscovered(hosts);
      if (hosts.length > 0 && !hostUrlDraft.trim()) {
        setHostUrlDraft(hosts[0].url);
      }
      if (hosts.length === 0) {
        setPingMessage('Tidak ditemukan Host aktif di jaringan.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memindai LAN.');
    } finally {
      setScanning(false);
    }
  };

  const handleApplyHost = async () => {
    if (!hostUrlDraft.trim()) return;
    setError(null);
    try {
      await window.electronAPI.pingHost(hostUrlDraft.trim());
      await window.electronAPI.setAppMode('client', hostUrlDraft.trim());
      setEditingHost(false);
      setPingMessage('Berhasil terhubung ke Host.');
      if (onHostChanged) {
        await onHostChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi Host.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Database className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold text-slate-900">Inventory Report</h1>
            <p className="truncate text-xs text-slate-500">
              {runtimeContext.runtime === 'electron-host'
                ? 'PC Host (Database SQLite Lokal)'
                : isElectronClient
                  ? `Client Terhubung ke ${runtimeContext.hostUrl || 'Host belum diatur'}`
                  : 'Akses Web LAN / Lokal'}
            </p>
          </div>
          {isElectronClient && (
            <button
              type="button"
              onClick={() => setEditingHost((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Ubah Host
            </button>
          )}
        </div>

        {isElectronClient && editingHost && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Alamat Host Server</span>
              <button
                type="button"
                onClick={handleScan}
                disabled={scanning}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <Radio className={`h-3 w-3 ${scanning ? 'animate-spin' : ''}`} />
                Scan LAN
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                placeholder="http://192.168.1.10:3005"
                value={hostUrlDraft}
                onChange={(e) => setHostUrlDraft(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleApplyHost}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Network className="h-3.5 w-3.5" />
                Hubungkan
              </button>
            </div>
            {discovered.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {discovered.map((h) => (
                  <button
                    key={h.url}
                    type="button"
                    onClick={() => setHostUrlDraft(h.url)}
                    className="rounded border border-blue-200 bg-white px-2 py-0.5 font-mono text-[11px] text-blue-700"
                  >
                    {h.url}
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-between pt-1 text-[11px]">
              <button
                type="button"
                onClick={async () => {
                  await window.electronAPI.setAppMode('host');
                  if (onHostChanged) await onHostChanged();
                }}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
              >
                <Server className="h-3 w-3" />
                Alihkan PC ini ke Mode Host
              </button>
              {pingMessage && <span className="text-emerald-700">{pingMessage}</span>}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              {isSetupMode ? 'Setup Admin Pertama Kali' : 'Masuk Akun'}
            </h2>
          </div>

          <p className="text-xs text-slate-600">
            {isSetupMode
              ? 'Belum ada akun pengguna terdaftar di database Host. Buat akun Admin pertama untuk mengamankan akses aplikasi.'
              : 'Masukkan username dan password yang diberikan oleh Admin Host.'}
          </p>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Username</label>
            <input
              type="text"
              required
              autoFocus
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Password {isSetupMode && '(min. 4 karakter)'}
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          {isSetupMode && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Konfirmasi Password
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (isElectronClient && !runtimeContext.hostUrl)}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting
              ? 'Memproses...'
              : isSetupMode
                ? 'Buat Admin & Masuk'
                : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
};
