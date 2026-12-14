import React, { useState } from 'react';
import { Search } from 'lucide-react';
import type { ItemHistoryRow } from '../../shared/types';
import { formatNumber } from '../format';

export const ItemHistoryPanel: React.FC = () => {
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyRows, setHistoryRows] = useState<ItemHistoryRow[]>([]);
  const [searchingHistory, setSearchingHistory] = useState(false);

  const handleSearchHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!historyQuery.trim()) return;
    setSearchingHistory(true);
    try {
      const rows = await window.electronAPI.getItemHistory(historyQuery);
      setHistoryRows(rows);
    } finally {
      setSearchingHistory(false);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSearchHistory}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Masukkan Code atau SKU untuk melacak riwayat lintas file..."
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={searchingHistory || !historyQuery.trim()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {searchingHistory ? 'Mencari...' : 'Lacak Riwayat'}
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5">File</th>
                <th className="px-3 py-2.5">Tanggal Tag</th>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Branch / Warehouse</th>
                <th className="px-3 py-2.5 text-right">Quantity</th>
                <th className="px-3 py-2.5 text-right">Weight</th>
                <th className="px-3 py-2.5 text-right">MetalWeight</th>
                <th className="px-3 py-2.5 text-right">Market Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {historyRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                    Masukkan Code atau SKU untuk melihat riwayat kemunculannya di berbagai snapshot.
                  </td>
                </tr>
              ) : (
                historyRows.map((r, idx) => (
                  <tr key={`${r.uploaded_file_id}-${idx}`} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-blue-700">{r.file_name}</td>
                    <td className="px-3 py-2">{r.file_date_tag ?? '-'}</td>
                    <td className="px-3 py-2 font-mono">{r.Code ?? '-'}</td>
                    <td className="px-3 py-2">{r.SKU ?? '-'}</td>
                    <td className="px-3 py-2">
                      {r.BranchName ?? '-'} / {r.Warehouse ?? '-'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.Quantity)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.Weight)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(r.MetalWeight)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(r['Market Price'])}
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
};
