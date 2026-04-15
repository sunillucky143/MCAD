import { MeshGenerator } from '../src/MeshGenerator';
import type { MeshParams } from '../src/types';

function tetParams(overrides?: Partial<MeshParams>): MeshParams {
  return { shapeId: 'shape-1', elementType: 'tet4', elementSize: 50, ...overrides };
}

describe('MeshGenerator — M3.2', () => {
  let gen: MeshGenerator;

  beforeEach(async () => {
    gen = new MeshGenerator();
    await gen.initialize({});
  });

  afterEach(async () => {
    await gen.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(gen.id).toBe('mesh-generator');
    expect(gen.version).toBe('0.1.0');
    expect(gen.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy', async () => {
    const h = await gen.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 meshes');
  });

  // --- Mesh Generation ---

  it('generates a tet4 mesh', () => {
    const mesh = gen.generate(tetParams());
    expect(mesh.id).toBeDefined();
    expect(mesh.shapeId).toBe('shape-1');
    expect(mesh.dimension).toBe('3D');
    expect(mesh.elementType).toBe('tet4');
    expect(mesh.nodes.length).toBeGreaterThan(0);
    expect(mesh.elements.length).toBeGreaterThan(0);
    // Tet4 elements should have 4 nodes each
    expect(mesh.elements[0].nodeIds).toHaveLength(4);
  });

  it('generates a hex8 mesh', () => {
    const mesh = gen.generate(tetParams({ elementType: 'hex8' }));
    expect(mesh.dimension).toBe('3D');
    expect(mesh.elements[0].nodeIds).toHaveLength(8);
  });

  it('generates a tri3 mesh (2D)', () => {
    const mesh = gen.generate(tetParams({ elementType: 'tri3' }));
    expect(mesh.dimension).toBe('2D');
    expect(mesh.elements[0].nodeIds).toHaveLength(3);
  });

  it('generates a quad4 mesh (2D)', () => {
    const mesh = gen.generate(tetParams({ elementType: 'quad4' }));
    expect(mesh.dimension).toBe('2D');
    expect(mesh.elements[0].nodeIds).toHaveLength(4);
  });

  it('finer element size produces more elements', () => {
    const coarse = gen.generate(tetParams({ elementSize: 50 }));
    const fine = gen.generate(tetParams({ elementSize: 25 }));
    expect(fine.elements.length).toBeGreaterThan(coarse.elements.length);
  });

  it('rejects missing shapeId', () => {
    expect(() => gen.generate(tetParams({ shapeId: '' }))).toThrow(/shapeId/);
  });

  it('rejects non-positive element size', () => {
    expect(() => gen.generate(tetParams({ elementSize: 0 }))).toThrow(/positive/);
    expect(() => gen.generate(tetParams({ elementSize: -5 }))).toThrow(/positive/);
  });

  it('lists and retrieves meshes', () => {
    const m1 = gen.generate(tetParams());
    gen.generate(tetParams({ shapeId: 'shape-2' }));
    expect(gen.listMeshes()).toHaveLength(2);
    expect(gen.getMesh(m1.id)?.shapeId).toBe('shape-1');
    expect(gen.getMesh('nonexistent')).toBeUndefined();
  });

  // --- Refinement Zones ---

  it('adds a refinement zone', () => {
    const mesh = gen.generate(tetParams());
    const origElements = mesh.elements.length;
    const zone = gen.addRefinementZone(mesh.id, {
      targetId: 'face-1',
      elementSize: 5,
      influenceRadius: 10,
    });
    expect(zone.id).toBeDefined();
    expect(zone.targetId).toBe('face-1');
    expect(mesh.refinementZones).toHaveLength(1);
    // Refinement should add nodes and elements
    expect(mesh.elements.length).toBeGreaterThanOrEqual(origElements);
  });

  it('rejects invalid refinement params', () => {
    const mesh = gen.generate(tetParams());
    expect(() =>
      gen.addRefinementZone(mesh.id, { targetId: 'f', elementSize: 0, influenceRadius: 10 }),
    ).toThrow(/elementSize/);
    expect(() =>
      gen.addRefinementZone(mesh.id, { targetId: 'f', elementSize: 5, influenceRadius: -1 }),
    ).toThrow(/influenceRadius/);
  });

  // --- Quality Metrics ---

  it('computes mesh quality report', () => {
    const mesh = gen.generate(tetParams());
    const report = gen.computeQuality(mesh.id);
    expect(report.elementCount).toBe(mesh.elements.length);
    expect(report.nodeCount).toBe(mesh.nodes.length);
    expect(report.aspectRatio.min).toBeGreaterThan(0);
    expect(report.aspectRatio.max).toBeGreaterThanOrEqual(report.aspectRatio.min);
    expect(report.aspectRatio.mean).toBeGreaterThan(0);
    expect(report.skewness.min).toBeGreaterThanOrEqual(0);
    expect(report.jacobian.min).toBeGreaterThan(0);
    expect(typeof report.qualityPass).toBe('boolean');
  });

  it('hex mesh passes quality check', () => {
    const mesh = gen.generate(tetParams({ elementType: 'hex8' }));
    const report = gen.computeQuality(mesh.id);
    expect(report.qualityPass).toBe(true);
    // Regular hex grid should have aspect ratio of 1
    expect(report.aspectRatio.max).toBeCloseTo(1, 0);
  });

  // --- Export ---

  it('exports mesh as Gmsh format', () => {
    const mesh = gen.generate(tetParams({ elementType: 'hex8', elementSize: 50 }));
    const gmsh = gen.export(mesh.id, 'gmsh');
    expect(gmsh).toContain('$MeshFormat');
    expect(gmsh).toContain('$Nodes');
    expect(gmsh).toContain('$Elements');
    expect(gmsh).toContain('$EndElements');
  });

  it('exports mesh as CalculiX .inp format', () => {
    const mesh = gen.generate(tetParams({ elementSize: 50 }));
    const inp = gen.export(mesh.id, 'calculix');
    expect(inp).toContain('*NODE');
    expect(inp).toContain('*ELEMENT, TYPE=C3D4');
  });

  it('exports mesh as VTK format', () => {
    const mesh = gen.generate(tetParams({ elementType: 'hex8', elementSize: 50 }));
    const vtk = gen.export(mesh.id, 'vtk');
    expect(vtk).toContain('# vtk DataFile Version');
    expect(vtk).toContain('UNSTRUCTURED_GRID');
    expect(vtk).toContain('POINTS');
    expect(vtk).toContain('CELLS');
    expect(vtk).toContain('CELL_TYPES');
  });

  it('exports mesh as STL format', () => {
    const mesh = gen.generate(tetParams({ elementSize: 50 }));
    const stl = gen.export(mesh.id, 'stl');
    expect(stl).toContain('solid mesh_');
    expect(stl).toContain('facet normal');
    expect(stl).toContain('vertex');
    expect(stl).toContain('endsolid');
  });

  it('rejects unknown export format', () => {
    const mesh = gen.generate(tetParams());
    expect(() => gen.export(mesh.id, 'xyz' as never)).toThrow(/Unsupported/);
  });

  // --- Shutdown ---

  it('clears meshes on shutdown', async () => {
    gen.generate(tetParams());
    expect(gen.listMeshes()).toHaveLength(1);
    await gen.shutdown();
    expect(gen.listMeshes()).toHaveLength(0);
  });
});
