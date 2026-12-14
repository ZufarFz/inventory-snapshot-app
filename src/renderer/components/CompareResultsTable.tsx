import React from 'react';
import type { ComparisonResult } from '../../shared/types';
import { formatNumber } from '../format';

export const CompareResultsTable: React.FC<{
  comparison: ComparisonResult;
}> = ({ comparison }) => (
  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-xs">
        <thead className="bg-slate-50 text-left font-semibold text-slate-600">
          <tr>
            <th className="px-3 py-2.5">Status</th>
            <th className="px-3 py-2.5">Code</th>
            <th className="px-3 py-2.5">SKU</th>
            <th className="px-3 py-2.5">Branch / Warehouse</th>
            <th className="px-3 py-2.5 text-right">Qty A → B (Selisih)</th>
            <th className="px-3 py-2.5 text-right">Weight A → B (Selisih)</th>
            <th className="px-3 py-2.5 text-right">MetalWeight A → B (Selisih)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {comparison.rows.slice(0, 500).map((r) => (
            <tr key={r.key} className="hover:bg-slate-50">
              <td className="px-3 py-2">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    r.status === 'changed'
                      ? 'bg-amber-100 text-amber-800'
                      : r.status === 'added'
                        ? 'bg-emerald-100 text-emerald-800'
                        : r.status === 'removed'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {r.status}
                </span>
              </td>
              <td className="px-3 py-2 font-mono">{r.Code ?? '-'}</td>
              <td className="px-3 py-2">{r.SKU ?? '-'}</td>
              <td className="px-3 py-2">
                {r.BranchName ?? '-'} / {r.Warehouse ?? '-'}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {formatNumber(r.qtyA)} → {formatNumber(r.qtyB)}{' '}
                <span className={r.qtyDiff !== 0 ? 'font-semibold text-blue-700' : 'text-slate-400'}>
                  ({r.qtyDiff > 0 ? '+' : ''}
                  {formatNumber(r.qtyDiff)})
                </span>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {formatNumber(r.weightA)} → {formatNumber(r.weightB)}{' '}
                <span
                  className={r.weightDiff !== 0 ? 'font-semibold text-blue-700' : 'text-slate-400'}
                >
                  ({r.weightDiff > 0 ? '+' : ''}
                  {formatNumber(r.weightDiff)})
                </span>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {formatNumber(r.metalWeightA)} → {formatNumber(r.metalWeightB)}{' '}
                <span
                  className={
                    r.metalWeightDiff !== 0 ? 'font-semibold text-blue-700' : 'text-slate-400'
                  }
                >
                  ({r.metalWeightDiff > 0 ? '+' : ''}
                  {formatNumber(r.metalWeightDiff)})
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {comparison.rows.length > 500 && (
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
        Menampilkan 500 baris pertama dari {comparison.rows.length.toLocaleString('id-ID')} baris.
        Gunakan tombol Export untuk melihat seluruh hasil perbandingan.
      </div>
    )}
  </div>
);
