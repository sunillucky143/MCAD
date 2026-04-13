/**
 * Weldments Workbench Types — Doc 02 §8.1
 *
 * Data structures for structural profile sweeps, trims, weld beads,
 * and cut list generation.
 */

/** Standard structural profile types. */
export type ProfileType =
  | 'I-beam'
  | 'C-channel'
  | 'rectangular-tube'
  | 'round-tube'
  | 'angle'
  | 'T-section';

/** Cross-section dimensions for a structural profile. */
export interface ProfileDimensions {
  /** Overall height in mm. */
  height: number;
  /** Overall width in mm (flange width for I/C/T). */
  width: number;
  /** Web thickness in mm. */
  webThickness: number;
  /** Flange thickness in mm (same as web for tubes). */
  flangeThickness: number;
  /** Wall thickness for tubes in mm (0 for solid sections). */
  wallThickness?: number;
}

/** A profile definition from the library. */
export interface ProfileDefinition {
  id: string;
  name: string;
  type: ProfileType;
  dimensions: ProfileDimensions;
  /** Standard designation (e.g. "W8x31", "C6x8.2"). */
  standard?: string;
  /** Cross-sectional area in mm². */
  area: number;
  /** Weight per unit length in kg/m. */
  weightPerMeter: number;
}

/** A 3D point. */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/** A structural member (profile swept along a path). */
export interface StructuralMember {
  id: string;
  profileId: string;
  /** Start point of the member center line. */
  start: Point3D;
  /** End point of the member center line. */
  end: Point3D;
  /** Shape handle of the swept 3D geometry. */
  shapeHandle: string;
  /** Computed length in mm. */
  length: number;
  /** Trim state at each end. */
  trimStart: TrimDef | null;
  trimEnd: TrimDef | null;
}

/** Trim types at member joints. */
export type TrimType = 'miter' | 'cope' | 'butt' | 'none';

/** Trim definition at a member end. */
export interface TrimDef {
  type: TrimType;
  /** ID of the other member at the joint. */
  againstMemberId: string;
  /** Angle of the trim in degrees (for miter). */
  angle?: number;
}

/** Weld bead types. */
export type WeldType = 'fillet' | 'groove' | 'spot' | 'plug';

/** A weld bead annotation between two members. */
export interface WeldBead {
  id: string;
  type: WeldType;
  /** Member IDs being joined. */
  memberA: string;
  memberB: string;
  /** Weld size in mm (leg length for fillet, depth for groove). */
  size: number;
  /** Weld length in mm (0 = full length). */
  length: number;
  /** Weld symbol text for drawings. */
  symbol: string;
}

/** A row in the cut list. */
export interface CutListEntry {
  profileId: string;
  profileName: string;
  /** Number of pieces at this length. */
  quantity: number;
  /** Cut length in mm. */
  length: number;
  /** Total length for this entry in mm. */
  totalLength: number;
  /** Weight per piece in kg. */
  weightPerPiece: number;
  /** Total weight for this entry in kg. */
  totalWeight: number;
}

/** A complete weldment assembly. */
export interface WeldmentAssembly {
  id: string;
  members: StructuralMember[];
  welds: WeldBead[];
  createdAt: string;
}
