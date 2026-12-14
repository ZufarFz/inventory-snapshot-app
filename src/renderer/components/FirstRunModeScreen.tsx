import React, { useState } from 'react';
import { Database, Laptop, Network, Radio, Server } from 'lucide-react';
import type { DiscoveredHost } from '../../shared/types';
import { normalizeHostUrl } from '../../shared/url';

interface FirstRunModeScreenProps {
  initialHostUrl?: string;
  onModeSelected: () => Promise<void>;
}

export const FirstRunModeScreen: React.FC<FirstRunModeScreenProps> = ({
  initialHostUrl = '',
  onModeSelected,
}) => {
  const [selected, setSelected] = useState<'host' | 'client'>('host');
  const [hostUrl, setHostUrl] = useState(initialHostUrl);
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredHost[]>([]);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const hosts = await window.electronAPI.scanLanHosts();
      setDiscovered(hosts);
      if (hosts.length > 0 && !hostUrl.trim()) {
        setHostUrl(hosts[0].url);
      }
      if (hosts.length === 0) {
        setPingResult('Tidak ditemukan Host aktif di jaringan LAN saat ini.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memindai jaringan LAN.');
    } finally {
      setScanning(false);
    }
  };

  const handlePing = async () => {
    const clean = normalizeHostUrl(hostUrl);
    if (!clean) return;
    setError(null);
    setPingResult(null);
    try {
      const info = await window.electronAPI.pingHost(clean);
      setHostUrl(clean);
      setPingResult(
        `Terhubung ke ${info.name} v${info.version} (${info.lanEnabled ? 'LAN Aktif' : 'LAN Nonaktif'})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Host tidak merespons.');
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = normalizeHostUrl(hostUrl);
    if (selected === 'client' && !clean) {
      setError('Masukkan alamat IP atau URL Host terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      await window.electronAPI.setAppMode(
        selected,
        selected === 'client' ? clean : undefined,
      );
      await onModeSelected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan mode aplikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Pilih Mode Instalasi Inventory Report</h1>
            <p className="text-xs text-slate-500">
              Tentukan apakah komputer ini berfungsi sebagai pusat database (Host) atau stasiun kerja (Client). Pengaturan ini dapat diubah nanti di menu Pengaturan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setSelected('host');
              setError(null);
            }}
            className={`rounded-xl border p-4 text-left transition-all ${
              selected === 'host'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Server className="h-4 w-4 text-blue-600" />
              PC Host (Pusat Database)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Menyimpan database SQLite lokal dan folder pantauan di komputer ini. Anda dapat mengaktifkan akses LAN agar PC lain atau browser bisa mengakses data yang sama.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelected('client');
              setError(null);
            }}
            className={`rounded-xl border p-4 text-left transition-all ${
              selected === 'client'
                ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Laptop className="h-4 w-4 text-blue-600" />
              PC Client (Terhubung ke Host)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Tidak menyimpan database lokal. Semua snapshot, laporan, dan upload dikirim langsung ke PC Host melalui jaringan LAN.
            </p>
          </button>
        </div>

        {selected === 'client' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Alamat Server Host (URL & Port)
              </label>
              <button
                type="button"
                onClick={handleScan}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Radio className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                {scanning ? 'Memindai LAN...' : 'Cari Host di LAN'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="192.168.1.10:3005"
                value={hostUrl}
                onChange={(e) => setHostUrl(e.target.value)}
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handlePing}
                disabled={!hostUrl.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Network className="h-3.5 w-3.5" />
                Uji Koneksi
              </button>
            </div>

            {discovered.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-slate-500">Host ditemukan di jaringan:</p>
                <div className="flex flex-wrap gap-2">
                  {discovered.map((host) => (
                    <button
                      key={host.url}
                      type="button"
                      onClick={() => setHostUrl(host.url)}
                      className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 font-mono text-xs text-blue-700 hover:bg-blue-50"
                    >
                      {host.url} (v{host.version})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pingResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                {pingResult}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting
              ? 'Menyimpan...'
              : selected === 'host'
                ? 'Lanjutkan sebagai Host'
                : 'Simpan & Hubungkan ke Host'}
          </button>
        </div>
      </form>
    </div>
  );
};
