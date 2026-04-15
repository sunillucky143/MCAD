/**
 * Surfacing Workbench Types — Doc 02 §8.1
 *
 * Data structures for advanced surface operations: boundary surfaces,
 * NURBS editing, thicken, trim/split, and flatten.
 */

/** A 3D point. */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/** A NURBS control point with optional weight. */
export interface ControlPoint extends Point3D {
  weight: number;
}

/** NURBS surface definition. */
export interface NurbsSurfaceDef {
  id: string;
  /** Control point grid [uCount × vCount]. */
  controlPoints: ControlPoint[][];
  /** Degree in U direction. */
  degreeU: number;
  /** Degree in V direction. */
  degreeV: number;
  /** Knot vector in U direction. */
  knotsU: number[];
  /** Knot vector in V direction. */
  knotsV: number[];
}

/** A surface entity tracked by the engine. */
export interface SurfaceEntity {
  id: string;
  /** Shape handle of the surface geometry. */
  shapeHandle: string;
  /** Surface type for display. */
  surfaceType: 'boundary' | 'nurbs' | 'loft' | 'thickened' | 'trimmed' | 'flattened';
  /** Source surface IDs (for derived surfaces). */
  sourceIds: string[];
  createdAt: string;
}

/** Result of flattening a surface. */
export interface FlattenResult {
  /** Shape handle of the flattened 2D pattern. */
  shapeHandle: string;
  /** Approximate flat dimensions in mm. */
  width: number;
  height: number;
  /** Stretch/compression deviation from true developable (0 = perfect). */
  maxDeviation: number;
}

/** Options for surface thicken operation. */
export interface ThickenOptions {
  /** Thickness in mm. */
  thickness: number;
  /** Direction: both = symmetric, normal = outward, reverse = inward. */
  direction: 'both' | 'normal' | 'reverse';
}
