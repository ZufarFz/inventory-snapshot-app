import path from 'node:path';
import * as XLSX from 'xlsx';
import type { SnapshotInsertRow } from './database';

export const SUPPORTED_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv', '.tsv', '.ods']);

export interface ParsedFileNameMeta {
  file_type_prefix: string | null;
  file_date_tag: string | null;
}

/**
 * Extracts type prefix and date tag from filenames like E20261201.xlsx or B20261201.csv.
 */
export function parseFileNameMeta(fileName: string): ParsedFileNameMeta {
  const baseName = path.basename(fileName, path.extname(fileName)).trim();
  const match = /^([A-Za-z]+)[_-]?(\d{8}|\d{6}|\d{4}-\d{2}-\d{2})/.exec(baseName);
  if (match) {
    return {
      file_type_prefix: match[1].toUpperCase(),
      file_date_tag: match[2].replace(/-/g, ''),
    };
  }

  const prefixMatch = /^([A-Za-z]+)/.exec(baseName);
  const dateMatch = /(\d{8})/.exec(baseName);
  return {
    file_type_prefix: prefixMatch ? prefixMatch[1].toUpperCase() : null,
    file_date_tag: dateMatch ? dateMatch[1] : null,
  };
}

function toTextOrNull(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  return str === '' ? null : str;
}

function toNumberOrNull(val: unknown): number | null {
  if (val === undefined || val === null) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const cleaned = String(val).replace(/,/g, '').trim();
  if (cleaned === '') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parses .xlsx, .xls, .csv, .tsv, .ods into SnapshotInsertRow[].
 * Uses raw: false / formatted text for Code and NewGoodsTime to preserve leading zeros
 * and exact timestamp strings without timezone conversion.
 */
export function parseInventoryFile(filePath: string): SnapshotInsertRow[] {
  const ext = path.extname(filePath).toLowerCase();
  const isDelimitedText = ext === '.csv' || ext === '.tsv';

  const workbook = XLSX.readFile(filePath, {
    raw: isDelimitedText,
    cellDates: false,
    cellText: true,
    type: 'file',
  });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return [];
  }

  const sheet = workbook.Sheets[firstSheetName];
  // For CSV/TSV, raw: true preserves exact text ("0123", "2026-06-08 12:30:28") without date/number coercion.
  // For XLSX/XLS/ODS, raw: false uses formatted cell text so leading zeros and timestamps stay intact.
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    raw: isDelimitedText,
    defval: null,
  });

  const rows: SnapshotInsertRow[] = [];
  for (const r of rawRows) {
    rows.push({
      BranchName: toTextOrNull(r['BranchName']),
      Warehouse: toTextOrNull(r['Warehouse']),
      Cargo: toTextOrNull(r['Cargo']),
      Code: toTextOrNull(r['Code']),
      Genre: toTextOrNull(r['Genre']),
      Metal: toTextOrNull(r['Metal']),
      Category: toTextOrNull(r['Category']),
      SKU: toTextOrNull(r['SKU']),
      Size: toTextOrNull(r['Size']),
      'Calc. Method': toTextOrNull(r['Calc. Method']),
      'Market Price': toNumberOrNull(r['Market Price']),
      UOM: toTextOrNull(r['UOM']),
      Quantity: toNumberOrNull(r['Quantity']),
      Weight: toNumberOrNull(r['Weight']),
      MetalWeight: toNumberOrNull(r['MetalWeight']),
      Certificate: toTextOrNull(r['Certificate']),
      NewGoodsTime: toTextOrNull(r['NewGoodsTime']),
      Purity: toTextOrNull(r['Purity']),
    });
  }

  return rows;
}

export interface ParsedGenreMapping {
  genre: string;
  kelompok: string;
}

/**
 * Extracts group name from header lines like "^Zurve(Value:0)" -> "Zurve".
 */
export function parseGenreGroupHeader(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('^')) return null;
  const withoutCaret = trimmed.slice(1);
  const withoutParens = withoutCaret.replace(/\([^)]*\)\s*$/, '').trim();
  return withoutParens || null;
}

/**
 * Parses messy 3-row-pattern Excel/CSV genre files:
 *   1) ^GroupName(Value:0) -> group name
 *   2) GENRE1,GENRE2,...   -> comma-separated genres under current group
 *   3) EmplWeight:...      -> ignored
 */
export function parseGenreFile(filePath: string): ParsedGenreMapping[] {
  const workbook = XLSX.readFile(filePath, {
    raw: true,
    cellDates: false,
    type: 'file',
  });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return [];
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  const resultMap = new Map<string, string>();
  let currentGroup: string | null = null;

  for (const row of matrix) {
    const cells = row
      .map((cell) => (cell === null || cell === undefined ? '' : String(cell).trim()))
      .filter((c) => c !== '');

    if (cells.length === 0) continue;

    const firstCell = cells[0];

    // Ignore EmplWeight lines
    if (/^EmplWeight\b/i.test(firstCell)) {
      continue;
    }

    // Group header line starting with ^
    if (firstCell.startsWith('^')) {
      currentGroup = parseGenreGroupHeader(firstCell);
      continue;
    }

    // Genre list line (comma-separated, possibly spanning multiple cells if CSV/split)
    if (currentGroup) {
      const combined = cells.join(',');
      const tokens = combined
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t !== '');

      for (const genre of tokens) {
        resultMap.set(genre, currentGroup);
      }
    }
  }

  return Array.from(resultMap.entries()).map(([genre, kelompok]) => ({
    genre,
    kelompok,
  }));
}

