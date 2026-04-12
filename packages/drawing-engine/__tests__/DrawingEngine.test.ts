import { DrawingEngine, type ViewProjector } from '../src/DrawingEngine';
import type { DrawingLine } from '../src/types';

const fakeLine: DrawingLine = {
  start: { x: 0, y: 0 },
  end: { x: 20, y: 0 },
  lineType: 'visible',
};

const fakeProjector: ViewProjector = async () => ({
  lines: [
    fakeLine,
    { start: { x: 20, y: 0 }, end: { x: 20, y: 10 }, lineType: 'visible' },
    { start: { x: 5, y: 3 }, end: { x: 15, y: 3 }, lineType: 'hidden' },
  ],
  bounds: { width: 20, height: 10 },
});

describe('DrawingEngine — M1.7.1 scaffold', () => {
  let engine: DrawingEngine;

  beforeEach(async () => {
    engine = new DrawingEngine(fakeProjector);
    await engine.initialize({});
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  it('implements IModule', () => {
    expect(engine.id).toBe('drawing-engine');
    expect(engine.version).toBe('0.1.0');
    expect(engine.dependencies).toContain('geometry-kernel');
    expect(engine.dependencies).toContain('tessellation-svc');
  });

  it('reports healthy with zero sheets after init', async () => {
    const h = await engine.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 sheets');
  });

  it('creates a sheet with correct dimensions', () => {
    const sheet = engine.createSheet('doc-1', 'A3', { title: 'Bracket' });
    expect(sheet.id).toBeDefined();
    expect(sheet.documentId).toBe('doc-1');
    expect(sheet.size).toBe('A3');
    expect(sheet.width).toBe(420);
    expect(sheet.height).toBe(297);
    expect(sheet.titleBlock.title).toBe('Bracket');
    expect(sheet.views).toHaveLength(0);
    expect(sheet.dimensions).toHaveLength(0);
  });

  it('creates a sheet with default A3 and title', () => {
    const sheet = engine.createSheet('doc-1');
    expect(sheet.size).toBe('A3');
    expect(sheet.titleBlock.title).toBe('Untitled');
  });

  it('retrieves and lists sheets', () => {
    const s1 = engine.createSheet('doc-1', 'A4');
    const s2 = engine.createSheet('doc-2', 'A3');
    expect(engine.getSheet(s1.id)).toBe(s1);
    expect(engine.listSheets()).toHaveLength(2);
    expect(engine.listSheets('doc-1')).toHaveLength(1);
    expect(engine.listSheets('doc-999')).toHaveLength(0);
  });

  it('clears sheets on shutdown', async () => {
    engine.createSheet('doc-1');
    expect(engine.listSheets()).toHaveLength(1);
    await engine.shutdown();
    expect(engine.listSheets()).toHaveLength(0);
  });

  it('adds a projected view to a sheet', async () => {
    const sheet = engine.createSheet('doc-1');
    const view = await engine.addView(sheet.id, 'shape-1', 'front', { x: 100, y: 150 });
    expect(view.id).toBeDefined();
    expect(view.direction).toBe('front');
    expect(view.shapeHandle).toBe('shape-1');
    expect(view.position).toEqual({ x: 100, y: 150 });
    expect(view.scale).toBe(1.0);
    expect(view.lines).toHaveLength(3);
    expect(view.bounds).toEqual({ width: 20, height: 10 });
    expect(sheet.views).toHaveLength(1);
  });

  it('throws when adding a view to a nonexistent sheet', async () => {
    await expect(
      engine.addView('bogus', 'shape-1', 'front', { x: 0, y: 0 }),
    ).rejects.toThrow(/No sheet/);
  });

  it('finds a view by id', async () => {
    const sheet = engine.createSheet('doc-1');
    const view = await engine.addView(sheet.id, 'shape-1', 'top', { x: 50, y: 50 });
    expect(engine.getView(view.id)).toBe(view);
    expect(engine.getView('nonexistent')).toBeUndefined();
  });

  it('adds dimension annotations', async () => {
    const sheet = engine.createSheet('doc-1');
    const view = await engine.addView(sheet.id, 'shape-1', 'front', { x: 100, y: 100 });
    const dim = engine.addDimension(
      sheet.id, view.id, 'linear', 20,
      [{ x: 0, y: 0 }, { x: 20, y: 0 }],
    );
    expect(dim.id).toBeDefined();
    expect(dim.type).toBe('linear');
    expect(dim.value).toBe(20);
    expect(dim.displayText).toBe('20.00');
    expect(dim.points).toHaveLength(2);
    expect(sheet.dimensions).toHaveLength(1);
  });

  it('formats angular dimensions with degree symbol', async () => {
    const sheet = engine.createSheet('doc-1');
    const view = await engine.addView(sheet.id, 'shape-1', 'front', { x: 0, y: 0 });
    const dim = engine.addDimension(sheet.id, view.id, 'angular', 45, [{ x: 0, y: 0 }]);
    expect(dim.displayText).toBe('45.0\u00B0');
  });

  it('formats radius dimensions with R prefix', async () => {
    const sheet = engine.createSheet('doc-1');
    const view = await engine.addView(sheet.id, 'shape-1', 'front', { x: 0, y: 0 });
    const dim = engine.addDimension(sheet.id, view.id, 'radius', 5, [{ x: 10, y: 10 }]);
    expect(dim.displayText).toBe('R5.00');
  });

  it('formats diameter dimensions with diameter symbol', async () => {
    const sheet = engine.createSheet('doc-1');
    const view = await engine.addView(sheet.id, 'shape-1', 'front', { x: 0, y: 0 });
    const dim = engine.addDimension(sheet.id, view.id, 'diameter', 10, [{ x: 10, y: 10 }]);
    expect(dim.displayText).toBe('\u230010.00');
  });

  it('throws when adding dimension to nonexistent sheet or view', async () => {
    expect(() =>
      engine.addDimension('bogus', 'v1', 'linear', 10, []),
    ).toThrow(/No sheet/);
    const sheet = engine.createSheet('doc-1');
    expect(() =>
      engine.addDimension(sheet.id, 'bogus', 'linear', 10, []),
    ).toThrow(/No view/);
  });

  it('retrieves dimensions for a specific view', async () => {
    const sheet = engine.createSheet('doc-1');
    const v1 = await engine.addView(sheet.id, 'shape-1', 'front', { x: 0, y: 0 });
    const v2 = await engine.addView(sheet.id, 'shape-1', 'top', { x: 0, y: 100 });
    engine.addDimension(sheet.id, v1.id, 'linear', 20, [{ x: 0, y: 0 }, { x: 20, y: 0 }]);
    engine.addDimension(sheet.id, v1.id, 'radius', 5, [{ x: 10, y: 5 }]);
    engine.addDimension(sheet.id, v2.id, 'linear', 30, [{ x: 0, y: 0 }, { x: 30, y: 0 }]);
    expect(engine.getDimensions(sheet.id, v1.id)).toHaveLength(2);
    expect(engine.getDimensions(sheet.id, v2.id)).toHaveLength(1);
  });
});
