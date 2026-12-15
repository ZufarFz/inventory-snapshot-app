import React from 'react';
import type { GenreReportResult } from '../../shared/types';

export type FontSizePreset = 'small' | 'medium' | 'large';

export const FONT_PRESETS: Record<
  FontSizePreset,
  { label: string; titleSize: string; metaSize: string; tableSize: string }
> = {
  small: {
    label: 'Small',
    titleSize: 'text-[13px]',
    metaSize: 'text-[10px]',
    tableSize: 'text-[10px]',
  },
  medium: {
    label: 'Medium',
    titleSize: 'text-[15px]',
    metaSize: 'text-[11px]',
    tableSize: 'text-[12px]',
  },
  large: {
    label: 'Large',
    titleSize: 'text-[17px]',
    metaSize: 'text-[12px]',
    tableSize: 'text-[14px]',
  },
};

function formatPrintDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatWeight(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return String(Number(val.toFixed(10)));
}

export const PosReceiptPreview: React.FC<{
  report: GenreReportResult;
  fontPreset: FontSizePreset;
}> = ({ report, fontPreset }) => {
  const fontCfg = FONT_PRESETS[fontPreset];

  if (report.groups.length === 0) {
    return (
      <div className="no-print w-full max-w-md rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Tidak ada data snapshot yang cocok dengan filter laporan ini.
      </div>
    );
  }

  return (
    <div
      id="pos-receipt-print"
      className={`w-full max-w-[360px] border border-dashed border-black bg-white p-3 font-mono text-black ${fontCfg.tableSize}`}
    >
      <div className="mb-2 text-center leading-snug">
        <div className={`font-bold tracking-wider ${fontCfg.titleSize}`}>INVENTORY REPORT</div>
        <div className={`mt-1 space-y-0.5 ${fontCfg.metaSize}`}>
          <div>Cabang: {report.branchLabel}</div>
          <div>Stock Date: {report.stockDateLabel}</div>
          <div>Print Date: {formatPrintDate(report.generatedAt)}</div>
        </div>
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      <div className="space-y-2.5">
        {report.groups.map((grp) => (
          <table
            key={grp.kelompok}
            className={`w-full table-fixed border-collapse border border-black ${fontCfg.tableSize}`}
          >
            <colgroup>
              <col style={{ width: '44%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '24%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-black">
                <th className="border-r border-black px-1 py-0.5 text-left font-bold">GENRE</th>
                <th className="border-r border-black px-1 py-0.5 text-right font-bold">BRCD</th>
                <th className="border-r border-black px-1 py-0.5 text-right font-bold">QTY</th>
                <th className="px-1 py-0.5 text-right font-bold">WEIGHT</th>
              </tr>
            </thead>
            <tbody>
              {grp.rows.map((row) => (
                <tr key={row.genre} className="border-b border-dashed border-black">
                  <td className="truncate border-r border-black px-1 py-0.5">{row.genre}</td>
                  <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                    {row.brcd}
                  </td>
                  <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                    {row.qty}
                  </td>
                  <td className="px-1 py-0.5 text-right tabular-nums">
                    {formatWeight(row.weight)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-black font-bold">
                <td className="truncate border-r border-black px-1 py-0.5">^{grp.kelompok}</td>
                <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                  {grp.subtotalBrcd}
                </td>
                <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                  {grp.subtotalQty}
                </td>
                <td className="px-1 py-0.5 text-right tabular-nums">
                  {formatWeight(grp.subtotalWeight)}
                </td>
              </tr>
            </tbody>
          </table>
        ))}
      </div>

      {report.groups.length > 1 && (
        <>
          <div className="my-2 border-t border-dashed border-black" />
          <table
            className={`w-full table-fixed border-collapse border border-black font-bold ${fontCfg.tableSize}`}
          >
            <colgroup>
              <col style={{ width: '44%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '24%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td className="border-r border-black px-1 py-0.5">GRAND TOTAL</td>
                <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                  {report.grandTotalBrcd}
                </td>
                <td className="border-r border-black px-1 py-0.5 text-right tabular-nums">
                  {report.grandTotalQty}
                </td>
                <td className="px-1 py-0.5 text-right tabular-nums">
                  {formatWeight(report.grandTotalWeight)}
                </td>
              </tr>
            </tbody>
          </table>
        </>
      )}
    </div>
  );
};
