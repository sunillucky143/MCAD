import { CAMEngine } from '../src/CAMEngine';
import type { Stock } from '../src/types';

const boxStock: Stock = { shape: 'box', dimensions: [100, 80, 30], material: 'Aluminum' };

describe('CAMEngine — M3.6', () => {
  let cam: CAMEngine;

  beforeEach(async () => {
    cam = new CAMEngine();
    await cam.initialize({});
  });

  afterEach(async () => {
    await cam.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(cam.id).toBe('workbench-cam');
    expect(cam.version).toBe('0.1.0');
    expect(cam.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy', async () => {
    const h = await cam.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 setups');
  });

  // --- Setup ---

  it('creates a CAM setup', () => {
    const setup = cam.createSetup('part-1', boxStock);
    expect(setup.id).toBeDefined();
    expect(setup.partId).toBe('part-1');
    expect(setup.stock.shape).toBe('box');
    expect(setup.stock.dimensions).toEqual([100, 80, 30]);
    expect(setup.wcs.origin).toEqual([0, 0, 0]);
    expect(setup.tools).toHaveLength(0);
    expect(setup.operations).toHaveLength(0);
  });

  it('creates setup with custom WCS', () => {
    const setup = cam.createSetup('part-1', boxStock, {
      origin: [50, 40, 30],
      zDirection: [0, 0, 1],
    });
    expect(setup.wcs.origin).toEqual([50, 40, 30]);
  });

  it('rejects setup without partId', () => {
    expect(() => cam.createSetup('', boxStock)).toThrow(/partId/);
  });

  it('rejects setup with invalid stock', () => {
    expect(() => cam.createSetup('part-1', { shape: 'box', dimensions: [], material: 'Al' })).toThrow(/dimensions/);
    expect(() => cam.createSetup('part-1', { shape: 'box', dimensions: [0, 10, 10], material: 'Al' })).toThrow(/positive/);
  });

  it('lists setups', () => {
    cam.createSetup('p1', boxStock);
    cam.createSetup('p2', boxStock);
    expect(cam.listSetups()).toHaveLength(2);
  });

  // --- Tool Table ---

  it('adds a cutting tool', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, '10mm Flat Endmill', 'flat_endmill', 10);
    expect(tool.id).toBeDefined();
    expect(tool.name).toBe('10mm Flat Endmill');
    expect(tool.diameter).toBe(10);
    expect(tool.flutes).toBe(4);
    expect(tool.fluteLength).toBe(30); // 3x diameter
  });

  it('adds a drill bit with 2 flutes', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, '5mm Drill', 'drill_bit', 5);
    expect(tool.flutes).toBe(2);
  });

  it('rejects tool with non-positive diameter', () => {
    const setup = cam.createSetup('part-1', boxStock);
    expect(() => cam.addTool(setup.id, 'Bad', 'flat_endmill', 0)).toThrow(/diameter/);
  });

  it('lists tools', () => {
    const setup = cam.createSetup('part-1', boxStock);
    cam.addTool(setup.id, 'T1', 'flat_endmill', 10);
    cam.addTool(setup.id, 'T2', 'drill_bit', 5);
    expect(cam.listTools(setup.id)).toHaveLength(2);
  });

  // --- Operations ---

  it('adds a pocket operation with generated toolpath', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'Endmill', 'flat_endmill', 10);
    const op = cam.addOperation(setup.id, 'pocket', tool.id, ['face-1'], {
      topZ: 30,
      bottomZ: 20,
    });
    expect(op.id).toBeDefined();
    expect(op.type).toBe('pocket');
    expect(op.toolpath.length).toBeGreaterThan(0);
    expect(op.params.spindleSpeed).toBeGreaterThan(0);
    expect(op.params.feedRate).toBeGreaterThan(0);
  });

  it('adds a profile operation', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'Endmill', 'flat_endmill', 8);
    const op = cam.addOperation(setup.id, 'profile', tool.id, ['edge-1'], {
      topZ: 30,
      bottomZ: 0,
      depthOfCut: 5,
    });
    expect(op.type).toBe('profile');
    expect(op.toolpath.length).toBeGreaterThan(0);
    // Multiple depth passes
    const plunges = op.toolpath.filter((s) => s.type === 'linear' && s.z < 30);
    expect(plunges.length).toBeGreaterThan(0);
  });

  it('adds a drill operation with peck cycle', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'Drill', 'drill_bit', 6);
    const op = cam.addOperation(setup.id, 'drill', tool.id, ['hole-1'], {
      topZ: 30,
      bottomZ: 10,
      depthOfCut: 5,
    });
    expect(op.type).toBe('drill');
    expect(op.toolpath.length).toBeGreaterThan(0);
  });

  it('adds a face operation', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'Face Mill', 'face_mill', 50);
    const op = cam.addOperation(setup.id, 'face', tool.id, ['top'], {
      topZ: 30,
      bottomZ: 29,
    });
    expect(op.type).toBe('face');
    expect(op.toolpath.length).toBeGreaterThan(0);
  });

  it('rejects operation with unknown tool', () => {
    const setup = cam.createSetup('part-1', boxStock);
    expect(() =>
      cam.addOperation(setup.id, 'pocket', 'bogus', ['f1'], { topZ: 30, bottomZ: 20 }),
    ).toThrow(/not found/);
  });

  it('rejects operation with topZ <= bottomZ', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'T', 'flat_endmill', 10);
    expect(() =>
      cam.addOperation(setup.id, 'pocket', tool.id, ['f1'], { topZ: 10, bottomZ: 10 }),
    ).toThrow(/topZ/);
  });

  // --- Simulation ---

  it('simulates toolpath', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'Endmill', 'flat_endmill', 10);
    cam.addOperation(setup.id, 'pocket', tool.id, ['f1'], { topZ: 30, bottomZ: 20 });

    const result = cam.simulateToolpath(setup.id);
    expect(result.machiningTime).toBeGreaterThan(0);
    expect(result.totalLength).toBeGreaterThan(0);
    expect(result.toolChanges).toBe(0); // single tool
    expect(result.materialRemoved).toBeGreaterThan(0);
    expect(result.collisionDetected).toBe(false);
  });

  it('counts tool changes', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const t1 = cam.addTool(setup.id, 'T1', 'flat_endmill', 10);
    const t2 = cam.addTool(setup.id, 'T2', 'drill_bit', 5);
    cam.addOperation(setup.id, 'pocket', t1.id, ['f1'], { topZ: 30, bottomZ: 25 });
    cam.addOperation(setup.id, 'drill', t2.id, ['h1'], { topZ: 30, bottomZ: 10 });

    const result = cam.simulateToolpath(setup.id);
    expect(result.toolChanges).toBe(1);
  });

  it('rejects simulation without operations', () => {
    const setup = cam.createSetup('part-1', boxStock);
    expect(() => cam.simulateToolpath(setup.id)).toThrow(/No operations/);
  });

  // --- G-code Export ---

  it('exports G-code with standard header/footer', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, '10mm Endmill', 'flat_endmill', 10);
    cam.addOperation(setup.id, 'pocket', tool.id, ['f1'], { topZ: 30, bottomZ: 25 });

    const gcode = cam.exportGCode(setup.id);
    expect(gcode).toContain('%');
    expect(gcode).toContain('O0001');
    expect(gcode).toContain('G21'); // mm
    expect(gcode).toContain('G90'); // absolute
    expect(gcode).toContain('T1 M6'); // tool change
    expect(gcode).toContain('M3'); // spindle CW
    expect(gcode).toContain('M8'); // coolant
    expect(gcode).toContain('G0'); // rapid
    expect(gcode).toContain('G1'); // linear
    expect(gcode).toContain('M30'); // program end
  });

  it('exports G-code in inches', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'T', 'flat_endmill', 10);
    cam.addOperation(setup.id, 'profile', tool.id, ['e1'], { topZ: 30, bottomZ: 25 });

    const gcode = cam.exportGCode(setup.id, { units: 'inch' });
    expect(gcode).toContain('G20');
  });

  it('exports G-code with line numbers', () => {
    const setup = cam.createSetup('part-1', boxStock);
    const tool = cam.addTool(setup.id, 'T', 'flat_endmill', 10);
    cam.addOperation(setup.id, 'pocket', tool.id, ['f1'], { topZ: 30, bottomZ: 28 });

    const gcode = cam.exportGCode(setup.id);
    expect(gcode).toContain('N10');
    expect(gcode).toContain('N20');
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    cam.createSetup('part-1', boxStock);
    await cam.shutdown();
    expect(cam.listSetups()).toHaveLength(0);
  });
});
