/**
 * Sheet Metal Workbench Types — Doc 02 §8.1
 *
 * Data structures for sheet metal operations: base flanges, bends,
 * edge flanges, hems, flat patterns, and cuts.
 */

/** Material thickness and bend parameters. */
export interface SheetMetalParams {
  /** Sheet thickness in mm. */
  thickness: number;
  /** Default bend radius in mm (inside radius). */
  defaultBendRadius: number;
  /** K-factor for bend allowance calculation (0 < k < 1, typically 0.3-0.5). */
  kFactor: number;
}

/** Default sheet metal parameters (mild steel, 1mm). */
export const DEFAULT_SHEET_PARAMS: SheetMetalParams = {
  thickness: 1.0,
  defaultBendRadius: 1.0,
  kFactor: 0.44,
};

/** A bend definition. */
export interface BendDef {
  id: string;
  /** Bend angle in degrees (0 = flat, 90 = right angle). */
  angle: number;
  /** Inside bend radius in mm. */
  radius: number;
  /** K-factor override for this bend (uses sheet default if undefined). */
  kFactor?: number;
  /** Bend line position along the flange (mm from an edge). */
  position: number;
  /** Bend direction: up or down relative to the sheet face normal. */
  direction: 'up' | 'down';
}

/** Types of hem (folded edge). */
export type HemType = 'closed' | 'open' | 'teardrop';

/** A hem definition. */
export interface HemDef {
  id: string;
  type: HemType;
  /** Hem length (depth of the fold) in mm. */
  length: number;
  /** Gap for open hem in mm. */
  gap?: number;
  /** Edge index on the sheet body to apply the hem. */
  edgeIndex: number;
}

/** Flange definition for edge flanges. */
export interface FlangeDef {
  id: string;
  /** Edge index on the sheet body to extend. */
  edgeIndex: number;
  /** Flange length in mm. */
  length: number;
  /** Flange angle in degrees (90 = perpendicular). */
  angle: number;
  /** Bend radius override. */
  bendRadius?: number;
}

/** A flat pattern result from unfolding. */
export interface FlatPattern {
  /** Shape handle of the flattened geometry. */
  shapeHandle: string;
  /** Overall flat dimensions in mm. */
  width: number;
  height: number;
  /** Bend lines in the flat pattern (for manufacturing). */
  bendLines: BendLine[];
  /** Total bend deduction in mm. */
  totalBendDeduction: number;
}

/** A bend line in the flat pattern. */
export interface BendLine {
  /** Start point of the bend line. */
  start: { x: number; y: number };
  /** End point of the bend line. */
  end: { x: number; y: number };
  /** Bend angle in degrees. */
  angle: number;
  /** Bend direction. */
  direction: 'up' | 'down';
}

/** A sheet metal part with all its features. */
export interface SheetMetalPart {
  id: string;
  /** Handle to the current 3D geometry. */
  shapeHandle: string;
  /** Sheet parameters. */
  params: SheetMetalParams;
  /** All bends applied to this part. */
  bends: BendDef[];
  /** All hems applied to this part. */
  hems: HemDef[];
  /** All edge flanges applied to this part. */
  flanges: FlangeDef[];
  /** Cached flat pattern (null until unfold is called). */
  flatPattern: FlatPattern | null;
  createdAt: string;
}
