import React from 'react';
import { Download, Eye, Lock, RotateCcw } from 'lucide-react';
import type { StockTakeSession } from '../../../shared/types';
import { formatTimestamp } from '../../format';
import { formatSessionLabel } from './StockTakeSessionControls';

export const StockTakeListPanel: React.FC<{
  sessions: StockTakeSession[];
  hasActiveSession: boolean;
  exportingSessionId: number | null;
  onOpenDetail: (session: StockTakeSession) => void;
  onExportSession: (sessionId: number) => void;
  onReopenSession: (sessionId: number) => void;
  onCloseSession: (sessionId: number) => void;
}> = ({
  sessions,
  hasActiveSession,
  exportingSessionId,
  onOpenDetail,
  onExportSession,
  onReopenSession,
  onCloseSession,
}) => (
  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600">
      Daftar Sesi Stock Take ({sessions.length})
    </div>
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-xs">
        <thead className="bg-slate-50 text-left font-semibold text-slate-600">
          <tr>
            <th className="px-4 py-2.5">#</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5">Nama Sesi & File</th>
            <th className="px-4 py-2.5">Progress</th>
            <th className="px-4 py-2.5">Dibuat</th>
            <th className="px-4 py-2.5">Ditutup</th>
            <th className="px-4 py-2.5 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {sessions.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                Belum ada riwayat Stock Take. Klik tombol <strong>New Stock Take</strong> untuk
                memulai.
              </td>
            </tr>
          ) : (
            sessions.map((s) => {
              const { primary, secondaryFile } = formatSessionLabel(s);
              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500">#{s.id}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        s.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {s.status === 'active' ? 'Aktif' : 'Ditutup'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-900">{primary}</div>
                    {secondaryFile && (
                      <div className="font-mono text-[11px] text-slate-500">{secondaryFile}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums font-medium text-slate-800">
                    {s.scanned_count}/{s.total_items}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 tabular-nums">
                    <div>{formatTimestamp(s.created_at)}</div>
                    <div className="text-[11px] text-slate-400">{s.created_by ?? '-'}</div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 tabular-nums">
                    {s.closed_at ? formatTimestamp(s.closed_at) : '-'}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3 w-3" />
                        Detail
                      </button>
                      <button
                        type="button"
                        disabled={exportingSessionId === s.id}
                        onClick={() => onExportSession(s.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Download className="h-3 w-3" />
                        {exportingSessionId === s.id ? 'Export...' : 'Export'}
                      </button>
                      {s.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => onCloseSession(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                        >
                          <Lock className="h-3 w-3" />
                          Tutup
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={hasActiveSession}
                          title={
                            hasActiveSession
                              ? 'Tutup sesi yang sedang aktif terlebih dahulu'
                              : 'Lanjutkan kembali sesi stock take ini'
                          }
                          onClick={() => onReopenSession(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Lanjutkan
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  </div>
);
