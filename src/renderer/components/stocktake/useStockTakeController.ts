import { useCallback, useEffect, useState } from 'react';
import type {
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeSession,
  UploadedFileRecord,
} from '../../../shared/types';
import { stripFileExt } from './StockTakeSessionControls';

interface UseStockTakeControllerArgs {
  isAdmin: boolean;
  refreshToken: number;
  onSessionChanged: () => Promise<void>;
}

export function useStockTakeController({
  isAdmin,
  refreshToken,
  onSessionChanged,
}: UseStockTakeControllerArgs) {
  const [topTab, setTopTab] = useState<'scan' | 'list'>('scan');
  const [activeSession, setActiveSession] = useState<StockTakeSession | null>(null);
  const [sessions, setSessions] = useState<StockTakeSession[]>([]);
  const [detailSession, setDetailSession] = useState<StockTakeSession | null>(null);

  const [files, setFiles] = useState<UploadedFileRecord[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState<StockTakeScanRecord | null>(null);
  const [scanAlert, setScanAlert] = useState<{ id: number; title: string; message: string } | null>(
    null,
  );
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

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!scanAlert) return;
    const t = setTimeout(() => setScanAlert(null), 3500);
    return () => clearTimeout(t);
  }, [scanAlert?.id]);

  const showAlert = (message: string, title = 'Scan Ditolak') => {
    setScanAlert({ id: Date.now() + Math.random(), title, message });
  };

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
      setNotice(`Sesi #${created.id} (${stripFileExt(created.file_name)}) dimulai.`);
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'Gagal memulai sesi Stock Take.', 'Gagal Memulai');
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
      setNotice(`Sesi #${sessionId} telah ditutup.`);
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'Gagal menutup sesi Stock Take.', 'Gagal Menutup');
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
      setNotice(`Sesi #${reopened.id} (${stripFileExt(reopened.file_name)}) dilanjutkan.`);
    } catch (err) {
      showAlert(
        err instanceof Error ? err.message : 'Gagal melanjutkan sesi Stock Take.',
        'Gagal Melanjutkan',
      );
    }
  };

  const handleScan = async (barcode: string) => {
    if (!activeSession) return;
    setScanning(true);
    try {
      const res = await window.electronAPI.scanStockTakeBarcode(activeSession.id, barcode);
      setLastScan(res.scan);
      setScanAlert(null);
      await Promise.all([loadSessions(), loadCompare()]);
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'Scan barcode ditolak.', 'Scan Ditolak');
    } finally {
      setScanning(false);
      setFocusTrigger((n) => n + 1);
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
      showAlert(err instanceof Error ? err.message : 'Gagal export Stock Take.', 'Gagal Export');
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

  return {
    topTab,
    setTopTab,
    activeSession,
    sessions,
    detailSession,
    setDetailSession,
    files,
    showCreateModal,
    setShowCreateModal,
    creating,
    scanning,
    lastScan,
    scanAlert,
    setScanAlert,
    focusTrigger,
    compare,
    compareStatus,
    compareSearch,
    comparePage,
    setComparePage,
    compareLoading,
    exporting,
    exportingSessionId,
    notice,
    setNotice,
    handleCreateSession,
    handleCloseSession,
    handleReopenSession,
    handleScan,
    handleExport,
    handleExportSession,
    onStatusFilter,
    onSearchChange,
  };
}
