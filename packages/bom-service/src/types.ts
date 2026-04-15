/**
 * BOM Service Types — Doc 02 §8.1
 *
 * Data structures for multi-level Bills of Materials, part numbering,
 * BOM comparison, and export formats.
 */

/** A single item (part or sub-assembly) in the BOM. */
export interface BOMItem {
  id: string;
  /** Part number (auto-generated or user-assigned). */
  partNumber: string;
  /** Display name / description. */
  name: string;
  /** Quantity at this level. */
  quantity: number;
  /** Unit of measure. */
  unit: 'each' | 'kg' | 'm' | 'm²';
  /** Material description (if applicable). */
  material?: string;
  /** Unit weight in kg. */
  unitWeight?: number;
  /** Child items (sub-assembly components). Empty for leaf parts. */
  children: BOMItem[];
  /** Reference to the source document/shape. */
  sourceId?: string;
  /** Item level in the hierarchy (1 = top). */
  level: number;
}

/** A flat BOM row (indented BOM flattened for export). */
export interface FlatBOMRow {
  level: number;
  partNumber: string;
  name: string;
  quantity: number;
  unit: string;
  material: string;
  unitWeight: number;
  totalWeight: number;
}

/** BOM comparison result between two revisions. */
export interface BOMDiffEntry {
  partNumber: string;
  name: string;
  changeType: 'added' | 'removed' | 'quantity_changed' | 'unchanged';
  oldQuantity?: number;
  newQuantity?: number;
}

/** Part numbering scheme configuration. */
export interface NumberingScheme {
  /** Prefix for part numbers (e.g. "P-", "MCP-"). */
  prefix: string;
  /** Number of digits to pad (e.g. 4 → "P-0001"). */
  digits: number;
  /** Next sequence number. */
  nextSequence: number;
  /** Separator between prefix and number. */
  separator: string;
}

/** Default numbering scheme. */
export const DEFAULT_NUMBERING: NumberingScheme = {
  prefix: 'P',
  digits: 4,
  nextSequence: 1,
  separator: '-',
};

/** Supported export formats. */
export type BOMExportFormat = 'csv' | 'json' | 'tsv';
