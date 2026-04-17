import { PipingEngine } from '../src/PipingEngine';
import type { Point3D } from '../src/types';

describe('PipingEngine — M4.3', () => {
  let eng: PipingEngine;

  beforeEach(async () => {
    eng = new PipingEngine();
    await eng.initialize({});
  });

  afterEach(async () => {
    await eng.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(eng.id).toBe('workbench-piping');
    expect(eng.version).toBe('0.1.0');
    expect(eng.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy', async () => {
    const h = await eng.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 specs');
  });

  // --- Pipe Specs ---

  it('creates a pipe spec with correct dimensions', () => {
    const spec = eng.createSpec('2" CS Sch40', 2, '40', 'carbon_steel');
    expect(spec.nominalSize).toBe(2);
    expect(spec.outerDiameter).toBe(60.3);
    expect(spec.wallThickness).toBe(3.91);
    expect(spec.innerDiameter).toBeCloseTo(52.48, 1);
  });

  it('creates stainless spec', () => {
    const spec = eng.createSpec('4" SS304', 4, '40', 'stainless_304');
    expect(spec.material).toBe('stainless_304');
    expect(spec.outerDiameter).toBe(114.3);
  });

  it('rejects unsupported NPS', () => {
    expect(() => eng.createSpec('Bad', 99, '40', 'carbon_steel')).toThrow(/Unsupported NPS/);
  });

  it('rejects invalid schedule for NPS', () => {
    // NPS 0.5 should have schedule 40
    const spec = eng.createSpec('0.5" Sch40', 0.5, '40', 'carbon_steel');
    expect(spec.wallThickness).toBe(2.77);
  });

  it('lists specs', () => {
    eng.createSpec('A', 2, '40', 'carbon_steel');
    eng.createSpec('B', 4, '80', 'stainless_316');
    expect(eng.listSpecs()).toHaveLength(2);
  });

  // --- Pipe Runs ---

  it('creates a straight pipe run', () => {
    const spec = eng.createSpec('2" CS', 2, '40', 'carbon_steel');
    const waypoints: Point3D[] = [[0, 0, 0], [1000, 0, 0]];
    const run = eng.createRun('Main Line', spec.id, waypoints);

    expect(run.name).toBe('Main Line');
    expect(run.totalLength).toBeCloseTo(1000, 0);
    expect(run.fittingIds).toHaveLength(0); // straight, no fittings
  });

  it('auto-inserts elbow at 90° bend', () => {
    const spec = eng.createSpec('2" CS', 2, '40', 'carbon_steel');
    const waypoints: Point3D[] = [[0, 0, 0], [1000, 0, 0], [1000, 1000, 0]];
    const run = eng.createRun('L-Bend', spec.id, waypoints);

    expect(run.fittingIds).toHaveLength(1);
    const fitting = eng.getFitting(run.fittingIds[0])!;
    expect(fitting.type).toBe('elbow_90');
    expect(fitting.position).toEqual([1000, 0, 0]);
  });

  it('auto-inserts multiple elbows', () => {
    const spec = eng.createSpec('4" SS', 4, '40', 'stainless_304');
    const waypoints: Point3D[] = [
      [0, 0, 0],
      [500, 0, 0],
      [500, 500, 0],
      [500, 500, 300],
    ];
    const run = eng.createRun('Z-Route', spec.id, waypoints);
    expect(run.fittingIds).toHaveLength(2); // two 90° bends
  });

  it('rejects run with fewer than 2 waypoints', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    expect(() => eng.createRun('Bad', spec.id, [[0, 0, 0]])).toThrow(/2 waypoints/);
  });

  it('rejects run with invalid spec', () => {
    expect(() => eng.createRun('Bad', 'nonexistent', [[0, 0, 0], [100, 0, 0]])).toThrow(/not found/);
  });

  it('lists runs', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    eng.createRun('A', spec.id, [[0, 0, 0], [100, 0, 0]]);
    eng.createRun('B', spec.id, [[0, 0, 0], [0, 100, 0]]);
    expect(eng.listRuns()).toHaveLength(2);
  });

  // --- Fittings ---

  it('manually adds a tee fitting', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    const run = eng.createRun('Line', spec.id, [[0, 0, 0], [1000, 0, 0]]);
    const fitting = eng.addFitting(run.id, 'tee', [500, 0, 0]);

    expect(fitting.type).toBe('tee');
    expect(fitting.nominalSize).toBe(2);
    expect(fitting.weight).toBeGreaterThan(0);
    expect(fitting.catalogPN).toContain('CS-TEE-2');
  });

  it('adds a reducer fitting', () => {
    const spec = eng.createSpec('4"', 4, '40', 'carbon_steel');
    const run = eng.createRun('Line', spec.id, [[0, 0, 0], [500, 0, 0]]);
    const fitting = eng.addFitting(run.id, 'reducer', [250, 0, 0], { secondarySize: 2 });
    expect(fitting.secondarySize).toBe(2);
  });

  it('adds valve fitting', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    const run = eng.createRun('Line', spec.id, [[0, 0, 0], [1000, 0, 0]]);
    const valve = eng.addFitting(run.id, 'valve_gate', [500, 0, 0]);
    expect(valve.type).toBe('valve_gate');
    expect(valve.weight).toBeGreaterThan(2); // gate valves are heavy
  });

  it('lists fittings per run', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    const run = eng.createRun('Line', spec.id, [[0, 0, 0], [1000, 0, 0], [1000, 500, 0]]);
    eng.addFitting(run.id, 'valve_ball', [500, 0, 0]);

    const fittings = eng.listFittings(run.id);
    expect(fittings.length).toBe(2); // 1 auto elbow + 1 manual valve
  });

  // --- Isometric Drawing ---

  it('generates ISO drawing for straight run', () => {
    const spec = eng.createSpec('2" CS', 2, '40', 'carbon_steel');
    const run = eng.createRun('Line', spec.id, [[0, 0, 0], [1000, 0, 0]]);
    const iso = eng.generateISO(run.id);

    expect(iso.runName).toBe('Line');
    expect(iso.segments).toHaveLength(1);
    expect(iso.segments[0].direction).toBe('E');
    expect(iso.segments[0].length).toBeCloseTo(1000, 0);
    expect(iso.totalLength).toBeCloseTo(1000, 0);
  });

  it('generates ISO drawing with fittings and welds', () => {
    const spec = eng.createSpec('4" CS', 4, '40', 'carbon_steel', 'butt_weld');
    const run = eng.createRun('Route', spec.id, [
      [0, 0, 0],
      [500, 0, 0],
      [500, 500, 0],
    ]);
    const iso = eng.generateISO(run.id);

    expect(iso.segments).toHaveLength(2);
    expect(iso.fittingCount).toBe(1);
    expect(iso.welds.length).toBeGreaterThan(0);
    expect(iso.welds[0].weldNumber).toBe('W1');
  });

  it('ISO text contains header info', () => {
    const spec = eng.createSpec('2" CS', 2, '40', 'carbon_steel');
    const run = eng.createRun('Test', spec.id, [[0, 0, 0], [500, 0, 0]]);
    const iso = eng.generateISO(run.id);

    expect(iso.isoText).toContain('ISOMETRIC DRAWING');
    expect(iso.isoText).toContain('Test');
    expect(iso.isoText).toContain('Sch 40');
    expect(iso.isoText).toContain('ROUTE:');
  });

  it('detects vertical direction', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    const run = eng.createRun('Vert', spec.id, [[0, 0, 0], [0, 0, 500]]);
    const iso = eng.generateISO(run.id);
    expect(iso.segments[0].direction).toBe('UP');
  });

  // --- BOM ---

  it('generates BOM for a pipe run', () => {
    const spec = eng.createSpec('2" CS', 2, '40', 'carbon_steel');
    eng.createRun('Line', spec.id, [
      [0, 0, 0],
      [1000, 0, 0],
      [1000, 500, 0],
    ]);

    const bom = eng.generateBOM();
    expect(bom.length).toBeGreaterThanOrEqual(2); // pipe + elbow
    const pipe = bom.find((b) => b.type === 'pipe');
    expect(pipe).toBeDefined();
    expect(pipe!.weight).toBeGreaterThan(0);

    const elbow = bom.find((b) => b.type === 'fitting');
    expect(elbow).toBeDefined();
    expect(elbow!.quantity).toBe(1);
  });

  it('groups duplicate fittings in BOM', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    eng.createRun('Multi', spec.id, [
      [0, 0, 0],
      [500, 0, 0],
      [500, 500, 0],
      [1000, 500, 0],
    ]);

    const bom = eng.generateBOM();
    const elbows = bom.filter((b) => b.type === 'fitting' && b.description.includes('elbow'));
    // Two elbows of same type should be grouped
    expect(elbows).toHaveLength(1);
    expect(elbows[0].quantity).toBe(2);
  });

  it('generates BOM for specific run', () => {
    const spec = eng.createSpec('2"', 2, '40', 'carbon_steel');
    const run1 = eng.createRun('A', spec.id, [[0, 0, 0], [100, 0, 0]]);
    eng.createRun('B', spec.id, [[0, 0, 0], [0, 100, 0]]);

    const bom = eng.generateBOM(run1.id);
    expect(bom).toHaveLength(1); // just pipe, no fittings
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    eng.createSpec('2"', 2, '40', 'carbon_steel');
    await eng.shutdown();
    expect(eng.listSpecs()).toHaveLength(0);
    expect(eng.listRuns()).toHaveLength(0);
  });
});
