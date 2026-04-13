import { WeldmentsEngine } from '../src/WeldmentsEngine';
import type { WeldmentKernel } from '../src/WeldmentsEngine';
import { STANDARD_PROFILES } from '../src/profiles';

function createFakeKernel(): WeldmentKernel {
  let handleCounter = 0;
  return {
    sweepProfile: async () => `shape-${++handleCounter}`,
    trimMember: async () => `shape-${++handleCounter}`,
  };
}

describe('WeldmentsEngine — M2.2.1 scaffold', () => {
  let engine: WeldmentsEngine;

  beforeEach(async () => {
    engine = new WeldmentsEngine(createFakeKernel());
    await engine.initialize({});
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(engine.id).toBe('workbench-weldments');
    expect(engine.version).toBe('0.1.0');
    expect(engine.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy after init', async () => {
    const h = await engine.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 assemblies');
    expect(h.message).toContain('profiles');
  });

  // --- Profile Library ---

  it('loads standard profiles on init', () => {
    const profiles = engine.listProfiles();
    expect(profiles.length).toBe(STANDARD_PROFILES.length);
    expect(profiles.length).toBeGreaterThanOrEqual(10);
  });

  it('retrieves a profile by id', () => {
    const p = engine.getProfile('w150x13');
    expect(p).toBeDefined();
    expect(p!.type).toBe('I-beam');
    expect(p!.dimensions.height).toBe(148);
  });

  it('adds a custom profile', () => {
    engine.addCustomProfile({
      id: 'custom-1',
      name: 'Custom Box 40x40',
      type: 'rectangular-tube',
      dimensions: { height: 40, width: 40, webThickness: 2, flangeThickness: 2, wallThickness: 2 },
      standard: undefined,
      area: 304,
      weightPerMeter: 2.39,
    });
    expect(engine.getProfile('custom-1')).toBeDefined();
    expect(engine.listProfiles().length).toBe(STANDARD_PROFILES.length + 1);
  });

  // --- Profile area/weight calculations ---

  it('standard profiles have positive area and weight', () => {
    for (const p of engine.listProfiles()) {
      expect(p.area).toBeGreaterThan(0);
      expect(p.weightPerMeter).toBeGreaterThan(0);
    }
  });

  // --- Assembly ---

  it('creates and retrieves an assembly', () => {
    const a = engine.createAssembly();
    expect(a.id).toBeDefined();
    expect(a.members).toHaveLength(0);
    expect(a.welds).toHaveLength(0);
    expect(engine.getAssembly(a.id)).toBe(a);
    expect(engine.listAssemblies()).toHaveLength(1);
  });

  // --- Add Profile (Member) ---

  it('adds a structural member', async () => {
    const a = engine.createAssembly();
    const m = await engine.addProfile(
      a.id, 'w150x13',
      { x: 0, y: 0, z: 0 },
      { x: 3000, y: 0, z: 0 },
    );
    expect(m.id).toBeDefined();
    expect(m.profileId).toBe('w150x13');
    expect(m.length).toBe(3000);
    expect(m.shapeHandle).toBeDefined();
    expect(m.trimStart).toBeNull();
    expect(m.trimEnd).toBeNull();
    expect(a.members).toHaveLength(1);
  });

  it('computes diagonal member length', async () => {
    const a = engine.createAssembly();
    const m = await engine.addProfile(
      a.id, 'l50x50x5',
      { x: 0, y: 0, z: 0 },
      { x: 3000, y: 4000, z: 0 },
    );
    expect(m.length).toBe(5000);
  });

  it('rejects unknown assembly or profile', async () => {
    const a = engine.createAssembly();
    await expect(
      engine.addProfile('bogus', 'w150x13', { x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }),
    ).rejects.toThrow(/No assembly/);
    await expect(
      engine.addProfile(a.id, 'nonexistent', { x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }),
    ).rejects.toThrow(/No profile/);
  });

  it('rejects zero-length member', async () => {
    const a = engine.createAssembly();
    await expect(
      engine.addProfile(a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }),
    ).rejects.toThrow(/positive/);
  });

  // --- Trim ---

  it('trims a member at its end', async () => {
    const a = engine.createAssembly();
    const m1 = await engine.addProfile(
      a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 3000, y: 0, z: 0 },
    );
    const m2 = await engine.addProfile(
      a.id, 'w150x13', { x: 3000, y: 0, z: 0 }, { x: 3000, y: 0, z: 3000 },
    );
    const trim = await engine.trimMember(a.id, m1.id, m2.id, 'miter', 'end');
    expect(trim.type).toBe('miter');
    expect(trim.againstMemberId).toBe(m2.id);
    expect(engine.getAssembly(a.id)!.members[0].trimEnd).toBe(trim);
  });

  it('trims a member at its start', async () => {
    const a = engine.createAssembly();
    const m1 = await engine.addProfile(
      a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 3000, y: 0, z: 0 },
    );
    const m2 = await engine.addProfile(
      a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 3000 },
    );
    const trim = await engine.trimMember(a.id, m1.id, m2.id, 'cope', 'start');
    expect(trim.type).toBe('cope');
    expect(engine.getAssembly(a.id)!.members[0].trimStart).toBe(trim);
  });

  it('rejects trim with unknown members', async () => {
    const a = engine.createAssembly();
    const m1 = await engine.addProfile(
      a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 3000, y: 0, z: 0 },
    );
    await expect(
      engine.trimMember(a.id, m1.id, 'bogus', 'miter'),
    ).rejects.toThrow(/No member/);
  });

  // --- Weld Beads ---

  it('adds a fillet weld bead', async () => {
    const a = engine.createAssembly();
    const m1 = await engine.addProfile(
      a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 3000, y: 0, z: 0 },
    );
    const m2 = await engine.addProfile(
      a.id, 'w150x13', { x: 3000, y: 0, z: 0 }, { x: 3000, y: 0, z: 3000 },
    );
    const weld = engine.addWeldBead(a.id, m1.id, m2.id, 'fillet', 6);
    expect(weld.id).toBeDefined();
    expect(weld.type).toBe('fillet');
    expect(weld.size).toBe(6);
    expect(weld.symbol).toBe('▽ 6');
    expect(a.welds).toHaveLength(1);
  });

  it('formats groove weld symbol', async () => {
    const a = engine.createAssembly();
    const m1 = await engine.addProfile(
      a.id, 'l50x50x5', { x: 0, y: 0, z: 0 }, { x: 1000, y: 0, z: 0 },
    );
    const m2 = await engine.addProfile(
      a.id, 'l50x50x5', { x: 1000, y: 0, z: 0 }, { x: 1000, y: 1000, z: 0 },
    );
    const weld = engine.addWeldBead(a.id, m1.id, m2.id, 'groove', 8);
    expect(weld.symbol).toBe('V 8');
  });

  it('rejects weld with unknown members', () => {
    const a = engine.createAssembly();
    expect(() => engine.addWeldBead(a.id, 'x', 'y')).toThrow(/No member/);
  });

  it('rejects zero weld size', async () => {
    const a = engine.createAssembly();
    const m1 = await engine.addProfile(
      a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 1000, y: 0, z: 0 },
    );
    const m2 = await engine.addProfile(
      a.id, 'w150x13', { x: 1000, y: 0, z: 0 }, { x: 1000, y: 1000, z: 0 },
    );
    expect(() => engine.addWeldBead(a.id, m1.id, m2.id, 'fillet', 0)).toThrow(/positive/);
  });

  // --- Cut List ---

  it('generates a cut list grouped by profile and length', async () => {
    const a = engine.createAssembly();
    // 3 members: 2 same profile+length, 1 different length
    await engine.addProfile(a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 3000, y: 0, z: 0 });
    await engine.addProfile(a.id, 'w150x13', { x: 0, y: 1000, z: 0 }, { x: 3000, y: 1000, z: 0 });
    await engine.addProfile(a.id, 'w150x13', { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2000 });

    const cutList = engine.generateCutList(a.id);
    expect(cutList).toHaveLength(2); // two groups: 3000mm×2, 2000mm×1
    const long = cutList.find((e) => e.length === 3000)!;
    const short = cutList.find((e) => e.length === 2000)!;
    expect(long.quantity).toBe(2);
    expect(long.totalLength).toBe(6000);
    expect(short.quantity).toBe(1);
    expect(short.totalLength).toBe(2000);
    expect(long.weightPerPiece).toBeGreaterThan(0);
    expect(long.totalWeight).toBeGreaterThan(0);
  });

  it('generates empty cut list for empty assembly', () => {
    const a = engine.createAssembly();
    expect(engine.generateCutList(a.id)).toHaveLength(0);
  });

  // --- Shutdown ---

  it('clears assemblies on shutdown', async () => {
    engine.createAssembly();
    expect(engine.listAssemblies()).toHaveLength(1);
    await engine.shutdown();
    expect(engine.listAssemblies()).toHaveLength(0);
    expect(engine.listProfiles()).toHaveLength(0);
  });
});
