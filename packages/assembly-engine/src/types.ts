/**
 * Assembly Engine Types — Doc 02 §5, Doc 03 §2.3
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AssemblyComponent {
  id: string;
  partDocId: string;
  name: string;
  position: Vec3;
  rotation: Vec3;  // Euler angles in degrees
  shapeHandle?: string;
}

export type MateType = 'coincident' | 'parallel' | 'distance' | 'concentric' | 'perpendicular';

export interface Mate {
  id: string;
  type: MateType;
  comp1Id: string;
  entity1Id: string;
  comp2Id: string;
  entity2Id: string;
  offset?: number;
}

export interface InterferenceResult {
  component1: string;
  component2: string;
  overlapVolume: number;
}

export interface InterferenceReport {
  hasInterference: boolean;
  pairs: InterferenceResult[];
}

export interface BOMEntry {
  partDocId: string;
  name: string;
  quantity: number;
  children?: BOMEntry[];
}

export interface BOMStructure {
  type: 'flat' | 'multilevel';
  entries: BOMEntry[];
  totalComponents: number;
}

export interface AssemblyTree {
  id: string;
  name: string;
  components: AssemblyComponent[];
  mates: Mate[];
}
