import React, { useEffect, useState } from 'react';
import { History, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import type {
  AuditTrailQueryResult,
  AuthSessionStatus,
  ChangeLogRecord,
} from '../../shared/types';
import { formatTimestamp } from '../format';
import { AuditTrailSection } from './settings/AuditTrailSection';

interface LogsTabProps {
  currentUser: AuthSessionStatus['user'];
  refreshToken: number;
}

const LOG_FETCH_LIMIT = 10;

export const LogsTab: React.FC<LogsTabProps> = ({ currentUser, refreshToken }) => {
  const [logMode, setLogMode] = useState<'changes' | 'audit'>('changes');

  const [rows, setRows] = useState<ChangeLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [actionType, setActionType] = useState('');
  const [loadingChanges, setLoadingChanges] = useState(false);

  const [audit, setAudit] = useState<AuditTrailQueryResult | null>(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    if (logMode !== 'changes') return;
    const timer = setTimeout(async () => {
      setLoadingChanges(true);
      try {
        const res = await window.electronAPI.queryChangeLogs(
          search,
          actionType,
          1,
          LOG_FETCH_LIMIT,
        );
        setRows(res.rows);
      } finally {
        setLoadingChanges(false);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [logMode, search, actionType, refreshToken]);

  useEffect(() => {
    if (logMode !== 'audit') return;
    const timer = setTimeout(async () => {
      setLoadingAudit(true);
      try {
        const res = await window.electronAPI.queryAuditTrail(
          auditSearch,
          '',
          1,
          LOG_FETCH_LIMIT,
        );
        setAudit(res);
      } finally {
        setLoadingAudit(false);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [logMode, auditSearch, refreshToken]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setLogMode('changes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
              logMode === 'changes'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <History className="h-4 w-4" />
            Logs Perubahan File
          </button>
          <button
            type="button"
            onClick={() => setLogMode('audit')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
              logMode === 'audit'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
            Audit Aktivitas
          </button>
        </div>

        {currentUser && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Login sebagai {currentUser.username} ({currentUser.role})
          </div>
        )}
      </div>

      {logMode === 'changes' ? (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Logs Perubahan Upload & Update (10 Terakhir)
              </h2>
              <p className="text-xs text-slate-500">
                Menampilkan 10 riwayat terbaru snapshot baru dan pembaruan file stok di database
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama file atau path..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="">Semua Aksi</option>
                <option value="UPLOAD_BARU">UPLOAD_BARU</option>
                <option value="UPDATE_DATA">UPDATE_DATA</option>
              </select>
              {loadingChanges && <span className="text-xs text-blue-600">Memuat...</span>}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">Waktu Catat</th>
                    <th className="whitespace-nowrap px-4 py-3">Aksi</th>
                    <th className="whitespace-nowrap px-4 py-3">Nama File</th>
                    <th className="whitespace-nowrap px-4 py-3">Date Modified Lama ke Baru</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Baris Lama ke Baru</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Belum ada catatan perubahan upload/update.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                          {formatTimestamp(r.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              r.action_type === 'UPDATE_DATA'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {r.action_type}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="whitespace-nowrap font-medium text-slate-900">
                            {r.file_name}
                          </div>
                          <div
                            title={r.file_path}
                            className="max-w-[300px] truncate font-mono text-[11px] text-slate-400"
                          >
                            {r.file_path}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                          {r.previous_date_modified
                            ? `${formatTimestamp(r.previous_date_modified)} -> `
                            : ''}
                          {formatTimestamp(r.new_date_modified)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-700">
                          {r.previous_row_count !== null
                            ? `${r.previous_row_count.toLocaleString('id-ID')} -> `
                            : ''}
                          {r.new_row_count.toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <AuditTrailSection
          audit={audit}
          auditSearch={auditSearch}
          loading={loadingAudit}
          onChangeSearch={setAuditSearch}
        />
      )}
    </div>
  );
};
