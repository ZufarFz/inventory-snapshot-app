import React from 'react';
import { X } from 'lucide-react';
import { StockTakeComparePanel } from './stocktake/StockTakeComparePanel';
import { StockTakeDetailModal } from './stocktake/StockTakeDetailModal';
import { StockTakeListPanel } from './stocktake/StockTakeListPanel';
import { StockTakeScanBox } from './stocktake/StockTakeScanBox';
import { StockTakeScanToast } from './stocktake/StockTakeScanToast';
import {
  StockTakeActiveBanner,
  StockTakeCreateModal,
  StockTakeTopBar,
} from './stocktake/StockTakeSessionControls';
import { useStockTakeController } from './stocktake/useStockTakeController';

interface StockTakeTabProps {
  isAdmin: boolean;
  refreshToken: number;
  onSessionChanged: () => Promise<void>;
}

export const StockTakeTab: React.FC<StockTakeTabProps> = ({
  isAdmin,
  refreshToken,
  onSessionChanged,
}) => {
  const ctrl = useStockTakeController({ isAdmin, refreshToken, onSessionChanged });

  return (
    <div className="space-y-4">
      <StockTakeTopBar
        topTab={ctrl.topTab}
        isAdmin={isAdmin}
        hasActiveSession={Boolean(ctrl.activeSession)}
        onChangeTopTab={(tab) => {
          ctrl.setTopTab(tab);
          ctrl.setDetailSession(null);
          ctrl.setComparePage(1);
        }}
        onOpenCreate={() => ctrl.setShowCreateModal(true)}
      />

      {ctrl.notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          <span>{ctrl.notice}</span>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => ctrl.setNotice(null)}
            className="rounded-md p-0.5 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {ctrl.topTab === 'scan' ? (
        ctrl.activeSession ? (
          <>
            <StockTakeActiveBanner
              session={ctrl.activeSession}
              isAdmin={isAdmin}
              onCloseSession={() => ctrl.handleCloseSession(ctrl.activeSession!.id)}
            />
            <StockTakeScanBox
              isActive
              scanning={ctrl.scanning}
              lastScan={ctrl.lastScan}
              focusTrigger={ctrl.focusTrigger}
              onScan={ctrl.handleScan}
            />
            <StockTakeComparePanel
              compare={ctrl.compare}
              statusFilter={ctrl.compareStatus}
              search={ctrl.compareSearch}
              page={ctrl.comparePage}
              loading={ctrl.compareLoading}
              exporting={ctrl.exporting}
              onChangeStatusFilter={ctrl.onStatusFilter}
              onChangeSearch={ctrl.onSearchChange}
              onChangePage={ctrl.setComparePage}
              onExport={ctrl.handleExport}
            />
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Tidak ada sesi Stock Take yang aktif. Klik tombol <strong>New Stock Take</strong> di
            pojok kanan atas untuk memulai.
          </div>
        )
      ) : (
        <StockTakeListPanel
          sessions={ctrl.sessions}
          hasActiveSession={Boolean(ctrl.activeSession)}
          exportingSessionId={ctrl.exportingSessionId}
          onOpenDetail={(s) => {
            ctrl.setDetailSession(s);
            ctrl.onStatusFilter('all');
            ctrl.onSearchChange('');
          }}
          onExportSession={ctrl.handleExportSession}
          onReopenSession={ctrl.handleReopenSession}
          onCloseSession={ctrl.handleCloseSession}
        />
      )}

      {ctrl.detailSession && (
        <StockTakeDetailModal
          session={ctrl.detailSession}
          compare={ctrl.compare}
          statusFilter={ctrl.compareStatus}
          search={ctrl.compareSearch}
          page={ctrl.comparePage}
          loading={ctrl.compareLoading}
          exporting={ctrl.exporting}
          onChangeStatusFilter={ctrl.onStatusFilter}
          onChangeSearch={ctrl.onSearchChange}
          onChangePage={ctrl.setComparePage}
          onExport={ctrl.handleExport}
          onClose={() => ctrl.setDetailSession(null)}
        />
      )}

      {ctrl.showCreateModal && (
        <StockTakeCreateModal
          files={ctrl.files}
          creating={ctrl.creating}
          onClose={() => ctrl.setShowCreateModal(false)}
          onCreate={ctrl.handleCreateSession}
        />
      )}

      {ctrl.scanAlert && (
        <StockTakeScanToast
          id={ctrl.scanAlert.id}
          title={ctrl.scanAlert.title}
          message={ctrl.scanAlert.message}
          onClose={() => ctrl.setScanAlert(null)}
        />
      )}
    </div>
  );
};
