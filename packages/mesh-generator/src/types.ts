/**
 * Mesh Generator Types — Doc 02 §9
 *
 * Data structures for mesh generation, quality metrics,
 * refinement zones, and export formats.
 */

/** Mesh element types. */
export type ElementType = 'tet4' | 'tet10' | 'hex8' | 'hex20' | 'tri3' | 'tri6' | 'quad4' | 'quad8';

/** Mesh dimensionality. */
export type MeshDimension = '2D' | '3D';

/** A 3D point (node). */
export interface MeshNode {
  id: number;
  x: number;
  y: number;
  z: number;
}

/** A mesh element connecting nodes. */
export interface MeshElement {
  id: number;
  type: ElementType;
  nodeIds: number[];
}

/** Quality metrics for a single element. */
export interface ElementQuality {
  elementId: number;
  aspectRatio: number;
  skewness: number;
  jacobian: number;
}

/** Aggregate mesh quality statistics. */
export interface MeshQualityReport {
  elementCount: number;
  nodeCount: number;
  aspectRatio: { min: number; max: number; mean: number };
  skewness: { min: number; max: number; mean: number };
  jacobian: { min: number; max: number; mean: number };
  qualityPass: boolean;
}

/** Mesh generation parameters. */
export interface MeshParams {
  /** Source geometry handle/ID. */
  shapeId: string;
  /** Target element type. */
  elementType: ElementType;
  /** Global element size (mm). */
  elementSize: number;
  /** Minimum element size (mm). */
  minElementSize?: number;
  /** Growth rate for size gradation (1.0 = uniform). */
  growthRate?: number;
  /** Second-order elements. */
  secondOrder?: boolean;
}

/** A refinement zone for local mesh density control. */
export interface RefinementZone {
  id: string;
  /** Target face/edge/region ID. */
  targetId: string;
  /** Refined element size in this zone (mm). */
  elementSize: number;
  /** Influence radius around target (mm). */
  influenceRadius: number;
}

/** The complete mesh object. */
export interface Mesh {
  id: string;
  shapeId: string;
  dimension: MeshDimension;
  elementType: ElementType;
  nodes: MeshNode[];
  elements: MeshElement[];
  refinementZones: RefinementZone[];
  createdAt: string;
}

/** Supported mesh export formats. */
export type MeshExportFormat = 'gmsh' | 'calculix' | 'vtk' | 'stl';
