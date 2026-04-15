/**
 * FEA Solver Types — Doc 02 §9.2
 *
 * Material definitions, boundary conditions, solver setup,
 * and result post-processing data structures.
 */

/** Analysis types supported. */
export type AnalysisType = 'static' | 'thermal' | 'modal';

/** Material definition. */
export interface Material {
  name: string;
  /** Young's modulus (Pa). */
  youngsModulus: number;
  /** Poisson's ratio (dimensionless). */
  poissonsRatio: number;
  /** Density (kg/m³). */
  density: number;
  /** Yield strength (Pa). */
  yieldStrength: number;
  /** Ultimate tensile strength (Pa). */
  ultimateStrength?: number;
  /** Thermal conductivity (W/m·K). */
  thermalConductivity?: number;
  /** Specific heat capacity (J/kg·K). */
  specificHeat?: number;
  /** Coefficient of thermal expansion (1/K). */
  thermalExpansion?: number;
}

/** Boundary condition types. */
export type BCType = 'fixed' | 'pinned' | 'roller' | 'displacement' | 'force' | 'pressure' | 'temperature';

/** A boundary condition applied to a region. */
export interface BoundaryCondition {
  id: string;
  /** Target face/edge/vertex ID. */
  targetId: string;
  type: BCType;
  /** Direction vector (for force/displacement). */
  direction?: [number, number, number];
  /** Magnitude (N for force, Pa for pressure, mm for displacement, °C for temperature). */
  magnitude: number;
}

/** FEA setup configuration. */
export interface FEASetup {
  id: string;
  analysisType: AnalysisType;
  /** Mesh ID to solve on. */
  meshId: string;
  /** Material assignments: targetId → material name. */
  materialAssignments: Map<string, string>;
  /** Boundary conditions. */
  boundaryConditions: BoundaryCondition[];
  /** Number of modes for modal analysis. */
  numModes?: number;
}

/** Per-node result values. */
export interface NodeResult {
  nodeId: number;
  /** Displacement vector [dx, dy, dz] in mm. */
  displacement: [number, number, number];
  /** Displacement magnitude in mm. */
  displacementMagnitude: number;
  /** Von Mises stress (Pa). */
  vonMises: number;
  /** Principal stresses [σ1, σ2, σ3] (Pa). */
  principalStress: [number, number, number];
  /** Safety factor (yield strength / von Mises). */
  safetyFactor: number;
}

/** FEA result summary. */
export interface FEAResult {
  setupId: string;
  analysisType: AnalysisType;
  converged: boolean;
  /** Max displacement magnitude (mm). */
  maxDisplacement: number;
  /** Max von Mises stress (Pa). */
  maxVonMises: number;
  /** Minimum safety factor. */
  minSafetyFactor: number;
  /** Node results. */
  nodeResults: NodeResult[];
  /** Reaction forces at constrained nodes [Fx, Fy, Fz] (N). */
  reactionForces: { nodeId: number; force: [number, number, number] }[];
  solveTimeMs: number;
}

/** Standard material library entries. */
export const MATERIAL_LIBRARY: Record<string, Material> = {
  'Steel AISI 1020': {
    name: 'Steel AISI 1020',
    youngsModulus: 200e9,
    poissonsRatio: 0.29,
    density: 7870,
    yieldStrength: 350e6,
    ultimateStrength: 420e6,
    thermalConductivity: 51.9,
    specificHeat: 486,
    thermalExpansion: 11.7e-6,
  },
  'Steel AISI 304': {
    name: 'Steel AISI 304',
    youngsModulus: 193e9,
    poissonsRatio: 0.29,
    density: 8000,
    yieldStrength: 215e6,
    ultimateStrength: 505e6,
    thermalConductivity: 16.2,
    specificHeat: 500,
    thermalExpansion: 17.3e-6,
  },
  'Aluminum 6061-T6': {
    name: 'Aluminum 6061-T6',
    youngsModulus: 68.9e9,
    poissonsRatio: 0.33,
    density: 2700,
    yieldStrength: 276e6,
    ultimateStrength: 310e6,
    thermalConductivity: 167,
    specificHeat: 896,
    thermalExpansion: 23.6e-6,
  },
  'Titanium Ti-6Al-4V': {
    name: 'Titanium Ti-6Al-4V',
    youngsModulus: 113.8e9,
    poissonsRatio: 0.342,
    density: 4430,
    yieldStrength: 880e6,
    ultimateStrength: 950e6,
    thermalConductivity: 6.7,
    specificHeat: 526,
    thermalExpansion: 8.6e-6,
  },
  'Copper C11000': {
    name: 'Copper C11000',
    youngsModulus: 117e9,
    poissonsRatio: 0.34,
    density: 8940,
    yieldStrength: 69e6,
    ultimateStrength: 220e6,
    thermalConductivity: 388,
    specificHeat: 385,
    thermalExpansion: 16.9e-6,
  },
};
