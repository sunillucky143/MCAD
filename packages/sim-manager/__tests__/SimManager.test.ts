import { SimManager, MockSolverBackend } from '../src/SimManager';
import type { ISolverBackend } from '../src/SimManager';
import type { SimJobParams, SimJob } from '../src/types';

function makeParams(overrides?: Partial<SimJobParams>): SimJobParams {
  return {
    type: 'fea_static',
    documentId: 'doc-1',
    solverConfig: {},
    boundaryConditions: [
      { id: 'bc-1', targetId: 'face-1', type: 'fixed', values: {} },
    ],
    materials: [
      {
        targetId: 'body-1',
        materialName: 'Steel',
        properties: { youngsModulus: 210e9, poissonsRatio: 0.3, density: 7850 },
      },
    ],
    ...overrides,
  };
}

describe('SimManager — M3.1', () => {
  let mgr: SimManager;

  beforeEach(async () => {
    mgr = new SimManager();
    await mgr.initialize({});
  });

  afterEach(async () => {
    await mgr.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(mgr.id).toBe('sim-manager');
    expect(mgr.version).toBe('0.1.0');
    expect(mgr.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy after init', async () => {
    const h = await mgr.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 jobs');
  });

  // --- Job Submission ---

  it('submits a job in pending status', () => {
    const job = mgr.submitJob(makeParams());
    expect(job.id).toBeDefined();
    expect(job.status).toBe('pending');
    expect(job.progress).toBe(0);
    expect(job.params.type).toBe('fea_static');
    expect(job.params.documentId).toBe('doc-1');
    expect(job.createdAt).toBeDefined();
    expect(job.startedAt).toBeNull();
  });

  it('rejects submission without documentId', () => {
    expect(() => mgr.submitJob({ ...makeParams(), documentId: '' })).toThrow(/documentId/);
  });

  it('rejects submission without type', () => {
    expect(() => mgr.submitJob({ ...makeParams(), type: '' as never })).toThrow(/type/);
  });

  // --- Job Execution ---

  it('runs a pending job to completion', async () => {
    const job = mgr.submitJob(makeParams());
    const completed = await mgr.runJob(job.id);
    expect(completed.status).toBe('completed');
    expect(completed.progress).toBe(100);
    expect(completed.startedAt).toBeDefined();
    expect(completed.completedAt).toBeDefined();
    expect(completed.resultId).toBeDefined();
    expect(completed.error).toBeNull();
  });

  it('rejects running a non-pending job', async () => {
    const job = mgr.submitJob(makeParams());
    await mgr.runJob(job.id);
    await expect(mgr.runJob(job.id)).rejects.toThrow(/completed/);
  });

  it('handles solver failure gracefully', async () => {
    const failingSolver: ISolverBackend = {
      async solve() { throw new Error('Solver crashed'); },
    };
    const failMgr = new SimManager(failingSolver);
    await failMgr.initialize({});

    const job = failMgr.submitJob(makeParams());
    const result = await failMgr.runJob(job.id);
    expect(result.status).toBe('failed');
    expect(result.error).toContain('Solver crashed');
  });

  it('submitAndRun submits and runs in one call', async () => {
    const job = await mgr.submitAndRun(makeParams());
    expect(job.status).toBe('completed');
    expect(job.resultId).toBeDefined();
  });

  // --- Status + Query ---

  it('returns job status', () => {
    const job = mgr.submitJob(makeParams());
    expect(mgr.getJobStatus(job.id)).toBe('pending');
  });

  it('gets full job record', () => {
    const job = mgr.submitJob(makeParams());
    expect(mgr.getJob(job.id)).toEqual(job);
    expect(mgr.getJob('nonexistent')).toBeUndefined();
  });

  it('lists all jobs', () => {
    mgr.submitJob(makeParams());
    mgr.submitJob(makeParams({ type: 'cfd_steady' }));
    expect(mgr.listJobs()).toHaveLength(2);
  });

  it('filters jobs by status', async () => {
    mgr.submitJob(makeParams());
    const job2 = mgr.submitJob(makeParams());
    await mgr.runJob(job2.id);

    expect(mgr.listJobs({ status: 'pending' })).toHaveLength(1);
    expect(mgr.listJobs({ status: 'completed' })).toHaveLength(1);
  });

  it('filters jobs by type', () => {
    mgr.submitJob(makeParams({ type: 'fea_static' }));
    mgr.submitJob(makeParams({ type: 'cfd_steady' }));
    mgr.submitJob(makeParams({ type: 'fea_static' }));
    expect(mgr.listJobs({ type: 'fea_static' })).toHaveLength(2);
    expect(mgr.listJobs({ type: 'cfd_steady' })).toHaveLength(1);
  });

  it('throws for unknown job', () => {
    expect(() => mgr.getJobStatus('bogus')).toThrow(/No job/);
  });

  // --- Cancellation ---

  it('cancels a pending job', () => {
    const job = mgr.submitJob(makeParams());
    const cancelled = mgr.cancelJob(job.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.completedAt).toBeDefined();
  });

  it('rejects cancelling a completed job', async () => {
    const job = await mgr.submitAndRun(makeParams());
    expect(() => mgr.cancelJob(job.id)).toThrow(/Cannot cancel/);
  });

  // --- Results ---

  it('retrieves result for completed job', async () => {
    const job = await mgr.submitAndRun(makeParams());
    const result = mgr.getJobResult(job.id);
    expect(result).toBeDefined();
    expect(result!.jobId).toBe(job.id);
    expect(result!.type).toBe('fea_static');
    expect(result!.summary).toHaveProperty('von_mises_stress_max');
    expect(result!.fields).toHaveLength(1);
    expect(result!.fields[0].name).toBe('von_mises_stress');
    expect(result!.fields[0].values.length).toBeGreaterThan(0);
  });

  it('retrieves result by ID', async () => {
    const job = await mgr.submitAndRun(makeParams());
    const result = mgr.getResult(job.resultId!);
    expect(result).toBeDefined();
    expect(result!.id).toBe(job.resultId);
  });

  it('returns undefined result for pending job', () => {
    const job = mgr.submitJob(makeParams());
    expect(mgr.getJobResult(job.id)).toBeUndefined();
  });

  it('CFD job produces velocity field', async () => {
    const job = await mgr.submitAndRun(makeParams({ type: 'cfd_steady' }));
    const result = mgr.getJobResult(job.id);
    expect(result!.fields[0].name).toBe('velocity');
    expect(result!.fields[0].unit).toBe('m/s');
  });

  // --- Health with running jobs ---

  it('health reports running count', async () => {
    mgr.submitJob(makeParams());
    const h = await mgr.health();
    expect(h.message).toContain('1 jobs');
    expect(h.message).toContain('0 running');
  });

  // --- Shutdown ---

  it('clears jobs on shutdown', async () => {
    mgr.submitJob(makeParams());
    expect(mgr.listJobs()).toHaveLength(1);
    await mgr.shutdown();
    expect(mgr.listJobs()).toHaveLength(0);
  });
});
