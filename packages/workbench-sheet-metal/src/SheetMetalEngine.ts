/**
 * Sheet Metal Engine — Doc 02 §8.1
 *
 * Manages sheet metal parts: base flanges, bends, edge flanges, hems,
 * flat patterns (unfold), and sheet metal cuts. Operations are proxied
 * to the geometry kernel via an injectable SheetMetalKernel function.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  SheetMetalParams,
  SheetMetalPart,
  BendDef,
  HemDef,
  HemType,
  FlangeDef,
  FlatPattern,
} from './types';
import { DEFAULT_SHEET_PARAMS } from './types';

/**
 * Injectable kernel interface — each method returns a shape handle.
 * The real implementation calls the Python geometry kernel HTTP API.
 */
export interface SheetMetalKernel {
  /** Create a flat sheet from a rectangular sketch profile. */
  createBaseFlange(
    width: number,
    length: number,
    thickness: number,
  ): Promise<string>;

  /** Apply a bend to an existing sheet body. */
  applyBend(
    shapeHandle: string,
    position: number,
    angle: number,
    radius: number,
    kFactor: number,
    direction: 'up' | 'down',
  ): Promise<string>;

  /** Add an edge flange to an existing sheet body. */
  addEdgeFlange(
    shapeHandle: string,
    edgeIndex: number,
    length: number,
    angle: number,
    bendRadius: number,
    thickness: number,
  ): Promise<string>;

  /** Add a hem (folded edge) to a sheet body. */
  addHem(
    shapeHandle: string,
    edgeIndex: number,
    type: HemType,
    length: number,
    gap: number,
    thickness: number,
  ): Promise<string>;

  /** Unfold a sheet metal part to a flat pattern. */
  unfold(
    shapeHandle: string,
    bends: BendDef[],
    thickness: number,
    kFactor: number,
  ): Promise<FlatPattern>;

  /** Cut through a sheet body with a sketch profile. */
  cutSheet(
    shapeHandle: string,
    sketchHandle: string,
  ): Promise<string>;
}

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

export class SheetMetalEngine implements IModule {
  readonly id = 'workbench-sheet-metal';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private parts = new Map<string, SheetMetalPart>();
  private kernel: SheetMetalKernel;

  constructor(kernel: SheetMetalKernel) {
    this.kernel = kernel;
  }

  async initialize(_config: ModuleConfig): Promise<void> {
    this.parts.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.parts.size} sheet metal parts`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.parts.clear();
  }

  /** Create a base flange (flat sheet) from width × length. */
  async createBaseFlange(
    width: number,
    length: number,
    params: Partial<SheetMetalParams> = {},
  ): Promise<SheetMetalPart> {
    const merged: SheetMetalParams = { ...DEFAULT_SHEET_PARAMS, ...params };
    if (width <= 0 || length <= 0) {
      throw new Error('Width and length must be positive');
    }
    if (merged.thickness <= 0) {
      throw new Error('Thickness must be positive');
    }

    const shapeHandle = await this.kernel.createBaseFlange(
      width,
      length,
      merged.thickness,
    );

    const part: SheetMetalPart = {
      id: genId('sm'),
      shapeHandle,
      params: merged,
      bends: [],
      hems: [],
      flanges: [],
      flatPattern: null,
      createdAt: new Date().toISOString(),
    };
    this.parts.set(part.id, part);
    return part;
  }

  /** Apply a bend to a sheet metal part. */
  async addBend(
    partId: string,
    position: number,
    angle: number,
    direction: 'up' | 'down' = 'up',
    radius?: number,
    kFactor?: number,
  ): Promise<BendDef> {
    const part = this.parts.get(partId);
    if (!part) throw new Error(`No sheet metal part with id ${partId}`);
    if (angle <= 0 || angle > 180) {
      throw new Error('Bend angle must be between 0 and 180 degrees');
    }

    const bendRadius = radius ?? part.params.defaultBendRadius;
    const bendKFactor = kFactor ?? part.params.kFactor;

    const newHandle = await this.kernel.applyBend(
      part.shapeHandle,
      position,
      angle,
      bendRadius,
      bendKFactor,
      direction,
    );

    const bend: BendDef = {
      id: genId('bend'),
      angle,
      radius: bendRadius,
      kFactor: bendKFactor,
      position,
      direction,
    };
    part.bends.push(bend);
    part.shapeHandle = newHandle;
    part.flatPattern = null; // invalidate cached flat pattern
    return bend;
  }

  /** Add an edge flange to a sheet metal part. */
  async addEdgeFlange(
    partId: string,
    edgeIndex: number,
    length: number,
    angle: number = 90,
    bendRadius?: number,
  ): Promise<FlangeDef> {
    const part = this.parts.get(partId);
    if (!part) throw new Error(`No sheet metal part with id ${partId}`);
    if (length <= 0) throw new Error('Flange length must be positive');
    if (angle <= 0 || angle > 180) {
      throw new Error('Flange angle must be between 0 and 180 degrees');
    }

    const br = bendRadius ?? part.params.defaultBendRadius;

    const newHandle = await this.kernel.addEdgeFlange(
      part.shapeHandle,
      edgeIndex,
      length,
      angle,
      br,
      part.params.thickness,
    );

    const flange: FlangeDef = {
      id: genId('flange'),
      edgeIndex,
      length,
      angle,
      bendRadius: br,
    };
    part.flanges.push(flange);
    part.shapeHandle = newHandle;
    part.flatPattern = null;
    return flange;
  }

  /** Add a hem (folded edge) to a sheet metal part. */
  async addHem(
    partId: string,
    edgeIndex: number,
    type: HemType = 'closed',
    length?: number,
    gap?: number,
  ): Promise<HemDef> {
    const part = this.parts.get(partId);
    if (!part) throw new Error(`No sheet metal part with id ${partId}`);

    const hemLength = length ?? part.params.thickness * 4;
    const hemGap = type === 'open' ? (gap ?? part.params.thickness) : 0;

    const newHandle = await this.kernel.addHem(
      part.shapeHandle,
      edgeIndex,
      type,
      hemLength,
      hemGap,
      part.params.thickness,
    );

    const hem: HemDef = {
      id: genId('hem'),
      type,
      length: hemLength,
      gap: hemGap > 0 ? hemGap : undefined,
      edgeIndex,
    };
    part.hems.push(hem);
    part.shapeHandle = newHandle;
    part.flatPattern = null;
    return hem;
  }

  /** Unfold a sheet metal part into a flat pattern. */
  async unfold(partId: string): Promise<FlatPattern> {
    const part = this.parts.get(partId);
    if (!part) throw new Error(`No sheet metal part with id ${partId}`);

    const flat = await this.kernel.unfold(
      part.shapeHandle,
      part.bends,
      part.params.thickness,
      part.params.kFactor,
    );

    part.flatPattern = flat;
    return flat;
  }

  /** Cut through a sheet metal part with a sketch profile. */
  async cutSheet(partId: string, sketchHandle: string): Promise<string> {
    const part = this.parts.get(partId);
    if (!part) throw new Error(`No sheet metal part with id ${partId}`);

    const newHandle = await this.kernel.cutSheet(part.shapeHandle, sketchHandle);
    part.shapeHandle = newHandle;
    part.flatPattern = null;
    return newHandle;
  }

  /** Get a sheet metal part by ID. */
  getPart(partId: string): SheetMetalPart | undefined {
    return this.parts.get(partId);
  }

  /** List all sheet metal parts. */
  listParts(): SheetMetalPart[] {
    return Array.from(this.parts.values());
  }

  /**
   * Calculate bend allowance for a single bend.
   * BA = π/180 × angle × (radius + kFactor × thickness)
   */
  static bendAllowance(
    angle: number,
    radius: number,
    thickness: number,
    kFactor: number,
  ): number {
    return (Math.PI / 180) * angle * (radius + kFactor * thickness);
  }

  /**
   * Calculate bend deduction for a single bend.
   * BD = 2 × (radius + thickness) × tan(angle/2) - BA
   */
  static bendDeduction(
    angle: number,
    radius: number,
    thickness: number,
    kFactor: number,
  ): number {
    const ba = SheetMetalEngine.bendAllowance(angle, radius, thickness, kFactor);
    const setback = (radius + thickness) * Math.tan((angle * Math.PI) / 360);
    return 2 * setback - ba;
  }
}
