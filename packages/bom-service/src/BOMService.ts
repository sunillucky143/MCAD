/**
 * BOM Service — Doc 02 §8.1
 *
 * Manages multi-level Bills of Materials: hierarchical BOM tree,
 * auto part numbering, BOM comparison between revisions, and export.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  BOMItem,
  FlatBOMRow,
  BOMDiffEntry,
  NumberingScheme,
  BOMExportFormat,
} from './types';
import { DEFAULT_NUMBERING } from './types';

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

export class BOMService implements IModule {
  readonly id = 'bom-service';
  readonly version = '0.1.0';
  readonly dependencies = ['assembly-engine'];

  private boms = new Map<string, BOMItem>();
  private numbering: NumberingScheme;

  constructor(numbering?: Partial<NumberingScheme>) {
    this.numbering = { ...DEFAULT_NUMBERING, ...numbering };
  }

  async initialize(_config: ModuleConfig): Promise<void> {
    this.boms.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.boms.size} BOMs`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.boms.clear();
  }

  // --- Part Numbering ---

  /** Generate the next part number from the scheme. */
  generatePartNumber(): string {
    const num = String(this.numbering.nextSequence).padStart(this.numbering.digits, '0');
    const pn = `${this.numbering.prefix}${this.numbering.separator}${num}`;
    this.numbering.nextSequence++;
    return pn;
  }

  /** Manually set a part number for an item. */
  setPartNumber(bomId: string, itemId: string, partNumber: string): void {
    const root = this.boms.get(bomId);
    if (!root) throw new Error(`No BOM with id ${bomId}`);
    const item = this.findItem(root, itemId);
    if (!item) throw new Error(`No item with id ${itemId}`);
    item.partNumber = partNumber;
  }

  /** Get the current numbering scheme. */
  getNumberingScheme(): NumberingScheme {
    return { ...this.numbering };
  }

  /** Update the numbering scheme. */
  setNumberingScheme(scheme: Partial<NumberingScheme>): void {
    Object.assign(this.numbering, scheme);
  }

  // --- BOM Tree ---

  /** Create a new top-level BOM. */
  createBOM(name: string, sourceId?: string): BOMItem {
    const item: BOMItem = {
      id: genId('bom'),
      partNumber: this.generatePartNumber(),
      name,
      quantity: 1,
      unit: 'each',
      children: [],
      sourceId,
      level: 1,
    };
    this.boms.set(item.id, item);
    return item;
  }

  /** Add a child item to a BOM node. */
  addItem(
    bomId: string,
    parentId: string,
    name: string,
    quantity: number = 1,
    options: {
      material?: string;
      unitWeight?: number;
      unit?: BOMItem['unit'];
      sourceId?: string;
    } = {},
  ): BOMItem {
    const root = this.boms.get(bomId);
    if (!root) throw new Error(`No BOM with id ${bomId}`);
    if (quantity <= 0) throw new Error('Quantity must be positive');

    const parent = this.findItem(root, parentId);
    if (!parent) throw new Error(`No item with id ${parentId}`);

    const item: BOMItem = {
      id: genId('item'),
      partNumber: this.generatePartNumber(),
      name,
      quantity,
      unit: options.unit ?? 'each',
      material: options.material,
      unitWeight: options.unitWeight,
      children: [],
      sourceId: options.sourceId,
      level: parent.level + 1,
    };
    parent.children.push(item);
    return item;
  }

  /** Get a BOM by ID. */
  getBOM(bomId: string): BOMItem | undefined {
    return this.boms.get(bomId);
  }

  /** List all top-level BOMs. */
  listBOMs(): BOMItem[] {
    return Array.from(this.boms.values());
  }

  // --- Flatten ---

  /** Flatten a hierarchical BOM into rows for export. */
  flatten(bomId: string): FlatBOMRow[] {
    const root = this.boms.get(bomId);
    if (!root) throw new Error(`No BOM with id ${bomId}`);

    const rows: FlatBOMRow[] = [];
    this.flattenRecursive(root, 1, rows);
    return rows;
  }

  private flattenRecursive(
    item: BOMItem,
    parentQty: number,
    rows: FlatBOMRow[],
  ): void {
    const effectiveQty = item.quantity * parentQty;
    const unitWeight = item.unitWeight ?? 0;
    rows.push({
      level: item.level,
      partNumber: item.partNumber,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      material: item.material ?? '',
      unitWeight,
      totalWeight: Math.round(unitWeight * effectiveQty * 100) / 100,
    });
    for (const child of item.children) {
      this.flattenRecursive(child, effectiveQty, rows);
    }
  }

  // --- Comparison ---

  /** Compare two BOMs and return differences. */
  compare(bomIdA: string, bomIdB: string): BOMDiffEntry[] {
    const bomA = this.boms.get(bomIdA);
    const bomB = this.boms.get(bomIdB);
    if (!bomA) throw new Error(`No BOM with id ${bomIdA}`);
    if (!bomB) throw new Error(`No BOM with id ${bomIdB}`);

    const flatA = new Map<string, FlatBOMRow>();
    const flatB = new Map<string, FlatBOMRow>();

    for (const row of this.flatten(bomIdA)) {
      flatA.set(row.partNumber, row);
    }
    for (const row of this.flatten(bomIdB)) {
      flatB.set(row.partNumber, row);
    }

    const diff: BOMDiffEntry[] = [];
    const allParts = new Set([...flatA.keys(), ...flatB.keys()]);

    for (const pn of allParts) {
      const a = flatA.get(pn);
      const b = flatB.get(pn);

      if (a && !b) {
        diff.push({ partNumber: pn, name: a.name, changeType: 'removed', oldQuantity: a.quantity });
      } else if (!a && b) {
        diff.push({ partNumber: pn, name: b.name, changeType: 'added', newQuantity: b.quantity });
      } else if (a && b && a.quantity !== b.quantity) {
        diff.push({
          partNumber: pn,
          name: b.name,
          changeType: 'quantity_changed',
          oldQuantity: a.quantity,
          newQuantity: b.quantity,
        });
      } else if (a && b) {
        diff.push({ partNumber: pn, name: b.name, changeType: 'unchanged' });
      }
    }

    return diff;
  }

  // --- Export ---

  /** Export a flattened BOM in the specified format. */
  export(bomId: string, format: BOMExportFormat = 'csv'): string {
    const rows = this.flatten(bomId);

    if (format === 'json') {
      return JSON.stringify(rows, null, 2);
    }

    const sep = format === 'tsv' ? '\t' : ',';
    const headers = ['Level', 'Part Number', 'Name', 'Qty', 'Unit', 'Material', 'Unit Weight (kg)', 'Total Weight (kg)'];
    const lines = [headers.join(sep)];

    for (const row of rows) {
      const indent = '  '.repeat(row.level - 1);
      lines.push([
        row.level,
        row.partNumber,
        `${indent}${row.name}`,
        row.quantity,
        row.unit,
        row.material,
        row.unitWeight,
        row.totalWeight,
      ].join(sep));
    }

    return lines.join('\n');
  }

  // --- Helpers ---

  private findItem(node: BOMItem, itemId: string): BOMItem | null {
    if (node.id === itemId) return node;
    for (const child of node.children) {
      const found = this.findItem(child, itemId);
      if (found) return found;
    }
    return null;
  }
}
