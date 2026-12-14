import React, { useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { BackupSettings } from '../../../shared/types';

export const WEEKDAYS = [
  { day: 1, label: 'Sen' },
  { day: 2, label: 'Sel' },
  { day: 3, label: 'Rab' },
  { day: 4, label: 'Kam' },
  { day: 5, label: 'Jum' },
  { day: 6, label: 'Sab' },
  { day: 0, label: 'Min' },
];

function dateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const BackupCalendarModal: React.FC<{
  backup: BackupSettings;
  onClose: () => void;
}> = ({ backup, onClose }) => {
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const renderCalendarDays = () => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const today = new Date();
    const todayKey = dateKey(today);
    const lastBackupKey = backup.lastBackupAt ? dateKey(new Date(backup.lastBackupAt)) : null;

    const scheduledKeys = new Set<string>();
    if (backup.autoBackupEnabled) {
      const daysOfWeek = backup.scheduleDaysOfWeek ?? [];
      if (daysOfWeek.length > 0) {
        for (let d = 1; d <= daysInMonth; d++) {
          const dt = new Date(year, month, d);
          if (
            dt >= new Date(today.getFullYear(), today.getMonth(), today.getDate()) &&
            daysOfWeek.includes(dt.getDay())
          ) {
            scheduledKeys.add(dateKey(dt));
          }
        }
      } else {
        const step = Math.max(1, backup.intervalDays);
        const anchor = backup.lastBackupAt ? new Date(backup.lastBackupAt) : today;
        const cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
        if (backup.lastBackupAt) {
          cursor.setDate(cursor.getDate() + step);
        }
        const monthEnd = new Date(year, month, daysInMonth);
        let guard = 0;
        while (cursor <= monthEnd && guard < 400) {
          if (cursor.getFullYear() === year && cursor.getMonth() === month) {
            scheduledKeys.add(dateKey(cursor));
          }
          cursor.setDate(cursor.getDate() + step);
          guard++;
        }
      }
    }

    const cells: React.ReactNode[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(<div key={`empty-${i}`} className="h-9" />);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      const key = dateKey(dt);
      const isLastBackup = lastBackupKey === key;
      const isScheduled = scheduledKeys.has(key);
      const isToday = todayKey === key;

      let cellClass = 'text-slate-700 hover:bg-slate-100';
      if (isLastBackup) {
        cellClass = 'bg-emerald-600 font-bold text-white';
      } else if (isScheduled) {
        cellClass = 'bg-blue-100 font-semibold text-blue-800 ring-1 ring-blue-300';
      } else if (isToday) {
        cellClass = 'bg-amber-100 font-semibold text-amber-900 ring-1 ring-amber-300';
      }

      cells.push(
        <div
          key={key}
          title={
            isLastBackup
              ? 'Backup Terakhir'
              : isScheduled
                ? `Jadwal Auto-Backup (${backup.scheduleTime || '21:00'})`
                : isToday
                  ? 'Hari Ini'
                  : undefined
          }
          className={`flex h-9 items-center justify-center rounded-lg text-xs ${cellClass}`}
        >
          {d}
        </div>,
      );
    }

    return cells;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">Kalender Jadwal Backup</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() =>
              setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
            }
            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-slate-900">
            {calMonth.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}
          </span>
          <button
            type="button"
            onClick={() =>
              setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
            }
            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
          {WEEKDAYS.map((w) => (
            <div key={w.day} className="py-1">
              {w.label}
            </div>
          ))}
          {renderCalendarDays()}
        </div>

        <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-600" /> Backup Terakhir
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-blue-100 ring-1 ring-blue-300" /> Jadwal Auto-Backup (
            {backup.scheduleTime || '21:00'})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-amber-100 ring-1 ring-amber-300" /> Hari Ini
          </span>
        </div>
      </div>
    </div>
  );
};
