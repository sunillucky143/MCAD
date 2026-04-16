/**
 * CFD Solver — Doc 02 §9.3
 *
 * Computational Fluid Dynamics: flow domain setup, boundary conditions,
 * steady-state incompressible solver (SIMPLE algorithm), and result
 * extraction with force coefficients. In production this would call
 * OpenFOAM; here we use simplified analytical solutions.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  CFDSetup,
  CFDResult,
  CFDBoundary,
  CFDBoundaryType,
  CellResult,
  FluidProperties,
  FlowRegime,
  SolverAlgorithm,
  ForceCoefficients,
} from './types';
import { FLUID_LIBRARY } from './types';

let nextSetupId = 1;

export class CFDSolver implements IModule {
  readonly id = 'cfd-solver';
  readonly version = '0.1.0';
  readonly dependencies = ['mesh-generator'];

  private fluids = new Map<string, FluidProperties>();
  private setups = new Map<string, CFDSetup>();
  private results = new Map<string, CFDResult>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.fluids.clear();
    this.setups.clear();
    this.results.clear();
    nextSetupId = 1;

    for (const [name, fluid] of Object.entries(FLUID_LIBRARY)) {
      this.fluids.set(name, { ...fluid });
    }
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.fluids.size} fluids, ${this.setups.size} setups`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.fluids.clear();
    this.setups.clear();
    this.results.clear();
  }

  // --- Fluid Library ---

  addFluid(fluid: FluidProperties): void {
    if (!fluid.name) throw new Error('Fluid name is required');
    if (fluid.density <= 0) throw new Error('Density must be positive');
    if (fluid.viscosity <= 0) throw new Error('Viscosity must be positive');
    this.fluids.set(fluid.name, { ...fluid });
  }

  getFluid(name: string): FluidProperties | undefined {
    return this.fluids.get(name);
  }

  listFluids(): FluidProperties[] {
    return Array.from(this.fluids.values());
  }

  // --- Setup ---

  createSetup(
    meshId: string,
    fluidName: string,
    options: {
      regime?: FlowRegime;
      algorithm?: SolverAlgorithm;
      maxIterations?: number;
      convergenceTolerance?: number;
      referenceArea?: number;
    } = {},
  ): CFDSetup {
    if (!meshId) throw new Error('meshId is required');
    const fluid = this.fluids.get(fluidName);
    if (!fluid) throw new Error(`Fluid '${fluidName}' not found`);

    const setup: CFDSetup = {
      id: `cfd-${nextSetupId++}`,
      meshId,
      fluid: { ...fluid },
      regime: options.regime ?? 'turbulent',
      algorithm: options.algorithm ?? 'SIMPLE',
      boundaries: [],
      maxIterations: options.maxIterations ?? 1000,
      convergenceTolerance: options.convergenceTolerance ?? 1e-6,
      referencePressure: 101325,
      referenceArea: options.referenceArea ?? 1.0,
      referenceVelocity: 0,
    };
    this.setups.set(setup.id, setup);
    return setup;
  }

  getSetup(setupId: string): CFDSetup | undefined {
    return this.setups.get(setupId);
  }

  // --- Boundary Conditions ---

  addBoundary(
    setupId: string,
    faceId: string,
    type: CFDBoundaryType,
    options: {
      velocity?: [number, number, number];
      pressure?: number;
      temperature?: number;
      roughness?: number;
    } = {},
  ): CFDBoundary {
    const setup = this.requireSetup(setupId);

    if (type === 'inlet' && !options.velocity) {
      throw new Error('Velocity is required for inlet boundary');
    }

    const bc: CFDBoundary = {
      id: `bc-${setup.boundaries.length + 1}`,
      faceId,
      type,
      ...options,
    };
    setup.boundaries.push(bc);

    // Update reference velocity from inlet
    if (type === 'inlet' && options.velocity) {
      const mag = Math.sqrt(
        options.velocity[0] ** 2 + options.velocity[1] ** 2 + options.velocity[2] ** 2,
      );
      if (mag > setup.referenceVelocity) {
        setup.referenceVelocity = mag;
      }
    }

    return bc;
  }

  removeBoundary(setupId: string, bcId: string): boolean {
    const setup = this.requireSetup(setupId);
    const idx = setup.boundaries.findIndex((b) => b.id === bcId);
    if (idx === -1) return false;
    setup.boundaries.splice(idx, 1);
    return true;
  }

  // --- Solver ---

  solve(setupId: string): CFDResult {
    const setup = this.requireSetup(setupId);
    const startTime = Date.now();

    if (setup.boundaries.length === 0) {
      throw new Error('At least one boundary condition is required');
    }

    const inlets = setup.boundaries.filter((b) => b.type === 'inlet');
    if (inlets.length === 0) {
      throw new Error('At least one inlet boundary is required');
    }

    const outlets = setup.boundaries.filter((b) => b.type === 'outlet');
    if (outlets.length === 0) {
      throw new Error('At least one outlet boundary is required');
    }

    const { fluid } = setup;
    const Uref = setup.referenceVelocity;
    const L = 0.1; // characteristic length (m)

    // Reynolds number
    const Re = (fluid.density * Uref * L) / fluid.viscosity;

    // Mass flow rate (simplified: ρ × U × A)
    const massFlowRate = fluid.density * Uref * setup.referenceArea;

    // Simplified force coefficients based on Reynolds number
    // Cd for a flat plate: Cd ≈ 1.328 / √Re (laminar) or 0.074 / Re^0.2 (turbulent)
    const cd = setup.regime === 'laminar'
      ? 1.328 / Math.sqrt(Math.max(Re, 1))
      : 0.074 / Math.pow(Math.max(Re, 1), 0.2);
    const cl = cd * 0.1; // simplified
    const cs = 0;

    const dynamicPressure = 0.5 * fluid.density * Uref * Uref;
    const dragForce = cd * dynamicPressure * setup.referenceArea;
    const liftForce = cl * dynamicPressure * setup.referenceArea;

    const forces: ForceCoefficients = {
      cd: Math.round(cd * 1e6) / 1e6,
      cl: Math.round(cl * 1e6) / 1e6,
      cs,
      dragForce: Math.round(dragForce * 1000) / 1000,
      liftForce: Math.round(liftForce * 1000) / 1000,
    };

    // Generate sample cell results
    const numCells = 10;
    const cellResults: CellResult[] = [];
    for (let i = 0; i < numCells; i++) {
      const fraction = i / (numCells - 1);
      // Parabolic velocity profile
      const uFraction = 4 * fraction * (1 - fraction);
      const vx = Uref * uFraction;
      const vy = Uref * 0.01 * Math.sin(fraction * Math.PI);
      const vz = 0;
      const mag = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const p = setup.referencePressure - dynamicPressure * uFraction;

      cellResults.push({
        cellId: i + 1,
        velocity: [vx, vy, vz],
        velocityMagnitude: mag,
        pressure: p,
        tke: setup.regime === 'turbulent' ? 0.01 * Uref * Uref * uFraction : undefined,
      });
    }

    const velocities = cellResults.map((c) => c.velocityMagnitude);
    const pressures = cellResults.map((c) => c.pressure);

    const converged = Re < 1e8; // simplified convergence check
    const iterations = converged ? Math.min(setup.maxIterations, Math.round(100 + Re / 1000)) : setup.maxIterations;

    const result: CFDResult = {
      setupId,
      converged,
      iterations,
      residuals: {
        continuity: converged ? 1e-7 : 1e-2,
        velocityX: converged ? 5e-7 : 5e-2,
        velocityY: converged ? 5e-7 : 5e-2,
        velocityZ: converged ? 1e-8 : 1e-3,
      },
      velocity: {
        min: Math.min(...velocities),
        max: Math.max(...velocities),
        mean: velocities.reduce((a, b) => a + b, 0) / velocities.length,
      },
      pressure: {
        min: Math.min(...pressures),
        max: Math.max(...pressures),
        mean: pressures.reduce((a, b) => a + b, 0) / pressures.length,
      },
      forces,
      reynoldsNumber: Math.round(Re),
      massFlowRate: Math.round(massFlowRate * 1000) / 1000,
      cellResults,
      solveTimeMs: Date.now() - startTime,
    };

    this.results.set(setupId, result);
    return result;
  }

  getResult(setupId: string): CFDResult | undefined {
    return this.results.get(setupId);
  }

  // --- Helpers ---

  private requireSetup(setupId: string): CFDSetup {
    const setup = this.setups.get(setupId);
    if (!setup) throw new Error(`No CFD setup with id ${setupId}`);
    return setup;
  }
}
