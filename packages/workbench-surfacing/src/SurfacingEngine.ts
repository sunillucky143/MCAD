/**
 * Surfacing Engine — Doc 02 §8.1
 *
 * Manages advanced surface operations: boundary surfaces from edge curves,
 * NURBS surface creation/editing, thicken to solid, trim/split, and flatten.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  SurfaceEntity,
  ControlPoint,
  NurbsSurfaceDef,
  FlattenResult,
  ThickenOptions,
} from './types';

/**
 * Injectable kernel for surface operations.
 */
export interface SurfacingKernel {
  /** Create a boundary surface from 3-4 edge curves (shape handles). */
  createBoundarySurface(edgeHandles: string[]): Promise<string>;

  /** Create a NURBS surface from control points. */
  createNurbsSurface(def: NurbsSurfaceDef): Promise<string>;

  /** Thicken a surface into a solid. */
  thickenSurface(
    surfaceHandle: string,
    thickness: number,
    direction: 'both' | 'normal' | 'reverse',
  ): Promise<string>;

  /** Trim a surface with a curve or another surface. */
  trimSurface(surfaceHandle: string, toolHandle: string): Promise<string>;

  /** Flatten a surface to a 2D pattern. */
  flattenSurface(surfaceHandle: string): Promise<FlattenResult>;
}

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

export class SurfacingEngine implements IModule {
  readonly id = 'workbench-surfacing';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private surfaces = new Map<string, SurfaceEntity>();
  private kernel: SurfacingKernel;

  constructor(kernel: SurfacingKernel) {
    this.kernel = kernel;
  }

  async initialize(_config: ModuleConfig): Promise<void> {
    this.surfaces.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.surfaces.size} surfaces`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.surfaces.clear();
  }

  // --- Boundary Surface ---

  /** Create a boundary surface from 3-4 edge curves. */
  async createBoundarySurface(edgeHandles: string[]): Promise<SurfaceEntity> {
    if (edgeHandles.length < 3 || edgeHandles.length > 4) {
      throw new Error('Boundary surface requires 3 or 4 edge curves');
    }

    const shapeHandle = await this.kernel.createBoundarySurface(edgeHandles);

    const entity: SurfaceEntity = {
      id: genId('surf'),
      shapeHandle,
      surfaceType: 'boundary',
      sourceIds: [...edgeHandles],
      createdAt: new Date().toISOString(),
    };
    this.surfaces.set(entity.id, entity);
    return entity;
  }

  // --- NURBS Surface ---

  /** Create a freeform NURBS surface. */
  async createNurbsSurface(
    controlPoints: ControlPoint[][],
    degreeU: number = 3,
    degreeV: number = 3,
  ): Promise<SurfaceEntity> {
    if (controlPoints.length < 2) {
      throw new Error('NURBS surface requires at least 2 rows of control points');
    }
    for (const row of controlPoints) {
      if (row.length < 2) {
        throw new Error('Each row must have at least 2 control points');
      }
    }
    if (degreeU < 1 || degreeV < 1) {
      throw new Error('NURBS degree must be at least 1');
    }

    const uCount = controlPoints.length;
    const vCount = controlPoints[0].length;

    // Generate uniform knot vectors
    const knotsU = this.uniformKnots(uCount, degreeU);
    const knotsV = this.uniformKnots(vCount, degreeV);

    const def: NurbsSurfaceDef = {
      id: genId('nurbs-def'),
      controlPoints,
      degreeU,
      degreeV,
      knotsU,
      knotsV,
    };

    const shapeHandle = await this.kernel.createNurbsSurface(def);

    const entity: SurfaceEntity = {
      id: genId('surf'),
      shapeHandle,
      surfaceType: 'nurbs',
      sourceIds: [],
      createdAt: new Date().toISOString(),
    };
    this.surfaces.set(entity.id, entity);
    return entity;
  }

  /** Generate a uniform knot vector. */
  private uniformKnots(controlPointCount: number, degree: number): number[] {
    const n = controlPointCount + degree + 1;
    const knots: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i <= degree) knots.push(0);
      else if (i >= n - degree - 1) knots.push(1);
      else knots.push((i - degree) / (n - 2 * degree - 1));
    }
    return knots;
  }

  // --- Thicken ---

  /** Thicken a surface into a solid body. */
  async thickenSurface(
    surfaceId: string,
    options: ThickenOptions = { thickness: 1, direction: 'both' },
  ): Promise<SurfaceEntity> {
    const source = this.surfaces.get(surfaceId);
    if (!source) throw new Error(`No surface with id ${surfaceId}`);
    if (options.thickness <= 0) throw new Error('Thickness must be positive');

    const shapeHandle = await this.kernel.thickenSurface(
      source.shapeHandle,
      options.thickness,
      options.direction,
    );

    const entity: SurfaceEntity = {
      id: genId('surf'),
      shapeHandle,
      surfaceType: 'thickened',
      sourceIds: [surfaceId],
      createdAt: new Date().toISOString(),
    };
    this.surfaces.set(entity.id, entity);
    return entity;
  }

  // --- Trim/Split ---

  /** Trim a surface with a tool (curve or surface). */
  async trimSurface(surfaceId: string, toolHandle: string): Promise<SurfaceEntity> {
    const source = this.surfaces.get(surfaceId);
    if (!source) throw new Error(`No surface with id ${surfaceId}`);

    const shapeHandle = await this.kernel.trimSurface(source.shapeHandle, toolHandle);

    const entity: SurfaceEntity = {
      id: genId('surf'),
      shapeHandle,
      surfaceType: 'trimmed',
      sourceIds: [surfaceId],
      createdAt: new Date().toISOString(),
    };
    this.surfaces.set(entity.id, entity);
    return entity;
  }

  // --- Flatten ---

  /** Flatten a surface to a 2D pattern (approximate for non-developable). */
  async flattenSurface(surfaceId: string): Promise<FlattenResult> {
    const source = this.surfaces.get(surfaceId);
    if (!source) throw new Error(`No surface with id ${surfaceId}`);

    return this.kernel.flattenSurface(source.shapeHandle);
  }

  // --- Query ---

  /** Get a surface entity by ID. */
  getSurface(surfaceId: string): SurfaceEntity | undefined {
    return this.surfaces.get(surfaceId);
  }

  /** List all surfaces. */
  listSurfaces(): SurfaceEntity[] {
    return Array.from(this.surfaces.values());
  }
}
