/**
 * CAM Workbench Types — Doc 02 §8
 *
 * Machining setup, cutting tools, operations, toolpaths,
 * and G-code generation.
 */

/** Machining operation types. */
export type OperationType = 'pocket' | 'profile' | 'drill' | 'face' | 'contour' | 'engrave';

/** Cutting tool types. */
export type ToolType = 'flat_endmill' | 'ball_endmill' | 'drill_bit' | 'face_mill' | 'chamfer_mill';

/** Coolant modes. */
export type CoolantMode = 'off' | 'flood' | 'mist' | 'through_tool';

/** A cutting tool definition. */
export interface CuttingTool {
  id: string;
  name: string;
  type: ToolType;
  /** Tool diameter (mm). */
  diameter: number;
  /** Flute length (mm). */
  fluteLength: number;
  /** Number of flutes. */
  flutes: number;
  /** Tool length (mm). */
  totalLength: number;
}

/** Stock (raw material) definition. */
export interface Stock {
  /** Stock shape. */
  shape: 'box' | 'cylinder';
  /** Dimensions: [width, height, depth] for box, [diameter, height] for cylinder (mm). */
  dimensions: number[];
  /** Material name. */
  material: string;
}

/** Work Coordinate System. */
export interface WCS {
  /** Origin [x, y, z] (mm). */
  origin: [number, number, number];
  /** X-axis direction. */
  xDirection: [number, number, number];
  /** Z-axis direction (spindle axis). */
  zDirection: [number, number, number];
}

/** CAM setup — stock, WCS, tool table. */
export interface CAMSetup {
  id: string;
  /** Part geometry handle. */
  partId: string;
  stock: Stock;
  wcs: WCS;
  tools: CuttingTool[];
  operations: MachiningOperation[];
  createdAt: string;
}

/** Cutting parameters for an operation. */
export interface CuttingParams {
  /** Spindle speed (RPM). */
  spindleSpeed: number;
  /** Feed rate (mm/min). */
  feedRate: number;
  /** Plunge feed rate (mm/min). */
  plungeFeedRate: number;
  /** Depth of cut per pass (mm). */
  depthOfCut: number;
  /** Stepover (mm) — for pocket/face operations. */
  stepover: number;
  coolant: CoolantMode;
}

/** A machining operation. */
export interface MachiningOperation {
  id: string;
  type: OperationType;
  /** Tool ID to use. */
  toolId: string;
  /** Target geometry (face/pocket/hole IDs). */
  targetIds: string[];
  /** Cutting parameters. */
  params: CuttingParams;
  /** Top of stock Z (mm). */
  topZ: number;
  /** Final depth Z (mm). */
  bottomZ: number;
  /** Generated toolpath. */
  toolpath: ToolpathSegment[];
}

/** A single toolpath segment (rapid or cut move). */
export interface ToolpathSegment {
  type: 'rapid' | 'linear' | 'arc_cw' | 'arc_ccw';
  /** End position [x, y, z] (mm). */
  x: number;
  y: number;
  z: number;
  /** Feed rate (mm/min) — 0 for rapid. */
  feedRate: number;
  /** Arc center offsets [i, j] for arc moves. */
  i?: number;
  j?: number;
}

/** G-code post-processor options. */
export interface PostProcessor {
  name: string;
  /** G-code line number increment. */
  lineIncrement: number;
  /** Use absolute (G90) or incremental (G91) positioning. */
  absolute: boolean;
  /** Units: 'mm' (G21) or 'inch' (G20). */
  units: 'mm' | 'inch';
  /** Safe Z height for rapids (mm). */
  safeZ: number;
}

/** Toolpath simulation result. */
export interface SimulationResult {
  /** Estimated machining time (minutes). */
  machiningTime: number;
  /** Total toolpath length (mm). */
  totalLength: number;
  /** Number of tool changes. */
  toolChanges: number;
  /** Material removal volume (mm³). */
  materialRemoved: number;
  /** Collision detected? */
  collisionDetected: boolean;
  /** Collision details if any. */
  collisionDetails: string[];
}
