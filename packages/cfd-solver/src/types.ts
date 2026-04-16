/**
 * CFD Solver Types — Doc 02 §9.3
 *
 * Flow domain setup, boundary conditions, solver parameters,
 * and result extraction for incompressible flow analysis.
 */

/** Flow regime. */
export type FlowRegime = 'laminar' | 'turbulent';

/** Solver algorithm. */
export type SolverAlgorithm = 'SIMPLE' | 'SIMPLEC' | 'PISO';

/** CFD boundary condition types. */
export type CFDBoundaryType = 'inlet' | 'outlet' | 'wall' | 'symmetry' | 'freestream';

/** A CFD boundary condition on a face. */
export interface CFDBoundary {
  id: string;
  /** Target face ID. */
  faceId: string;
  type: CFDBoundaryType;
  /** Velocity vector [vx, vy, vz] (m/s) — for inlet/freestream. */
  velocity?: [number, number, number];
  /** Pressure (Pa) — for outlet. */
  pressure?: number;
  /** Temperature (K) — for thermal coupling. */
  temperature?: number;
  /** Wall roughness (m) — for wall. */
  roughness?: number;
}

/** Fluid properties. */
export interface FluidProperties {
  name: string;
  /** Density (kg/m³). */
  density: number;
  /** Dynamic viscosity (Pa·s). */
  viscosity: number;
  /** Specific heat (J/kg·K). */
  specificHeat?: number;
  /** Thermal conductivity (W/m·K). */
  thermalConductivity?: number;
}

/** CFD setup configuration. */
export interface CFDSetup {
  id: string;
  /** Mesh ID for the flow domain. */
  meshId: string;
  /** Fluid properties. */
  fluid: FluidProperties;
  /** Flow regime. */
  regime: FlowRegime;
  /** Solver algorithm. */
  algorithm: SolverAlgorithm;
  /** Boundary conditions. */
  boundaries: CFDBoundary[];
  /** Max iterations. */
  maxIterations: number;
  /** Convergence tolerance. */
  convergenceTolerance: number;
  /** Reference pressure (Pa). */
  referencePressure: number;
  /** Reference area for force coefficients (m²). */
  referenceArea: number;
  /** Reference velocity magnitude for coefficients (m/s). */
  referenceVelocity: number;
}

/** Per-cell result values. */
export interface CellResult {
  cellId: number;
  velocity: [number, number, number];
  velocityMagnitude: number;
  pressure: number;
  /** Turbulent kinetic energy (m²/s²). */
  tke?: number;
}

/** Force coefficients on a surface. */
export interface ForceCoefficients {
  /** Drag coefficient. */
  cd: number;
  /** Lift coefficient. */
  cl: number;
  /** Side force coefficient. */
  cs: number;
  /** Drag force (N). */
  dragForce: number;
  /** Lift force (N). */
  liftForce: number;
}

/** CFD result summary. */
export interface CFDResult {
  setupId: string;
  converged: boolean;
  iterations: number;
  residuals: { continuity: number; velocityX: number; velocityY: number; velocityZ: number };
  /** Velocity field statistics (m/s). */
  velocity: { min: number; max: number; mean: number };
  /** Pressure field statistics (Pa). */
  pressure: { min: number; max: number; mean: number };
  /** Force coefficients. */
  forces: ForceCoefficients;
  /** Reynolds number. */
  reynoldsNumber: number;
  /** Mass flow rate at inlet (kg/s). */
  massFlowRate: number;
  /** Sample cell results. */
  cellResults: CellResult[];
  solveTimeMs: number;
}

/** Standard fluid library. */
export const FLUID_LIBRARY: Record<string, FluidProperties> = {
  'Air': {
    name: 'Air',
    density: 1.225,
    viscosity: 1.789e-5,
    specificHeat: 1006,
    thermalConductivity: 0.0262,
  },
  'Water': {
    name: 'Water',
    density: 998.2,
    viscosity: 1.003e-3,
    specificHeat: 4182,
    thermalConductivity: 0.606,
  },
  'Oil SAE 30': {
    name: 'Oil SAE 30',
    density: 891,
    viscosity: 0.29,
    specificHeat: 1900,
    thermalConductivity: 0.145,
  },
};
