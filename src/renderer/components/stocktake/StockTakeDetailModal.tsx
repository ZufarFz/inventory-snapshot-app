import React from 'react';
import { CheckSquare, X } from 'lucide-react';
import type { StockTakeCompareResult, StockTakeSession } from '../../../shared/types';
import { formatTimestamp } from '../../format';
import { StockTakeComparePanel } from './StockTakeComparePanel';
import { formatSessionLabel } from './StockTakeSessionControls';

export const StockTakeDetailModal: React.FC<{
  session: StockTakeSession;
  compare: StockTakeCompareResult | null;
  statusFilter: 'all' | 'matched' | 'missing' | 'mine';
  search: string;
  page: number;
  loading: boolean;
  exporting: boolean;
  onChangeStatusFilter: (status: 'all' | 'matched' | 'missing' | 'mine') => void;
  onChangeSearch: (q: string) => void;
  onChangePage: (page: number) => void;
  onExport: () => void;
  onClose: () => void;
}> = ({
  session,
  compare,
  statusFilter,
  search,
  page,
  loading,
  exporting,
  onChangeStatusFilter,
  onChangeSearch,
  onChangePage,
  onExport,
  onClose,
}) => {
  const { primary, secondaryFile } = formatSessionLabel(session);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <CheckSquare className="h-4 w-4 text-blue-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Detail Stock Take #{session.id} — {primary}
              </h3>
              <p className="text-xs text-slate-500">
                {secondaryFile && (
                  <>
                    <span className="font-mono text-slate-700">{secondaryFile}</span> •{' '}
                  </>
                )}
                Dibuat: {formatTimestamp(session.created_at)}
                {session.closed_at ? ` • Ditutup: ${formatTimestamp(session.closed_at)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <StockTakeComparePanel
            compare={compare}
            statusFilter={statusFilter}
            search={search}
            page={page}
            loading={loading}
            exporting={exporting}
            onChangeStatusFilter={onChangeStatusFilter}
            onChangeSearch={onChangeSearch}
            onChangePage={onChangePage}
            onExport={onExport}
          />
        </div>
      </div>
    </div>
  );
};
