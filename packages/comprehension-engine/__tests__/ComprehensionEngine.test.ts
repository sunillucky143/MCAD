import { ComprehensionEngine } from '../src/ComprehensionEngine';

describe('ComprehensionEngine — M1.5.1 scaffold', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine();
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
    // Use protected createJob via subclass
    class TestEngine extends ComprehensionEngine {
      seed(id: string) { this.createJob(id, 'shape-1', 'STEP'); }
    }
    const t = new TestEngine();
    await t.initialize({});
    t.seed('doc-1');
    expect(t.getJob('doc-1')).toBeDefined();
    await t.shutdown();
    expect(t.getJob('doc-1')).toBeUndefined();
  });
});
