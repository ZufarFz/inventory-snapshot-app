import React, { useCallback, useEffect, useState } from 'react';
import type {
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeSession,
  UploadedFileRecord,
} from '../../shared/types';
import { StockTakeComparePanel } from './stocktake/StockTakeComparePanel';
import { StockTakeListPanel } from './stocktake/StockTakeListPanel';
import { StockTakeScanSection } from './stocktake/StockTakeScanSection';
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
  const [compareSessionId, setCompareSessionId] = useState<number | null>(null);
  const [scanSubView, setScanSubView] = useState<'scan' | 'compare'>('scan');

  const [files, setFiles] = useState<UploadedFileRecord[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  const [scans, setScans] = useState<StockTakeScanRecord[]>([]);
  const [scanning, setScanning] = useState(false);
  const [lastScanMessage, setLastScanMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);

  const [compare, setCompare] = useState<StockTakeCompareResult | null>(null);
  const [compareStatus, setCompareStatus] = useState<'all' | 'matched' | 'missing'>('all');
  const [compareSearch, setCompareSearch] = useState('');
  const [comparePage, setComparePage] = useState(1);
  const [compareLoading, setCompareLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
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
      setCompareSessionId((prev) => prev ?? active?.id ?? allSessions[0]?.id ?? null);
    } else {
      setCompareSessionId(active?.id ?? null);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadSessions();
  }, [refreshToken, loadSessions]);

  const detailSessionId = topTab === 'scan' ? activeSession?.id ?? null : compareSessionId;

  const loadDetails = useCallback(async () => {
    if (!detailSessionId) {
      setScans([]);
      setCompare(null);
      return;
    }
    setCompareLoading(true);
    try {
      const [scanList, compareRes] = await Promise.all([
        topTab === 'scan'
          ? window.electronAPI.listStockTakeScans(detailSessionId, 100)
          : Promise.resolve([]),
        window.electronAPI.compareStockTake(detailSessionId, {
          statusFilter: compareStatus,
          search: compareSearch,
          page: comparePage,
          pageSize: 50,
        }),
      ]);
      setScans(scanList);
      setCompare(compareRes);
    } finally {
      setCompareLoading(false);
    }
  }, [detailSessionId, topTab, compareStatus, compareSearch, comparePage, refreshToken]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const handleCreateSession = async (uploadedFileId: number, title?: string) => {
    setCreating(true);
    setNotice(null);
    try {
      const created = await window.electronAPI.createStockTake(uploadedFileId, title);
      setShowCreateModal(false);
      setTopTab('scan');
      setScanSubView('scan');
      setCompareSessionId(created.id);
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
      await loadSessions();
      await onSessionChanged();
      setNotice(`Sesi Stock Take #${sessionId} telah ditutup.`);
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Gagal menutup sesi Stock Take.');
    }
  };

  const handleScan = async (barcode: string) => {
    if (!activeSession) return;
    setScanning(true);
    try {
      const res = await window.electronAPI.scanStockTakeBarcode(activeSession.id, barcode);
      setLastScanMessage(
        `Berhasil scan: ${res.scan.barcode}${res.scan.SKU ? ` (${res.scan.SKU})` : ''} — ${res.session.scanned_count}/${res.session.total_items} item`,
      );
      await Promise.all([loadSessions(), loadDetails()]);
    } catch (err) {
      setWarningMessage(err instanceof Error ? err.message : 'Scan barcode ditolak.');
    } finally {
      setScanning(false);
    }
  };

  const handleDeleteScan = async (scanId: number) => {
    await window.electronAPI.deleteStockTakeScan(scanId);
    await Promise.all([loadSessions(), loadDetails()]);
  };

  const handleExport = async () => {
    if (!detailSessionId) return;
    setExporting(true);
    try {
      const res = await window.electronAPI.exportStockTake(
        detailSessionId,
        compareStatus,
        compareSearch,
      );
      if (res) {
        setNotice(`Berhasil export ${res.count.toLocaleString('id-ID')} baris ke ${res.savedPath}`);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <StockTakeTopBar
        topTab={topTab}
        isAdmin={isAdmin}
        hasActiveSession={Boolean(activeSession)}
        onChangeTopTab={setTopTab}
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
              scanSubView={scanSubView}
              isAdmin={isAdmin}
              onChangeSubView={setScanSubView}
              onCloseSession={() => handleCloseSession(activeSession.id)}
            />
            {scanSubView === 'scan' ? (
              <StockTakeScanSection
                isActive
                scans={scans}
                scanning={scanning}
                lastScanMessage={lastScanMessage}
                focusTrigger={focusTrigger}
                onScan={handleScan}
                onDeleteScan={handleDeleteScan}
              />
            ) : (
              <StockTakeComparePanel
                compare={compare}
                statusFilter={compareStatus}
                search={compareSearch}
                page={comparePage}
                loading={compareLoading}
                exporting={exporting}
                onChangeStatusFilter={(st) => {
                  setCompareStatus(st);
                  setComparePage(1);
                }}
                onChangeSearch={(q) => {
                  setCompareSearch(q);
                  setComparePage(1);
                }}
                onChangePage={setComparePage}
                onExport={handleExport}
              />
            )}
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Tidak ada sesi Stock Take yang aktif. Klik tombol <strong>New Stock Take</strong> di
            pojok kanan atas untuk memulai.
          </div>
        )
      ) : (
        <div className="space-y-4">
          <StockTakeListPanel
            sessions={sessions}
            selectedSessionId={compareSessionId}
            onSelectForCompare={(id) => {
              setCompareSessionId(id);
              setComparePage(1);
            }}
            onCloseSession={handleCloseSession}
          />
          {compare && (
            <StockTakeComparePanel
              compare={compare}
              statusFilter={compareStatus}
              search={compareSearch}
              page={comparePage}
              loading={compareLoading}
              exporting={exporting}
              onChangeStatusFilter={(st) => {
                setCompareStatus(st);
                setComparePage(1);
              }}
              onChangeSearch={(q) => {
                setCompareSearch(q);
                setComparePage(1);
              }}
              onChangePage={setComparePage}
              onExport={handleExport}
            />
          )}
        </div>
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
