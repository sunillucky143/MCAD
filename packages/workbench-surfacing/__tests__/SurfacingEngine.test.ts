import { SurfacingEngine } from '../src/SurfacingEngine';
import type { SurfacingKernel } from '../src/SurfacingEngine';
import type { FlattenResult, ControlPoint, NurbsSurfaceDef } from '../src/types';

function createFakeKernel(): SurfacingKernel {
  let handleCounter = 0;
  return {
    createBoundarySurface: async () => `shape-${++handleCounter}`,
    createNurbsSurface: async () => `shape-${++handleCounter}`,
    thickenSurface: async () => `shape-${++handleCounter}`,
    trimSurface: async () => `shape-${++handleCounter}`,
    flattenSurface: async (): Promise<FlattenResult> => ({
      shapeHandle: `shape-${++handleCounter}`,
      width: 200,
      height: 100,
      maxDeviation: 0.05,
    }),
  };
}

function makeGrid(rows: number, cols: number): ControlPoint[][] {
  const grid: ControlPoint[][] = [];
  for (let u = 0; u < rows; u++) {
    const row: ControlPoint[] = [];
    for (let v = 0; v < cols; v++) {
      row.push({ x: u * 10, y: v * 10, z: Math.sin(u + v) * 5, weight: 1 });
    }
    grid.push(row);
  }
  return grid;
}

describe('SurfacingEngine — M2.3 scaffold', () => {
  let engine: SurfacingEngine;

  beforeEach(async () => {
    engine = new SurfacingEngine(createFakeKernel());
    await engine.initialize({});
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(engine.id).toBe('workbench-surfacing');
    expect(engine.version).toBe('0.1.0');
    expect(engine.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy after init', async () => {
    const h = await engine.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 surfaces');
  });

  // --- Boundary Surface ---

  it('creates a boundary surface from 3 edges', async () => {
    const s = await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    expect(s.id).toBeDefined();
    expect(s.surfaceType).toBe('boundary');
    expect(s.shapeHandle).toBeDefined();
    expect(s.sourceIds).toEqual(['e1', 'e2', 'e3']);
    expect(engine.listSurfaces()).toHaveLength(1);
  });

  it('creates a boundary surface from 4 edges', async () => {
    const s = await engine.createBoundarySurface(['e1', 'e2', 'e3', 'e4']);
    expect(s.surfaceType).toBe('boundary');
    expect(s.sourceIds).toHaveLength(4);
  });

  it('rejects boundary surface with wrong edge count', async () => {
    await expect(engine.createBoundarySurface(['e1', 'e2'])).rejects.toThrow(/3 or 4/);
    await expect(
      engine.createBoundarySurface(['e1', 'e2', 'e3', 'e4', 'e5']),
    ).rejects.toThrow(/3 or 4/);
  });

  // --- NURBS Surface ---

  it('creates a NURBS surface from control points', async () => {
    const grid = makeGrid(4, 4);
    const s = await engine.createNurbsSurface(grid, 3, 3);
    expect(s.id).toBeDefined();
    expect(s.surfaceType).toBe('nurbs');
    expect(s.shapeHandle).toBeDefined();
    expect(engine.listSurfaces()).toHaveLength(1);
  });

  it('creates NURBS with minimal 2x2 grid', async () => {
    const grid = makeGrid(2, 2);
    const s = await engine.createNurbsSurface(grid, 1, 1);
    expect(s.surfaceType).toBe('nurbs');
  });

  it('rejects NURBS with insufficient control points', async () => {
    await expect(engine.createNurbsSurface([makeGrid(1, 1)[0]])).rejects.toThrow(/2 rows/);
    const badGrid = [[{ x: 0, y: 0, z: 0, weight: 1 }], [{ x: 1, y: 0, z: 0, weight: 1 }]];
    await expect(engine.createNurbsSurface(badGrid, 1, 1)).rejects.toThrow(/2 control points/);
  });

  it('rejects NURBS with invalid degree', async () => {
    const grid = makeGrid(3, 3);
    await expect(engine.createNurbsSurface(grid, 0, 3)).rejects.toThrow(/degree/);
  });

  // --- Thicken ---

  it('thickens a surface into a solid', async () => {
    const s = await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    const thickened = await engine.thickenSurface(s.id, { thickness: 2, direction: 'both' });
    expect(thickened.surfaceType).toBe('thickened');
    expect(thickened.sourceIds).toEqual([s.id]);
    expect(engine.listSurfaces()).toHaveLength(2);
  });

  it('rejects thicken with zero thickness', async () => {
    const s = await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    await expect(
      engine.thickenSurface(s.id, { thickness: 0, direction: 'normal' }),
    ).rejects.toThrow(/positive/);
  });

  it('rejects thicken for nonexistent surface', async () => {
    await expect(
      engine.thickenSurface('bogus', { thickness: 1, direction: 'both' }),
    ).rejects.toThrow(/No surface/);
  });

  // --- Trim ---

  it('trims a surface with a tool', async () => {
    const s = await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    const trimmed = await engine.trimSurface(s.id, 'tool-handle');
    expect(trimmed.surfaceType).toBe('trimmed');
    expect(trimmed.sourceIds).toEqual([s.id]);
  });

  it('rejects trim for nonexistent surface', async () => {
    await expect(engine.trimSurface('bogus', 'tool')).rejects.toThrow(/No surface/);
  });

  // --- Flatten ---

  it('flattens a surface to a 2D pattern', async () => {
    const s = await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    const flat = await engine.flattenSurface(s.id);
    expect(flat.shapeHandle).toBeDefined();
    expect(flat.width).toBeGreaterThan(0);
    expect(flat.height).toBeGreaterThan(0);
    expect(flat.maxDeviation).toBeGreaterThanOrEqual(0);
  });

  it('rejects flatten for nonexistent surface', async () => {
    await expect(engine.flattenSurface('bogus')).rejects.toThrow(/No surface/);
  });

  // --- Query ---

  it('retrieves and lists surfaces', async () => {
    const s1 = await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    const s2 = await engine.createNurbsSurface(makeGrid(3, 3), 2, 2);
    expect(engine.getSurface(s1.id)).toBe(s1);
    expect(engine.getSurface(s2.id)).toBe(s2);
    expect(engine.getSurface('nonexistent')).toBeUndefined();
    expect(engine.listSurfaces()).toHaveLength(2);
  });

  // --- Shutdown ---

  it('clears surfaces on shutdown', async () => {
    await engine.createBoundarySurface(['e1', 'e2', 'e3']);
    expect(engine.listSurfaces()).toHaveLength(1);
    await engine.shutdown();
    expect(engine.listSurfaces()).toHaveLength(0);
  });
});
