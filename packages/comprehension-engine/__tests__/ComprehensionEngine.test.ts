import {
  ComprehensionEngine,
  type GeometryScanner,
  type MultiViewRenderer,
} from '../src/ComprehensionEngine';
import type { GeometryScanReport, MultiViewRender } from '../src/types';

const fakeReport: GeometryScanReport = {
  shapeHandle: 'shape-1',
  faceCount: 6,
  edgeCount: 12,
  vertexCount: 8,
  solidCount: 1,
  shellCount: 1,
  volume: 1000,
  surfaceArea: 600,
  envelope: { minX: 0, minY: 0, minZ: 0, maxX: 10, maxY: 10, maxZ: 10 },
  faceTypes: { plane: 6 },
};

const fakeScanner: GeometryScanner = async () => fakeReport;

const fakeMultiView: MultiViewRender = {
  shapeHandle: 'shape-1',
  views: ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso1', 'iso2'].map(
    (name) => ({
      name,
      imageBase64: Buffer.from(`fake-${name}`).toString('base64'),
      width: 128,
      height: 128,
    }),
  ),
};

const fakeRenderer: MultiViewRenderer = async () => fakeMultiView;

describe('ComprehensionEngine — M1.5.1 scaffold', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer);
    await engine.initialize({});
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  it('implements IModule', () => {
    expect(engine.id).toBe('comprehension-engine');
    expect(engine.version).toBe('0.1.0');
    expect(engine.dependencies).toContain('geometry-kernel');
    expect(engine.dependencies).toContain('tessellation-svc');
  });

  it('reports healthy with zero jobs after init', async () => {
    const h = await engine.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 jobs');
  });

  it('returns idle status for unknown documents', () => {
    expect(engine.getStatus('doc-unknown')).toBe('idle');
    expect(engine.getDKD('doc-unknown')).toBeNull();
    expect(engine.hasCompletedDKD('doc-unknown')).toBe(false);
  });

  it('clears jobs on shutdown', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    expect(engine.getJob('doc-1')).toBeDefined();
    await engine.shutdown();
    expect(engine.getJob('doc-1')).toBeUndefined();
  });
});

describe('ComprehensionEngine — M1.5.2 Pass 1: scan', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer);
    await engine.initialize({});
  });

  it('runs the scan and stores the report on the job', async () => {
    const report = await engine.runScan('doc-1', 'shape-1', 'STEP');
    expect(report).toEqual(fakeReport);
    const job = engine.getJob('doc-1');
    expect(job?.scanReport).toEqual(fakeReport);
    expect(job?.shapeHandle).toBe('shape-1');
    expect(job?.sourceFormat).toBe('STEP');
    // Pass 1 alone does not flip status to completed
    expect(job?.status).toBe('scanning');
  });

  it('marks job failed and rethrows on scanner error', async () => {
    const failing = new ComprehensionEngine(
      async () => { throw new Error('kernel offline'); },
      fakeRenderer,
    );
    await failing.initialize({});
    await expect(failing.runScan('doc-2', 'shape-x', 'IGES')).rejects.toThrow(
      'kernel offline',
    );
    const job = failing.getJob('doc-2');
    expect(job?.status).toBe('failed');
    expect(job?.error).toBe('kernel offline');
  });

  it('overwrites prior job state when re-scanning the same document', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    const second: GeometryScanReport = { ...fakeReport, shapeHandle: 'shape-2', faceCount: 3 };
    const customScanner: GeometryScanner = async () => second;
    const e2 = new ComprehensionEngine(customScanner, fakeRenderer);
    await e2.initialize({});
    await e2.runScan('doc-1', 'shape-2', 'IGES');
    expect(e2.getJob('doc-1')?.scanReport?.faceCount).toBe(3);
    expect(e2.getJob('doc-1')?.shapeHandle).toBe('shape-2');
  });
});

describe('ComprehensionEngine — M1.5.3 Pass 2: multi-view', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer);
    await engine.initialize({});
  });

  it('renders 8 views and stores them on the job', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    const render = await engine.runMultiView('doc-1');
    expect(render.views).toHaveLength(8);
    const job = engine.getJob('doc-1');
    expect(job?.multiView).toEqual(fakeMultiView);
    expect(job?.status).toBe('rendering');
  });

  it('refuses to run before Pass 1', async () => {
    await expect(engine.runMultiView('doc-x')).rejects.toThrow(/No comprehension job/);
  });

  it('refuses to run if scan never produced a report', async () => {
    // Job exists but scan failed before storing a report
    const failing = new ComprehensionEngine(
      async () => { throw new Error('boom'); },
      fakeRenderer,
    );
    await failing.initialize({});
    await expect(failing.runScan('doc-y', 'shape-1', 'STEP')).rejects.toThrow();
    await expect(failing.runMultiView('doc-y')).rejects.toThrow(/Pass 1/);
  });

  it('marks job failed if renderer throws', async () => {
    const e = new ComprehensionEngine(fakeScanner, async () => {
      throw new Error('render offline');
    });
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'STEP');
    await expect(e.runMultiView('doc-1')).rejects.toThrow('render offline');
    expect(e.getJob('doc-1')?.status).toBe('failed');
  });

  it('rejects renders that do not contain exactly 8 views', async () => {
    const e = new ComprehensionEngine(fakeScanner, async () => ({
      shapeHandle: 'shape-1',
      views: fakeMultiView.views.slice(0, 6),
    }));
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'STEP');
    await expect(e.runMultiView('doc-1')).rejects.toThrow(/Expected 8 views/);
    expect(e.getJob('doc-1')?.status).toBe('failed');
  });
});
