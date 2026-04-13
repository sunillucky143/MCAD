import { SheetMetalEngine } from '../src/SheetMetalEngine';
import type { SheetMetalKernel } from '../src/SheetMetalEngine';
import type { FlatPattern, HemType } from '../src/types';

/** Fake kernel that returns predictable shape handles. */
function createFakeKernel(): SheetMetalKernel {
  let handleCounter = 0;
  const nextHandle = () => `shape-${++handleCounter}`;

  return {
    createBaseFlange: async () => nextHandle(),
    applyBend: async () => nextHandle(),
    addEdgeFlange: async () => nextHandle(),
    addHem: async () => nextHandle(),
    unfold: async (_sh, bends, thickness, kFactor): Promise<FlatPattern> => ({
      shapeHandle: nextHandle(),
      width: 100,
      height: 50,
      bendLines: bends.map((b) => ({
        start: { x: b.position, y: 0 },
        end: { x: b.position, y: 50 },
        angle: b.angle,
        direction: b.direction,
      })),
      totalBendDeduction: bends.reduce(
        (sum, b) =>
          sum + SheetMetalEngine.bendDeduction(b.angle, b.radius, thickness, kFactor),
        0,
      ),
    }),
    cutSheet: async () => nextHandle(),
  };
}

describe('SheetMetalEngine — M2.1.1 scaffold', () => {
  let engine: SheetMetalEngine;

  beforeEach(async () => {
    engine = new SheetMetalEngine(createFakeKernel());
    await engine.initialize({});
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(engine.id).toBe('workbench-sheet-metal');
    expect(engine.version).toBe('0.1.0');
    expect(engine.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy with zero parts after init', async () => {
    const h = await engine.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 sheet metal parts');
  });

  // --- Base flange ---

  it('creates a base flange with default params', async () => {
    const part = await engine.createBaseFlange(100, 50);
    expect(part.id).toBeDefined();
    expect(part.shapeHandle).toBe('shape-1');
    expect(part.params.thickness).toBe(1.0);
    expect(part.params.defaultBendRadius).toBe(1.0);
    expect(part.params.kFactor).toBe(0.44);
    expect(part.bends).toHaveLength(0);
    expect(part.flanges).toHaveLength(0);
    expect(part.hems).toHaveLength(0);
    expect(part.flatPattern).toBeNull();
  });

  it('creates a base flange with custom params', async () => {
    const part = await engine.createBaseFlange(200, 100, {
      thickness: 2.0,
      defaultBendRadius: 3.0,
      kFactor: 0.33,
    });
    expect(part.params.thickness).toBe(2.0);
    expect(part.params.defaultBendRadius).toBe(3.0);
    expect(part.params.kFactor).toBe(0.33);
  });

  it('rejects invalid base flange dimensions', async () => {
    await expect(engine.createBaseFlange(0, 50)).rejects.toThrow(/positive/);
    await expect(engine.createBaseFlange(100, -1)).rejects.toThrow(/positive/);
    await expect(
      engine.createBaseFlange(100, 50, { thickness: 0, defaultBendRadius: 1, kFactor: 0.44 }),
    ).rejects.toThrow(/positive/);
  });

  // --- Bend ---

  it('adds a bend to a part', async () => {
    const part = await engine.createBaseFlange(100, 50);
    const bend = await engine.addBend(part.id, 30, 90, 'up');
    expect(bend.id).toBeDefined();
    expect(bend.angle).toBe(90);
    expect(bend.radius).toBe(1.0); // default
    expect(bend.direction).toBe('up');
    expect(bend.position).toBe(30);

    const updated = engine.getPart(part.id)!;
    expect(updated.bends).toHaveLength(1);
    expect(updated.shapeHandle).toBe('shape-2'); // new handle after bend
    expect(updated.flatPattern).toBeNull();
  });

  it('rejects invalid bend angle', async () => {
    const part = await engine.createBaseFlange(100, 50);
    await expect(engine.addBend(part.id, 30, 0)).rejects.toThrow(/angle/);
    await expect(engine.addBend(part.id, 30, 200)).rejects.toThrow(/angle/);
  });

  it('throws when bending a nonexistent part', async () => {
    await expect(engine.addBend('bogus', 30, 90)).rejects.toThrow(/No sheet metal part/);
  });

  // --- Edge flange ---

  it('adds an edge flange', async () => {
    const part = await engine.createBaseFlange(100, 50);
    const flange = await engine.addEdgeFlange(part.id, 0, 20, 90);
    expect(flange.id).toBeDefined();
    expect(flange.edgeIndex).toBe(0);
    expect(flange.length).toBe(20);
    expect(flange.angle).toBe(90);
    expect(flange.bendRadius).toBe(1.0);

    const updated = engine.getPart(part.id)!;
    expect(updated.flanges).toHaveLength(1);
    expect(updated.shapeHandle).toBe('shape-2');
  });

  it('rejects invalid flange params', async () => {
    const part = await engine.createBaseFlange(100, 50);
    await expect(engine.addEdgeFlange(part.id, 0, 0)).rejects.toThrow(/positive/);
    await expect(engine.addEdgeFlange(part.id, 0, 10, 0)).rejects.toThrow(/angle/);
  });

  // --- Hem ---

  it('adds a closed hem', async () => {
    const part = await engine.createBaseFlange(100, 50);
    const hem = await engine.addHem(part.id, 0, 'closed');
    expect(hem.id).toBeDefined();
    expect(hem.type).toBe('closed');
    expect(hem.length).toBe(4); // 4 × thickness
    expect(hem.gap).toBeUndefined();

    const updated = engine.getPart(part.id)!;
    expect(updated.hems).toHaveLength(1);
  });

  it('adds an open hem with gap', async () => {
    const part = await engine.createBaseFlange(100, 50);
    const hem = await engine.addHem(part.id, 0, 'open', 5, 1.5);
    expect(hem.type).toBe('open');
    expect(hem.length).toBe(5);
    expect(hem.gap).toBe(1.5);
  });

  it('adds a teardrop hem', async () => {
    const part = await engine.createBaseFlange(100, 50);
    const hem = await engine.addHem(part.id, 0, 'teardrop');
    expect(hem.type).toBe('teardrop');
  });

  // --- Unfold (flat pattern) ---

  it('unfolds a part with bends into a flat pattern', async () => {
    const part = await engine.createBaseFlange(100, 50);
    await engine.addBend(part.id, 30, 90, 'up');
    await engine.addBend(part.id, 60, 45, 'down');

    const flat = await engine.unfold(part.id);
    expect(flat.shapeHandle).toBeDefined();
    expect(flat.width).toBeGreaterThan(0);
    expect(flat.height).toBeGreaterThan(0);
    expect(flat.bendLines).toHaveLength(2);
    expect(flat.bendLines[0].angle).toBe(90);
    expect(flat.bendLines[1].angle).toBe(45);
    expect(flat.totalBendDeduction).toBeGreaterThan(0);

    // Cached on part
    const updated = engine.getPart(part.id)!;
    expect(updated.flatPattern).toBe(flat);
  });

  it('throws when unfolding nonexistent part', async () => {
    await expect(engine.unfold('bogus')).rejects.toThrow(/No sheet metal part/);
  });

  // --- Cut ---

  it('cuts through a sheet metal part', async () => {
    const part = await engine.createBaseFlange(100, 50);
    const newHandle = await engine.cutSheet(part.id, 'sketch-1');
    expect(newHandle).toBeDefined();

    const updated = engine.getPart(part.id)!;
    expect(updated.shapeHandle).toBe(newHandle);
    expect(updated.flatPattern).toBeNull();
  });

  // --- Bend calculations ---

  it('calculates bend allowance correctly', () => {
    // BA = π/180 × 90 × (1 + 0.44 × 1) = π/2 × 1.44 ≈ 2.2619
    const ba = SheetMetalEngine.bendAllowance(90, 1, 1, 0.44);
    expect(ba).toBeCloseTo(2.2619, 3);
  });

  it('calculates bend deduction correctly', () => {
    // setback = (1+1)×tan(45°) = 2
    // BD = 2×2 - BA = 4 - 2.2619 ≈ 1.7381
    const bd = SheetMetalEngine.bendDeduction(90, 1, 1, 0.44);
    expect(bd).toBeCloseTo(1.7381, 3);
  });

  // --- List / get ---

  it('lists and retrieves parts', async () => {
    expect(engine.listParts()).toHaveLength(0);
    const p1 = await engine.createBaseFlange(100, 50);
    const p2 = await engine.createBaseFlange(200, 100);
    expect(engine.listParts()).toHaveLength(2);
    expect(engine.getPart(p1.id)).toBe(p1);
    expect(engine.getPart(p2.id)).toBe(p2);
    expect(engine.getPart('nonexistent')).toBeUndefined();
  });

  // --- Shutdown ---

  it('clears parts on shutdown', async () => {
    await engine.createBaseFlange(100, 50);
    expect(engine.listParts()).toHaveLength(1);
    await engine.shutdown();
    expect(engine.listParts()).toHaveLength(0);
  });

  // --- Invalidation ---

  it('invalidates flat pattern when part is modified', async () => {
    const part = await engine.createBaseFlange(100, 50);
    await engine.addBend(part.id, 30, 90);
    await engine.unfold(part.id);
    expect(engine.getPart(part.id)!.flatPattern).not.toBeNull();

    // Adding another bend should invalidate the cached flat pattern
    await engine.addBend(part.id, 60, 45);
    expect(engine.getPart(part.id)!.flatPattern).toBeNull();
  });
});
