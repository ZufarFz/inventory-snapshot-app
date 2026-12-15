import React, { useCallback, useEffect, useState } from 'react';
import type {
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeSession,
  UploadedFileRecord,
} from '../../shared/types';
import { StockTakeComparePanel } from './stocktake/StockTakeComparePanel';
import { StockTakeDetailModal } from './stocktake/StockTakeDetailModal';
import { StockTakeListPanel } from './stocktake/StockTakeListPanel';
import { StockTakeScanBox } from './stocktake/StockTakeScanBox';
import {
  StockTakeActiveBanner,
  StockTakeCreateModal,
  StockTakeTopBar,
} from './stocktake/StockTakeSessionControls';
import { StockTakeWarningModal } from './stocktake/StockTakeWarningModal';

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
  const [topTab, setTopTab] = useState<'scan' | 'list'>('scan');
  const [activeSession, setActiveSession] = useState<StockTakeSession | null>(null);
  const [sessions, setSessions] = useState<StockTakeSession[]>([]);
  const [detailSession, setDetailSession] = useState<StockTakeSession | null>(null);

  const [files, setFiles] = useState<UploadedFileRecord[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState<StockTakeScanRecord | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);

  const [compare, setCompare] = useState<StockTakeCompareResult | null>(null);
  const [compareStatus, setCompareStatus] = useState<'all' | 'matched' | 'missing' | 'mine'>('all');
  const [compareSearch, setCompareSearch] = useState('');
  const [comparePage, setComparePage] = useState(1);
  const [compareLoading, setCompareLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingSessionId, setExportingSessionId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    const active = await window.electronAPI.getActiveStockTake();
    setActiveSession(active);
    if (isAdmin) {
      const [allSessions, fileList] = await Promise.all([
        window.electronAPI.listStockTakes(),
        window.electronAPI.listUploadedFiles(),
      ]);
      setSessions(allSessions);
      setFiles(fileList);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadSessions();
  }, [refreshToken, loadSessions]);

  const targetCompareId = topTab === 'scan' ? activeSession?.id ?? null : detailSession?.id ?? null;

  const loadCompare = useCallback(async () => {
    if (!targetCompareId) {
      setCompare(null);
      return;
    }
    setCompareLoading(true);
    try {
      const res = await window.electronAPI.compareStockTake(targetCompareId, {
        statusFilter: compareStatus,
        search: compareSearch,
        page: comparePage,
        pageSize: 50,
      });
      setCompare(res);
    } finally {
      setCompareLoading(false);
    }
  }, [targetCompareId, compareStatus, compareSearch, comparePage, refreshToken]);

  useEffect(() => {
    void loadCompare();
  }, [loadCompare]);

  const handleCreateSession = async (uploadedFileId: number, title?: string) => {
    setCreating(true);
    setNotice(null);
    try {
      const created = await window.electronAPI.createStockTake(uploadedFileId, title);
      setShowCreateModal(false);
      setTopTab('scan');
      setLastScan(null);
      await loadSessions();
      await onSessionChanged();
      setNotice(`Sesi Stock Take #${created.id} untuk ${created.file_name} dimulai.`);
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Gagal memulai sesi Stock Take.');
    } finally {
      setCreating(false);
    }
  };

  const handleCloseSession = async (sessionId: number) => {
    setNotice(null);
    try {
      await window.electronAPI.closeStockTake(sessionId);
      setLastScan(null);
      await loadSessions();
      await onSessionChanged();
      setNotice(`Sesi Stock Take #${sessionId} telah ditutup.`);
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Gagal menutup sesi Stock Take.');
    }
  };

  const handleReopenSession = async (sessionId: number) => {
    setNotice(null);
    try {
      const reopened = await window.electronAPI.reopenStockTake(sessionId);
      setDetailSession(null);
      setTopTab('scan');
      setLastScan(null);
      await loadSessions();
      await onSessionChanged();
      setNotice(`Sesi Stock Take #${reopened.id} (${reopened.file_name}) dilanjutkan.`);
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Gagal melanjutkan sesi Stock Take.');
    }
  };

  const handleScan = async (barcode: string) => {
    if (!activeSession) return;
    setScanning(true);
    try {
      const res = await window.electronAPI.scanStockTakeBarcode(activeSession.id, barcode);
      setLastScan(res.scan);
      await Promise.all([loadSessions(), loadCompare()]);
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Scan barcode ditolak.');
    } finally {
      setScanning(false);
    }
  };

  const runExport = async (
    sessionId: number,
    statusFilter: 'all' | 'matched' | 'missing' | 'mine',
    search: string,
    setBusy: (busy: boolean) => void,
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await window.electronAPI.exportStockTake(sessionId, statusFilter, search);
      if (res) {
        setNotice(`Berhasil export ${res.count.toLocaleString('id-ID')} baris ke ${res.savedPath}`);
      }
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Gagal export Stock Take.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () =>
    targetCompareId ? runExport(targetCompareId, compareStatus, compareSearch, setExporting) : Promise.resolve();

  const handleExportSession = (sessionId: number) =>
    runExport(sessionId, 'all', '', (busy) => setExportingSessionId(busy ? sessionId : null));

  const onStatusFilter = (st: 'all' | 'matched' | 'missing' | 'mine') => {
    setCompareStatus(st);
    setComparePage(1);
  };
  const onSearchChange = (q: string) => {
    setCompareSearch(q);
    setComparePage(1);
  };

  return (
    <div className="space-y-4">
      <StockTakeTopBar
        topTab={topTab}
        isAdmin={isAdmin}
        hasActiveSession={Boolean(activeSession)}
        onChangeTopTab={(tab) => {
          setTopTab(tab);
          setDetailSession(null);
          setComparePage(1);
        }}
        onOpenCreate={() => setShowCreateModal(true)}
      />

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      {topTab === 'scan' ? (
        activeSession ? (
          <>
            <StockTakeActiveBanner
              session={activeSession}
              isAdmin={isAdmin}
              onCloseSession={() => handleCloseSession(activeSession.id)}
            />
            <StockTakeScanBox
              isActive
              scanning={scanning}
              lastScan={lastScan}
              focusTrigger={focusTrigger}
              onScan={handleScan}
            />
            <StockTakeComparePanel
              compare={compare}
              statusFilter={compareStatus}
              search={compareSearch}
              page={comparePage}
              loading={compareLoading}
              exporting={exporting}
              onChangeStatusFilter={onStatusFilter}
              onChangeSearch={onSearchChange}
              onChangePage={setComparePage}
              onExport={handleExport}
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
          sessions={sessions}
          hasActiveSession={Boolean(activeSession)}
          exportingSessionId={exportingSessionId}
          onOpenDetail={(s) => {
            setDetailSession(s);
            setCompareStatus('all');
            setCompareSearch('');
            setComparePage(1);
          }}
          onExportSession={handleExportSession}
          onReopenSession={handleReopenSession}
          onCloseSession={handleCloseSession}
        />
      )}

      {detailSession && (
        <StockTakeDetailModal
          session={detailSession}
          compare={compare}
          statusFilter={compareStatus}
          search={compareSearch}
          page={comparePage}
          loading={compareLoading}
          exporting={exporting}
          onChangeStatusFilter={onStatusFilter}
          onChangeSearch={onSearchChange}
          onChangePage={setComparePage}
          onExport={handleExport}
          onClose={() => setDetailSession(null)}
        />
      )}

      {showCreateModal && (
        <StockTakeCreateModal
          files={files}
          creating={creating}
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateSession}
        />
      )}

      {warningMessage && (
        <StockTakeWarningModal
          message={warningMessage}
          onClose={() => {
            setWarningMessage(null);
            setFocusTrigger((n) => n + 1);
          }}
        />
      )}
    </div>
  );
};
