export type SnapshotInsertRow = {
  BranchName: string | null;
  Warehouse: string | null;
  Cargo: string | null;
  Code: string | null;
  Genre: string | null;
  Metal: string | null;
  Category: string | null;
  SKU: string | null;
  Size: string | null;
  'Calc. Method': string | null;
  'Market Price': number | null;
  UOM: string | null;
  Quantity: number | null;
  Weight: number | null;
  MetalWeight: number | null;
  Certificate: string | null;
  NewGoodsTime: string | null;
  Purity: string | null;
};

export interface UpsertFileInput {
  file_name: string;
  file_type_prefix: string | null;
  file_date_tag: string | null;
  file_path: string;
  file_ext: string;
  date_modified: number;
}

export type SqlParam = string | number | bigint | Uint8Array | null;

export const CURRENT_SCHEMA_VERSION = 6;
