import { CFDSolver } from '../src/CFDSolver';
import { FLUID_LIBRARY } from '../src/types';

describe('CFDSolver — M3.4', () => {
  let cfd: CFDSolver;

  beforeEach(async () => {
    cfd = new CFDSolver();
    await cfd.initialize({});
  });

  afterEach(async () => {
    await cfd.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(cfd.id).toBe('cfd-solver');
    expect(cfd.version).toBe('0.1.0');
    expect(cfd.dependencies).toContain('mesh-generator');
  });

  it('reports healthy', async () => {
    const h = await cfd.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('fluids');
  });

  // --- Fluid Library ---

  it('loads standard fluids on init', () => {
    const fluids = cfd.listFluids();
    expect(fluids.length).toBeGreaterThanOrEqual(3);
    expect(cfd.getFluid('Air')).toBeDefined();
    expect(cfd.getFluid('Water')).toBeDefined();
    expect(cfd.getFluid('Oil SAE 30')).toBeDefined();
  });

  it('adds a custom fluid', () => {
    cfd.addFluid({ name: 'Glycerin', density: 1261, viscosity: 1.412 });
    expect(cfd.getFluid('Glycerin')).toBeDefined();
    expect(cfd.getFluid('Glycerin')!.density).toBe(1261);
  });

  it('validates fluid properties', () => {
    expect(() => cfd.addFluid({ name: '', density: 1, viscosity: 1 })).toThrow(/name/);
    expect(() => cfd.addFluid({ name: 'X', density: -1, viscosity: 1 })).toThrow(/Density/);
    expect(() => cfd.addFluid({ name: 'X', density: 1, viscosity: 0 })).toThrow(/Viscosity/);
  });

  it('FLUID_LIBRARY has correct air values', () => {
    const air = FLUID_LIBRARY['Air'];
    expect(air.density).toBeCloseTo(1.225, 2);
    expect(air.viscosity).toBeCloseTo(1.789e-5, 8);
  });

  // --- Setup ---

  it('creates a CFD setup', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    expect(setup.id).toBeDefined();
    expect(setup.meshId).toBe('mesh-1');
    expect(setup.fluid.name).toBe('Air');
    expect(setup.regime).toBe('turbulent');
    expect(setup.algorithm).toBe('SIMPLE');
    expect(setup.boundaries).toHaveLength(0);
  });

  it('creates setup with custom options', () => {
    const setup = cfd.createSetup('mesh-1', 'Water', {
      regime: 'laminar',
      algorithm: 'PISO',
      maxIterations: 500,
      referenceArea: 0.05,
    });
    expect(setup.regime).toBe('laminar');
    expect(setup.algorithm).toBe('PISO');
    expect(setup.maxIterations).toBe(500);
    expect(setup.referenceArea).toBe(0.05);
  });

  it('rejects setup with unknown fluid', () => {
    expect(() => cfd.createSetup('mesh-1', 'Plasma')).toThrow(/not found/);
  });

  it('rejects setup without meshId', () => {
    expect(() => cfd.createSetup('', 'Air')).toThrow(/meshId/);
  });

  // --- Boundary Conditions ---

  it('adds inlet with velocity', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    const bc = cfd.addBoundary(setup.id, 'face-1', 'inlet', { velocity: [10, 0, 0] });
    expect(bc.id).toBeDefined();
    expect(bc.type).toBe('inlet');
    expect(bc.velocity).toEqual([10, 0, 0]);
    expect(setup.boundaries).toHaveLength(1);
    expect(setup.referenceVelocity).toBe(10);
  });

  it('adds outlet with pressure', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    const bc = cfd.addBoundary(setup.id, 'face-2', 'outlet', { pressure: 101325 });
    expect(bc.type).toBe('outlet');
    expect(bc.pressure).toBe(101325);
  });

  it('adds wall boundary', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    const bc = cfd.addBoundary(setup.id, 'face-3', 'wall', { roughness: 0.001 });
    expect(bc.type).toBe('wall');
    expect(bc.roughness).toBe(0.001);
  });

  it('adds symmetry boundary', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    const bc = cfd.addBoundary(setup.id, 'face-4', 'symmetry');
    expect(bc.type).toBe('symmetry');
  });

  it('rejects inlet without velocity', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    expect(() => cfd.addBoundary(setup.id, 'face-1', 'inlet')).toThrow(/Velocity/);
  });

  it('removes boundary', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    const bc = cfd.addBoundary(setup.id, 'face-1', 'wall');
    expect(cfd.removeBoundary(setup.id, bc.id)).toBe(true);
    expect(setup.boundaries).toHaveLength(0);
    expect(cfd.removeBoundary(setup.id, 'bogus')).toBe(false);
  });

  // --- Solver ---

  it('solves air flow over a body', () => {
    const setup = cfd.createSetup('mesh-1', 'Air', { referenceArea: 0.01 });
    cfd.addBoundary(setup.id, 'face-1', 'inlet', { velocity: [20, 0, 0] });
    cfd.addBoundary(setup.id, 'face-2', 'outlet', { pressure: 101325 });
    cfd.addBoundary(setup.id, 'face-3', 'wall');

    const result = cfd.solve(setup.id);
    expect(result.converged).toBe(true);
    expect(result.reynoldsNumber).toBeGreaterThan(0);
    expect(result.velocity.max).toBeGreaterThan(0);
    expect(result.pressure.min).toBeLessThanOrEqual(result.pressure.max);
    expect(result.forces.cd).toBeGreaterThan(0);
    expect(result.forces.dragForce).toBeGreaterThan(0);
    expect(result.massFlowRate).toBeGreaterThan(0);
    expect(result.cellResults.length).toBeGreaterThan(0);
    expect(result.solveTimeMs).toBeGreaterThanOrEqual(0);
  });

  it('water flow has higher Reynolds number than air', () => {
    const airSetup = cfd.createSetup('mesh-1', 'Air');
    cfd.addBoundary(airSetup.id, 'f1', 'inlet', { velocity: [1, 0, 0] });
    cfd.addBoundary(airSetup.id, 'f2', 'outlet', { pressure: 0 });
    const airResult = cfd.solve(airSetup.id);

    const waterSetup = cfd.createSetup('mesh-2', 'Water');
    cfd.addBoundary(waterSetup.id, 'f1', 'inlet', { velocity: [1, 0, 0] });
    cfd.addBoundary(waterSetup.id, 'f2', 'outlet', { pressure: 0 });
    const waterResult = cfd.solve(waterSetup.id);

    expect(waterResult.reynoldsNumber).toBeGreaterThan(airResult.reynoldsNumber);
  });

  it('laminar flow produces different Cd than turbulent', () => {
    const lamSetup = cfd.createSetup('mesh-1', 'Air', { regime: 'laminar' });
    cfd.addBoundary(lamSetup.id, 'f1', 'inlet', { velocity: [5, 0, 0] });
    cfd.addBoundary(lamSetup.id, 'f2', 'outlet', { pressure: 0 });
    const lamResult = cfd.solve(lamSetup.id);

    const turbSetup = cfd.createSetup('mesh-2', 'Air', { regime: 'turbulent' });
    cfd.addBoundary(turbSetup.id, 'f1', 'inlet', { velocity: [5, 0, 0] });
    cfd.addBoundary(turbSetup.id, 'f2', 'outlet', { pressure: 0 });
    const turbResult = cfd.solve(turbSetup.id);

    expect(lamResult.forces.cd).not.toEqual(turbResult.forces.cd);
  });

  it('retrieves result after solve', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    cfd.addBoundary(setup.id, 'f1', 'inlet', { velocity: [10, 0, 0] });
    cfd.addBoundary(setup.id, 'f2', 'outlet', { pressure: 0 });
    cfd.solve(setup.id);

    const result = cfd.getResult(setup.id);
    expect(result).toBeDefined();
    expect(result!.setupId).toBe(setup.id);
  });

  it('rejects solve without boundaries', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    expect(() => cfd.solve(setup.id)).toThrow(/boundary/);
  });

  it('rejects solve without inlet', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    cfd.addBoundary(setup.id, 'f1', 'outlet', { pressure: 0 });
    expect(() => cfd.solve(setup.id)).toThrow(/inlet/);
  });

  it('rejects solve without outlet', () => {
    const setup = cfd.createSetup('mesh-1', 'Air');
    cfd.addBoundary(setup.id, 'f1', 'inlet', { velocity: [1, 0, 0] });
    expect(() => cfd.solve(setup.id)).toThrow(/outlet/);
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    cfd.createSetup('mesh-1', 'Air');
    await cfd.shutdown();
    expect(cfd.listFluids()).toHaveLength(0);
  });
});
