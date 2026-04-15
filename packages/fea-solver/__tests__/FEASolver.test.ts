import { FEASolver } from '../src/FEASolver';
import { MATERIAL_LIBRARY } from '../src/types';

describe('FEASolver — M3.3', () => {
  let fea: FEASolver;

  beforeEach(async () => {
    fea = new FEASolver();
    await fea.initialize({});
  });

  afterEach(async () => {
    await fea.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(fea.id).toBe('fea-solver');
    expect(fea.version).toBe('0.1.0');
    expect(fea.dependencies).toContain('mesh-generator');
  });

  it('reports healthy with material count', async () => {
    const h = await fea.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('materials');
  });

  // --- Material Library ---

  it('loads standard materials on init', () => {
    const materials = fea.listMaterials();
    expect(materials.length).toBeGreaterThanOrEqual(5);
    expect(fea.getMaterial('Steel AISI 1020')).toBeDefined();
    expect(fea.getMaterial('Aluminum 6061-T6')).toBeDefined();
    expect(fea.getMaterial('Titanium Ti-6Al-4V')).toBeDefined();
  });

  it('adds a custom material', () => {
    fea.addMaterial({
      name: 'Custom Alloy',
      youngsModulus: 150e9,
      poissonsRatio: 0.3,
      density: 5000,
      yieldStrength: 400e6,
    });
    const mat = fea.getMaterial('Custom Alloy');
    expect(mat).toBeDefined();
    expect(mat!.youngsModulus).toBe(150e9);
  });

  it('validates material properties', () => {
    const base = { name: 'Bad', youngsModulus: 200e9, poissonsRatio: 0.3, density: 7800, yieldStrength: 300e6 };
    expect(() => fea.addMaterial({ ...base, name: '' })).toThrow(/name/);
    expect(() => fea.addMaterial({ ...base, youngsModulus: -1 })).toThrow(/modulus/);
    expect(() => fea.addMaterial({ ...base, poissonsRatio: 0.5 })).toThrow(/Poisson/);
    expect(() => fea.addMaterial({ ...base, density: 0 })).toThrow(/Density/);
    expect(() => fea.addMaterial({ ...base, yieldStrength: -1 })).toThrow(/Yield/);
  });

  it('removes a material', () => {
    expect(fea.removeMaterial('Copper C11000')).toBe(true);
    expect(fea.getMaterial('Copper C11000')).toBeUndefined();
    expect(fea.removeMaterial('NonExistent')).toBe(false);
  });

  // --- FEA Setup ---

  it('creates a setup', () => {
    const setup = fea.createSetup('mesh-1', 'static');
    expect(setup.id).toBeDefined();
    expect(setup.meshId).toBe('mesh-1');
    expect(setup.analysisType).toBe('static');
    expect(setup.boundaryConditions).toHaveLength(0);
  });

  it('rejects setup without meshId', () => {
    expect(() => fea.createSetup('')).toThrow(/meshId/);
  });

  it('assigns material to setup', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    expect(setup.materialAssignments.get('body-1')).toBe('Steel AISI 1020');
  });

  it('rejects unknown material assignment', () => {
    const setup = fea.createSetup('mesh-1');
    expect(() => fea.assignMaterial(setup.id, 'body-1', 'FakeAlloy')).toThrow(/not found/);
  });

  // --- Boundary Conditions ---

  it('adds fixed constraint', () => {
    const setup = fea.createSetup('mesh-1');
    const bc = fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    expect(bc.id).toBeDefined();
    expect(bc.type).toBe('fixed');
    expect(setup.boundaryConditions).toHaveLength(1);
  });

  it('adds force with direction', () => {
    const setup = fea.createSetup('mesh-1');
    const bc = fea.addBoundaryCondition(setup.id, 'face-2', 'force', 1000, [0, 0, -1]);
    expect(bc.magnitude).toBe(1000);
    expect(bc.direction).toEqual([0, 0, -1]);
  });

  it('adds pressure load', () => {
    const setup = fea.createSetup('mesh-1');
    const bc = fea.addBoundaryCondition(setup.id, 'face-3', 'pressure', 1e6);
    expect(bc.type).toBe('pressure');
  });

  it('requires direction for force BC', () => {
    const setup = fea.createSetup('mesh-1');
    expect(() => fea.addBoundaryCondition(setup.id, 'face-1', 'force', 100)).toThrow(/Direction/);
  });

  it('removes boundary condition', () => {
    const setup = fea.createSetup('mesh-1');
    const bc = fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    expect(fea.removeBoundaryCondition(setup.id, bc.id)).toBe(true);
    expect(setup.boundaryConditions).toHaveLength(0);
    expect(fea.removeBoundaryCondition(setup.id, 'bogus')).toBe(false);
  });

  // --- Solver ---

  it('solves a simple static analysis', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 5000, [0, 0, -1]);

    const result = fea.solve(setup.id);
    expect(result.converged).toBe(true);
    expect(result.analysisType).toBe('static');
    expect(result.maxDisplacement).toBeGreaterThan(0);
    expect(result.maxVonMises).toBeGreaterThan(0);
    expect(result.minSafetyFactor).toBeGreaterThan(0);
    expect(result.nodeResults.length).toBeGreaterThan(0);
    expect(result.reactionForces.length).toBeGreaterThan(0);
    expect(result.solveTimeMs).toBeGreaterThanOrEqual(0);
  });

  it('steel under moderate load has safety factor > 1', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 1000, [0, 0, -1]);

    const result = fea.solve(setup.id);
    expect(result.minSafetyFactor).toBeGreaterThan(1);
  });

  it('retrieves result after solve', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 1000, [0, 0, -1]);
    fea.solve(setup.id);

    const result = fea.getResult(setup.id);
    expect(result).toBeDefined();
    expect(result!.setupId).toBe(setup.id);
  });

  it('rejects solve without material', () => {
    const setup = fea.createSetup('mesh-1');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    expect(() => fea.solve(setup.id)).toThrow(/material/);
  });

  it('rejects solve without boundary conditions', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    expect(() => fea.solve(setup.id)).toThrow(/boundary condition/);
  });

  it('rejects solve without constraint', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 1000, [0, 0, -1]);
    expect(() => fea.solve(setup.id)).toThrow(/constraint/);
  });

  // --- Post-processing ---

  it('returns stress summary', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 5000, [0, 0, -1]);
    fea.solve(setup.id);

    const summary = fea.getStressSummary(setup.id);
    expect(summary.maxVonMises).toBeGreaterThan(0);
    expect(summary.minVonMises).toBeGreaterThan(0);
    expect(summary.meanVonMises).toBeGreaterThan(0);
    expect(summary.maxVonMises).toBeGreaterThanOrEqual(summary.meanVonMises);
  });

  it('returns displacement summary', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Aluminum 6061-T6');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 5000, [0, 0, -1]);
    fea.solve(setup.id);

    const summary = fea.getDisplacementSummary(setup.id);
    expect(summary.maxMagnitude).toBeGreaterThan(0);
  });

  it('returns safety factor summary', () => {
    const setup = fea.createSetup('mesh-1');
    fea.assignMaterial(setup.id, 'body-1', 'Steel AISI 1020');
    fea.addBoundaryCondition(setup.id, 'face-1', 'fixed', 0);
    fea.addBoundaryCondition(setup.id, 'face-2', 'force', 5000, [0, 0, -1]);
    fea.solve(setup.id);

    const summary = fea.getSafetyFactorSummary(setup.id);
    expect(summary.min).toBeGreaterThan(0);
    expect(summary.max).toBeGreaterThanOrEqual(summary.min);
    expect(summary.mean).toBeGreaterThan(0);
    expect(typeof summary.nodesBelow1).toBe('number');
  });

  // --- Standard material library checks ---

  it('MATERIAL_LIBRARY has correct steel values', () => {
    const steel = MATERIAL_LIBRARY['Steel AISI 1020'];
    expect(steel.youngsModulus).toBe(200e9);
    expect(steel.poissonsRatio).toBe(0.29);
    expect(steel.density).toBe(7870);
    expect(steel.yieldStrength).toBe(350e6);
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    fea.createSetup('mesh-1');
    await fea.shutdown();
    expect(fea.listMaterials()).toHaveLength(0);
  });
});
