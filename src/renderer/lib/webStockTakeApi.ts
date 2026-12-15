import type { ElectronAPI } from '../../main/preload';
import type {
  StockTakeCompareResult,
  StockTakeScanRecord,
  StockTakeScanResult,
  StockTakeSession,
} from '../../shared/types';
import type { WebTransport } from './webTransport';

export function createWebStockTakeApi(
  requestJson: WebTransport['requestJson'],
  downloadBinary: WebTransport['downloadBinary'],
): Pick<
  ElectronAPI,
  | 'getActiveStockTake'
  | 'listStockTakes'
  | 'createStockTake'
  | 'closeStockTake'
  | 'reopenStockTake'
  | 'scanStockTakeBarcode'
  | 'listStockTakeScans'
  | 'deleteStockTakeScan'
  | 'compareStockTake'
  | 'exportStockTake'
> {
  return {
    getActiveStockTake: (): Promise<StockTakeSession | null> =>
      requestJson('/api/stock-take/active'),

    listStockTakes: (): Promise<StockTakeSession[]> => requestJson('/api/stock-take'),

    createStockTake: (uploadedFileId: number, title?: string): Promise<StockTakeSession> =>
      requestJson('/api/stock-take', {
        method: 'POST',
        body: JSON.stringify({ uploadedFileId, title }),
      }),

    closeStockTake: (stockTakeId: number): Promise<StockTakeSession> =>
      requestJson(`/api/stock-take/${stockTakeId}/close`, { method: 'POST' }),

    reopenStockTake: (stockTakeId: number): Promise<StockTakeSession> =>
      requestJson(`/api/stock-take/${stockTakeId}/reopen`, { method: 'POST' }),

    scanStockTakeBarcode: (stockTakeId: number, barcode: string): Promise<StockTakeScanResult> =>
      requestJson(`/api/stock-take/${stockTakeId}/scan`, {
        method: 'POST',
        body: JSON.stringify({ barcode }),
      }),

    listStockTakeScans: (stockTakeId: number, limit = 100): Promise<StockTakeScanRecord[]> =>
      requestJson(`/api/stock-take/${stockTakeId}/scans?limit=${limit}`),

    deleteStockTakeScan: (scanId: number): Promise<StockTakeSession> =>
      requestJson(`/api/stock-take/scans/${scanId}`, { method: 'DELETE' }),

    compareStockTake: (stockTakeId, options): Promise<StockTakeCompareResult> =>
      requestJson(`/api/stock-take/${stockTakeId}/compare`, {
        method: 'POST',
        body: JSON.stringify(options ?? {}),
      }),

    exportStockTake: (
      stockTakeId,
      statusFilter: 'all' | 'matched' | 'missing' | 'mine' = 'all',
      search,
    ) =>
      downloadBinary(
        `/api/stock-take/${stockTakeId}/export`,
        { statusFilter, search, format: 'xlsx' },
        `stock_take_${stockTakeId}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      ),
  };
}
