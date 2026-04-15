/**
 * Simulation Manager Types — Doc 02 §9.1
 *
 * Job submission, status tracking, and result storage
 * for all simulation modules (FEA, CFD, motion, etc.).
 */

/** Simulation job types. */
export type SimulationType = 'fea_static' | 'fea_thermal' | 'fea_fatigue' | 'cfd_steady' | 'cfd_transient' | 'motion' | 'custom';

/** Job lifecycle states. */
export type JobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/** Parameters for submitting a simulation job. */
export interface SimJobParams {
  /** Simulation type. */
  type: SimulationType;
  /** Document/shape ID to simulate. */
  documentId: string;
  /** Mesh ID (if pre-generated). */
  meshId?: string;
  /** Solver-specific configuration. */
  solverConfig: Record<string, unknown>;
  /** Boundary conditions. */
  boundaryConditions: BoundaryCondition[];
  /** Material assignments. */
  materials: MaterialAssignment[];
  /** User who submitted the job. */
  submittedBy?: string;
  /** Priority (lower = higher priority). */
  priority?: number;
}

/** A boundary condition applied to a face/edge/vertex. */
export interface BoundaryCondition {
  id: string;
  /** Target entity (face ID, edge ID, etc.). */
  targetId: string;
  /** BC type. */
  type: 'fixed' | 'displacement' | 'force' | 'pressure' | 'temperature' | 'heat_flux' | 'velocity' | 'inlet' | 'outlet' | 'wall';
  /** Values depend on type. */
  values: Record<string, number>;
}

/** Material assigned to a body/region. */
export interface MaterialAssignment {
  /** Target body/region ID. */
  targetId: string;
  /** Material name. */
  materialName: string;
  /** Material properties. */
  properties: MaterialProperties;
}

/** Basic material properties for simulation. */
export interface MaterialProperties {
  /** Young's modulus (Pa). */
  youngsModulus?: number;
  /** Poisson's ratio. */
  poissonsRatio?: number;
  /** Density (kg/m³). */
  density?: number;
  /** Yield strength (Pa). */
  yieldStrength?: number;
  /** Thermal conductivity (W/m·K). */
  thermalConductivity?: number;
  /** Specific heat (J/kg·K). */
  specificHeat?: number;
  /** Dynamic viscosity (Pa·s) — for CFD. */
  viscosity?: number;
}

/** A simulation job record. */
export interface SimJob {
  id: string;
  params: SimJobParams;
  status: JobStatus;
  progress: number; // 0-100
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  resultId: string | null;
}

/** Simulation result handle. */
export interface SimResult {
  id: string;
  jobId: string;
  type: SimulationType;
  /** Summary metrics (max stress, max displacement, etc.). */
  summary: Record<string, number>;
  /** Field data (stress field, displacement field, etc.). */
  fields: SimField[];
  createdAt: string;
}

/** A single result field (e.g. von Mises stress over mesh nodes). */
export interface SimField {
  name: string;
  unit: string;
  min: number;
  max: number;
  mean: number;
  /** Node/element values — in real system this would be a large array or file reference. */
  values: number[];
}
