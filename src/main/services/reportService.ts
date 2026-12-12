import type { GenreReportFilter, GenreReportResult } from '../../shared/types';
import type { SnapshotDatabase } from '../database';

export function getGenreReport(
  db: SnapshotDatabase,
  filter: GenreReportFilter,
): GenreReportResult {
  return db.getGenreReport(filter);
}
