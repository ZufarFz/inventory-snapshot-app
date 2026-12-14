import React, { useEffect, useState } from 'react';
import { Laptop, Network, Radio, Save, Shield } from 'lucide-react';
import type { AppSettings, DiscoveredHost } from '../../../shared/types';
import { normalizeHostUrl } from '../../../shared/url';

export const LanSecurityCard: React.FC<{
  draft: AppSettings;
  cidrsText: string;
  onChangeDraft: (next: AppSettings) => void;
  onChangeCidrsText: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}> = ({ draft, cidrsText, onChangeDraft, onChangeCidrsText, onSubmit }) => (
  <form
    onSubmit={onSubmit}
    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
  >
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
          <Shield className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Konfigurasi Port & Keamanan LAN
          </h2>
          <p className="text-xs text-slate-500">
            Batasi subnet IP yang boleh mengakses API LAN (kosongkan untuk semua subnet lokal)
          </p>
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          Port Server HTTP/WS
        </label>
        <input
          type="number"
          min={1024}
          max={65535}
          value={draft.server.port}
          onChange={(e) =>
            onChangeDraft({
              ...draft,
              server: { ...draft.server, port: Number(e.target.value) || 3005 },
            })
          }
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
        />
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-600">
          IP / Subnet Allowlist (CIDR dipisah koma)
        </label>
        <input
          type="text"
          placeholder="Contoh: 192.168.1.0/24, 10.0.0.0/8"
          value={cidrsText}
          onChange={(e) => onChangeCidrsText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
        />
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={draft.server.enableWebUI}
          onChange={(e) =>
            onChangeDraft({
              ...draft,
              server: { ...draft.server, enableWebUI: e.target.checked },
            })
          }
          className="h-4 w-4 rounded border-slate-300"
        />
        Sajikan tampilan Web UI melalui browser LAN (disarankan aktif)
      </label>
      <button
        type="submit"
        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
      >
        <Save className="h-3.5 w-3.5" />
        Simpan Pengaturan LAN
      </button>
    </div>
  </form>
);

export const ClientHostConnectionCard: React.FC<{
  initialHostUrl: string;
  onUpdateClientHost: (hostUrl: string) => Promise<void>;
  onNotice: (msg: string | null) => void;
  onError: (msg: string | null) => void;
}> = ({ initialHostUrl, onUpdateClientHost, onNotice, onError }) => {
  const [clientHostDraft, setClientHostDraft] = useState(initialHostUrl);
  const [discoveredHosts, setDiscoveredHosts] = useState<DiscoveredHost[]>([]);
  const [scanningHosts, setScanningHosts] = useState(false);

  useEffect(() => {
    if (initialHostUrl) setClientHostDraft(initialHostUrl);
  }, [initialHostUrl]);

  const handleScanHosts = async () => {
    setScanningHosts(true);
    onError(null);
    try {
      const hosts = await window.electronAPI.scanLanHosts();
      setDiscoveredHosts(hosts);
      if (hosts.length === 0) onNotice('Tidak ditemukan Host aktif di jaringan LAN.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal memindai jaringan LAN.');
    } finally {
      setScanningHosts(false);
    }
  };

  const handlePingHost = async () => {
    const clean = normalizeHostUrl(clientHostDraft);
    if (!clean) return;
    onError(null);
    onNotice(null);
    try {
      const info = await window.electronAPI.pingHost(clean);
      setClientHostDraft(clean);
      onNotice(
        `Terhubung ke ${info.name} v${info.version} (${info.lanEnabled ? 'LAN Aktif' : 'LAN Nonaktif'}).`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Host tidak merespons.');
    }
  };

  const handleApplyClientHost = async () => {
    const clean = normalizeHostUrl(clientHostDraft);
    if (!clean) return;
    onError(null);
    onNotice(null);
    try {
      await onUpdateClientHost(clean);
      setClientHostDraft(clean);
      onNotice(`Alamat Host diperbarui ke ${clean}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menghubungkan ke Host.');
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Laptop className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Mode Client — Koneksi ke PC Host
            </h2>
            <p className="text-xs text-slate-500">
              Aplikasi ini tidak menyimpan database lokal dan terhubung langsung ke Host
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          placeholder="192.168.1.10:3005"
          value={clientHostDraft}
          onChange={(e) => setClientHostDraft(e.target.value)}
          className="flex-1 min-w-[240px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
        />
        <button
          type="button"
          onClick={handleScanHosts}
          disabled={scanningHosts}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Radio className={`h-3.5 w-3.5 ${scanningHosts ? 'animate-spin' : ''}`} />
          Scan Host LAN
        </button>
        <button
          type="button"
          onClick={handlePingHost}
          disabled={!clientHostDraft.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Network className="h-3.5 w-3.5" />
          Uji Koneksi
        </button>
        <button
          type="button"
          onClick={handleApplyClientHost}
          disabled={!clientHostDraft.trim()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Simpan & Hubungkan
        </button>
      </div>

      {discoveredHosts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {discoveredHosts.map((h) => (
            <button
              key={h.url}
              type="button"
              onClick={() => setClientHostDraft(h.url)}
              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs text-blue-700 hover:bg-blue-100"
            >
              {h.url} (v{h.version})
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
