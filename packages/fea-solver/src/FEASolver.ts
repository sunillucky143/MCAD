/**
 * FEA Solver — Doc 02 §9.2
 *
 * Finite Element Analysis: material library, boundary condition setup,
 * linear static solver (simplified Ku=F), and result post-processing.
 * In production this would call CalculiX; here we use a simplified
 * analytical solver for testability.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  Material,
  BoundaryCondition,
  BCType,
  FEASetup,
  FEAResult,
  NodeResult,
  AnalysisType,
} from './types';
import { MATERIAL_LIBRARY } from './types';

let nextSetupId = 1;

export class FEASolver implements IModule {
  readonly id = 'fea-solver';
  readonly version = '0.1.0';
  readonly dependencies = ['mesh-generator'];

  private materials = new Map<string, Material>();
  private setups = new Map<string, FEASetup>();
  private results = new Map<string, FEAResult>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.materials.clear();
    this.setups.clear();
    this.results.clear();
    nextSetupId = 1;

    // Load standard material library
    for (const [name, mat] of Object.entries(MATERIAL_LIBRARY)) {
      this.materials.set(name, { ...mat });
    }
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.materials.size} materials, ${this.setups.size} setups`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.materials.clear();
    this.setups.clear();
    this.results.clear();
  }

  // --- Material Library ---

  /** Add or update a material definition. */
  addMaterial(material: Material): void {
    if (!material.name) throw new Error('Material name is required');
    if (material.youngsModulus <= 0) throw new Error("Young's modulus must be positive");
    if (material.poissonsRatio < 0 || material.poissonsRatio >= 0.5) {
      throw new Error("Poisson's ratio must be in [0, 0.5)");
    }
    if (material.density <= 0) throw new Error('Density must be positive');
    if (material.yieldStrength <= 0) throw new Error('Yield strength must be positive');
    this.materials.set(material.name, { ...material });
  }

  /** Get a material by name. */
  getMaterial(name: string): Material | undefined {
    return this.materials.get(name);
  }

  /** List all materials. */
  listMaterials(): Material[] {
    return Array.from(this.materials.values());
  }

  /** Remove a material. */
  removeMaterial(name: string): boolean {
    return this.materials.delete(name);
  }

  // --- FEA Setup ---

  /** Create a new FEA setup. */
  createSetup(meshId: string, analysisType: AnalysisType = 'static'): FEASetup {
    if (!meshId) throw new Error('meshId is required');
    const setup: FEASetup = {
      id: `fea-${nextSetupId++}`,
      analysisType,
      meshId,
      materialAssignments: new Map(),
      boundaryConditions: [],
    };
    this.setups.set(setup.id, setup);
    return setup;
  }

  /** Get a setup by ID. */
  getSetup(setupId: string): FEASetup | undefined {
    return this.setups.get(setupId);
  }

  /** Assign a material to a body/region. */
  assignMaterial(setupId: string, targetId: string, materialName: string): void {
    const setup = this.requireSetup(setupId);
    if (!this.materials.has(materialName)) {
      throw new Error(`Material '${materialName}' not found in library`);
    }
    setup.materialAssignments.set(targetId, materialName);
  }

  /** Add a boundary condition to a setup. */
  addBoundaryCondition(
    setupId: string,
    targetId: string,
    type: BCType,
    magnitude: number,
    direction?: [number, number, number],
  ): BoundaryCondition {
    const setup = this.requireSetup(setupId);

    if ((type === 'force' || type === 'displacement') && !direction) {
      throw new Error(`Direction is required for ${type} boundary condition`);
    }

    const bc: BoundaryCondition = {
      id: `bc-${setup.boundaryConditions.length + 1}`,
      targetId,
      type,
      magnitude,
      direction,
    };
    setup.boundaryConditions.push(bc);
    return bc;
  }

  /** Remove a boundary condition. */
  removeBoundaryCondition(setupId: string, bcId: string): boolean {
    const setup = this.requireSetup(setupId);
    const idx = setup.boundaryConditions.findIndex((bc) => bc.id === bcId);
    if (idx === -1) return false;
    setup.boundaryConditions.splice(idx, 1);
    return true;
  }

  // --- Solver ---

  /**
   * Solve a linear static analysis.
   * This is a simplified analytical solver for demonstration —
   * real implementation would write .inp file and call CalculiX.
   */
  solve(setupId: string): FEAResult {
    const setup = this.requireSetup(setupId);
    const startTime = Date.now();

    if (setup.materialAssignments.size === 0) {
      throw new Error('At least one material assignment is required');
    }
    if (setup.boundaryConditions.length === 0) {
      throw new Error('At least one boundary condition is required');
    }

    const hasConstraint = setup.boundaryConditions.some(
      (bc) => bc.type === 'fixed' || bc.type === 'pinned' || bc.type === 'roller',
    );
    if (!hasConstraint) {
      throw new Error('At least one constraint (fixed/pinned/roller) is required');
    }

    // Get representative material
    const matName = setup.materialAssignments.values().next().value!;
    const material = this.materials.get(matName)!;

    // Collect applied loads
    const forces = setup.boundaryConditions.filter(
      (bc) => bc.type === 'force' || bc.type === 'pressure',
    );
    const totalForce = forces.reduce((sum, f) => sum + Math.abs(f.magnitude), 0);

    // Simplified beam/plate analytical solution
    // σ = F/A, δ = FL/(AE), safety = σ_y/σ
    const crossSection = 100e-6; // 100 mm² cross-section (simplified)
    const length = 0.1; // 100 mm span (simplified)

    const stress = totalForce > 0 ? totalForce / crossSection : 1e6; // Pa
    const displacement = totalForce > 0
      ? (totalForce * length) / (crossSection * material.youngsModulus)
      : 1e-6; // m → convert to mm
    const displacementMm = displacement * 1000;

    const safetyFactor = material.yieldStrength / stress;

    // Generate node results (simplified — evenly distributed)
    const numNodes = 10;
    const nodeResults: NodeResult[] = [];
    for (let i = 0; i < numNodes; i++) {
      const fraction = i / (numNodes - 1);
      const nodeStress = stress * (0.5 + 0.5 * fraction); // linear gradient
      const nodeDisp = displacementMm * fraction;
      const sf = material.yieldStrength / nodeStress;

      nodeResults.push({
        nodeId: i + 1,
        displacement: [nodeDisp * 0.1, nodeDisp * 0.1, nodeDisp * 0.8],
        displacementMagnitude: nodeDisp,
        vonMises: nodeStress,
        principalStress: [nodeStress * 1.1, nodeStress * 0.3, -nodeStress * 0.1],
        safetyFactor: sf,
      });
    }

    // Reaction forces at constrained nodes
    const constraints = setup.boundaryConditions.filter(
      (bc) => bc.type === 'fixed' || bc.type === 'pinned' || bc.type === 'roller',
    );
    const reactionForces = constraints.map((bc, i) => ({
      nodeId: i + 1,
      force: [0, 0, -totalForce / constraints.length] as [number, number, number],
    }));

    const result: FEAResult = {
      setupId,
      analysisType: setup.analysisType,
      converged: true,
      maxDisplacement: displacementMm,
      maxVonMises: stress,
      minSafetyFactor: safetyFactor,
      nodeResults,
      reactionForces,
      solveTimeMs: Date.now() - startTime,
    };

    this.results.set(setupId, result);
    return result;
  }

  /** Get result for a setup. */
  getResult(setupId: string): FEAResult | undefined {
    return this.results.get(setupId);
  }

  // --- Post-processing ---

  /** Get stress distribution summary. */
  getStressSummary(setupId: string): {
    maxVonMises: number;
    minVonMises: number;
    meanVonMises: number;
    maxPrincipal: number;
    minPrincipal: number;
  } {
    const result = this.requireResult(setupId);
    const vm = result.nodeResults.map((n) => n.vonMises);
    const p1 = result.nodeResults.map((n) => n.principalStress[0]);
    const p3 = result.nodeResults.map((n) => n.principalStress[2]);

    return {
      maxVonMises: Math.max(...vm),
      minVonMises: Math.min(...vm),
      meanVonMises: vm.reduce((a, b) => a + b, 0) / vm.length,
      maxPrincipal: Math.max(...p1),
      minPrincipal: Math.min(...p3),
    };
  }

  /** Get displacement summary. */
  getDisplacementSummary(setupId: string): {
    maxMagnitude: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  } {
    const result = this.requireResult(setupId);
    const dx = result.nodeResults.map((n) => Math.abs(n.displacement[0]));
    const dy = result.nodeResults.map((n) => Math.abs(n.displacement[1]));
    const dz = result.nodeResults.map((n) => Math.abs(n.displacement[2]));

    return {
      maxMagnitude: result.maxDisplacement,
      maxX: Math.max(...dx),
      maxY: Math.max(...dy),
      maxZ: Math.max(...dz),
    };
  }

  /** Get safety factor distribution. */
  getSafetyFactorSummary(setupId: string): {
    min: number;
    max: number;
    mean: number;
    nodesBelow1: number;
  } {
    const result = this.requireResult(setupId);
    const sf = result.nodeResults.map((n) => n.safetyFactor);
    return {
      min: Math.min(...sf),
      max: Math.max(...sf),
      mean: sf.reduce((a, b) => a + b, 0) / sf.length,
      nodesBelow1: sf.filter((s) => s < 1).length,
    };
  }

  // --- Helpers ---

  private requireSetup(setupId: string): FEASetup {
    const setup = this.setups.get(setupId);
    if (!setup) throw new Error(`No FEA setup with id ${setupId}`);
    return setup;
  }

  private requireResult(setupId: string): FEAResult {
    const result = this.results.get(setupId);
    if (!result) throw new Error(`No result for setup ${setupId}`);
    return result;
  }
}
