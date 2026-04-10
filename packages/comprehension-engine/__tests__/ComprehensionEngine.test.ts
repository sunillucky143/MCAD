import { ComprehensionEngine, type GeometryScanner } from '../src/ComprehensionEngine';
import type { GeometryScanReport } from '../src/types';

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

describe('ComprehensionEngine — M1.5.1 scaffold', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner);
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
    engine = new ComprehensionEngine(fakeScanner);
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
    const failing = new ComprehensionEngine(async () => {
      throw new Error('kernel offline');
    });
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
    const e2 = new ComprehensionEngine(customScanner);
    await e2.initialize({});
    await e2.runScan('doc-1', 'shape-2', 'IGES');
    expect(e2.getJob('doc-1')?.scanReport?.faceCount).toBe(3);
    expect(e2.getJob('doc-1')?.shapeHandle).toBe('shape-2');
  });
});
