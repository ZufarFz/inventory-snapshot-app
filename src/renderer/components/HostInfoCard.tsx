import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Server, ShieldAlert } from 'lucide-react';
import type { FirewallStatusInfo, ServerLanStatus } from '../../shared/types';

interface HostInfoCardProps {
  lanStatus: ServerLanStatus;
  canToggle: boolean;
  onToggleLan: (enabled: boolean) => Promise<void>;
}

export const HostInfoCard: React.FC<HostInfoCardProps> = ({
  lanStatus,
  canToggle,
  onToggleLan,
}) => {
  const [toggling, setToggling] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [firewallNotice, setFirewallNotice] = useState<string | null>(null);
  const [firewallStatus, setFirewallStatus] = useState<FirewallStatusInfo | null>(null);
  const [repairingFirewall, setRepairingFirewall] = useState(false);

  const checkFirewall = useCallback(async () => {
    if (!canToggle) return;
    try {
      setFirewallStatus(await window.electronAPI.getFirewallStatus());
    } catch {
      // Ignore check error
    }
  }, [canToggle]);

  useEffect(() => {
    void checkFirewall();
  }, [checkFirewall, lanStatus.lanEnabled]);

  const handleToggle = async () => {
    setToggling(true);
    setError(null);
    try {
      await onToggleLan(!lanStatus.lanEnabled);
      await checkFirewall();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status server LAN.');
    } finally {
      setToggling(false);
    }
  };

  const handleRepairFirewall = async () => {
    setRepairingFirewall(true);
    setError(null);
    setFirewallNotice(null);
    try {
      const next = await window.electronAPI.repairFirewall();
      setFirewallStatus(next);
      if (next.allowed && !next.blocked) {
        setFirewallNotice('Izin Windows Firewall berhasil diperbaiki dan aktif.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbaiki izin Windows Firewall. Pastikan memilih Yes pada UAC.',
      );
    } finally {
      setRepairingFirewall(false);
    }
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const showFirewallWarning =
    canToggle &&
    lanStatus.lanEnabled &&
    firewallStatus?.supported &&
    (firewallStatus.blocked || !firewallStatus.allowed);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Server className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Server Jaringan Lokal (LAN)</h2>
            <p className="text-xs text-slate-500">
              Izinkan PC Client atau browser di jaringan kantor mengakses database Host ini
            </p>
          </div>
        </div>

        {canToggle && (
          <button
            type="button"
            disabled={toggling}
            onClick={handleToggle}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              lanStatus.lanEnabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {toggling
              ? 'Memproses...'
              : lanStatus.lanEnabled
                ? 'Akses LAN Aktif (Matikan)'
                : 'Aktifkan Akses LAN'}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}

      {firewallNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {firewallNotice}
        </div>
      )}

      {lanStatus.error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          Error Server: {lanStatus.error}
        </div>
      )}

      {showFirewallWarning && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <div className="font-semibold">
                {firewallStatus.blocked
                  ? 'Windows Firewall memblokir koneksi masuk'
                  : 'Izin Windows Firewall belum terdaftar'}
              </div>
              <div className="text-amber-800">
                PC Client atau browser HP mungkin tidak bisa terhubung. Klik tombol di kanan lalu
                pilih <strong>Yes</strong> pada konfirmasi Windows.
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={repairingFirewall}
            onClick={handleRepairFirewall}
            className="rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          >
            {repairingFirewall ? 'Memperbaiki...' : 'Perbaiki Izin Firewall'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="text-slate-500">Status Server</div>
          <div
            className={`mt-0.5 font-semibold ${
              lanStatus.running ? 'text-emerald-700' : 'text-slate-700'
            }`}
          >
            {lanStatus.running ? 'Aktif & Siap Menerima Koneksi' : 'Nonaktif (Lokal Saja)'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="text-slate-500">Port & Bind</div>
          <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
            {lanStatus.bindAddress}:{lanStatus.port}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="text-slate-500">Client Terhubung (Live)</div>
          <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
            {lanStatus.connectedClients.toLocaleString('id-ID')} perangkat
          </div>
        </div>
      </div>

      {lanStatus.running && lanStatus.urls.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600">
            Alamat Akses LAN (buka di browser atau tempel di aplikasi PC Client):
          </p>
          <div className="space-y-1.5">
            {lanStatus.urls.map((url) => (
              <div
                key={url}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <span className="font-mono text-xs font-medium text-slate-900">{url}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(url)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {copiedUrl === url ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Salin URL
                      </>
                    )}
                  </button>
                  {canToggle && (
                    <button
                      type="button"
                      onClick={() => window.electronAPI.openExternalUrl(url)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Buka Browser
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
