/**
 * Piping Workbench Types — Doc 02 §8, M4.3
 *
 * Pipe specs, runs, fittings, isometric drawings,
 * and piping BOM.
 */

/** 3D point [x, y, z] in mm. */
export type Point3D = [number, number, number];

/** Pipe schedule (wall thickness standard). */
export type PipeSchedule = '5' | '10' | '40' | '80' | '160' | 'XXS';

/** Pipe material. */
export type PipeMaterial = 'carbon_steel' | 'stainless_304' | 'stainless_316' | 'copper' | 'pvc' | 'cpvc';

/** Fitting type. */
export type FittingType = 'elbow_90' | 'elbow_45' | 'tee' | 'reducer' | 'cap' | 'flange' | 'coupling' | 'valve_gate' | 'valve_ball' | 'valve_check';

/** Connection type. */
export type ConnectionType = 'butt_weld' | 'socket_weld' | 'threaded' | 'flanged';

/** Pipe specification (defines diameter, schedule, material). */
export interface PipeSpec {
  id: string;
  name: string;
  /** Nominal pipe size (NPS) in inches (e.g. 2, 4, 6). */
  nominalSize: number;
  schedule: PipeSchedule;
  material: PipeMaterial;
  /** Outer diameter in mm. */
  outerDiameter: number;
  /** Wall thickness in mm. */
  wallThickness: number;
  /** Inner diameter in mm (computed). */
  innerDiameter: number;
  connectionType: ConnectionType;
}

/** A pipe run (routed section of pipe). */
export interface PipeRun {
  id: string;
  name: string;
  specId: string;
  /** Route waypoints in 3D space (mm). */
  waypoints: Point3D[];
  /** Total pipe length in mm (sum of straight segments). */
  totalLength: number;
  /** Fitting IDs along this run. */
  fittingIds: string[];
  createdAt: string;
}

/** A pipe fitting. */
export interface PipeFitting {
  id: string;
  type: FittingType;
  /** Associated pipe run ID. */
  runId: string;
  /** Position in 3D space (mm). */
  position: Point3D;
  /** Nominal size (NPS inches). */
  nominalSize: number;
  /** Second size for reducers (NPS inches). */
  secondarySize?: number;
  /** Angle for elbows (degrees). */
  angle?: number;
  /** Fitting weight in kg. */
  weight: number;
  /** Catalog part number. */
  catalogPN: string;
}

/** Weld symbol for ISO drawing. */
export interface WeldSymbol {
  position: Point3D;
  type: 'butt' | 'fillet' | 'socket';
  /** Weld number for tracking. */
  weldNumber: string;
}

/** ISO drawing line segment (2D projected). */
export interface ISOSegment {
  /** Direction symbol: N, S, E, W, NE, NW, SE, SW, UP, DOWN */
  direction: string;
  /** Length in mm. */
  length: number;
  /** Fitting at end of segment (if any). */
  fitting?: string;
}

/** Isometric drawing output. */
export interface IsometricDrawing {
  runId: string;
  runName: string;
  spec: string;
  segments: ISOSegment[];
  welds: WeldSymbol[];
  totalLength: number;
  fittingCount: number;
  /** Text-based ISO representation. */
  isoText: string;
}

/** Piping BOM item. */
export interface PipingBOMItem {
  type: 'pipe' | 'fitting';
  description: string;
  nominalSize: number;
  material: PipeMaterial;
  quantity: number;
  unitOfMeasure: string;
  catalogPN: string;
  weight: number;
}
