import React from 'react';
import type { AuditTrailQueryResult } from '../../../shared/types';
import { formatTimestamp } from '../../format';

export const AuditTrailSection: React.FC<{
  audit: AuditTrailQueryResult | null;
  auditSearch: string;
  loading: boolean;
  onChangeSearch: (q: string) => void;
}> = ({ audit, auditSearch, loading, onChangeSearch }) => (
  <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">
          Audit Aktivitas (10 Terakhir)
        </h3>
        <p className="text-xs text-slate-500">
          Menampilkan 10 aktivitas login, user, stock take, dan pengaturan terbaru
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          placeholder="Cari user / aksi / IP..."
          value={auditSearch}
          onChange={(e) => onChangeSearch(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
        />
        {loading && <span className="text-xs text-blue-600">Memuat...</span>}
      </div>
    </div>

    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-2.5">Waktu</th>
              <th className="px-4 py-2.5">User</th>
              <th className="px-4 py-2.5">Aksi</th>
              <th className="px-4 py-2.5">Detail</th>
              <th className="px-4 py-2.5">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!audit || audit.rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Belum ada catatan audit aktivitas.
                </td>
              </tr>
            ) : (
              audit.rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2 text-slate-500 tabular-nums">
                    {formatTimestamp(row.created_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-medium text-slate-800">
                    {row.username ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-slate-700">
                    {row.action}
                  </td>
                  <td className="px-4 py-2 text-slate-600">{row.detail ?? '-'}</td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-slate-500">
                    {row.client_ip ?? '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);
