/**
 * Simulation Job Manager — Doc 02 §9.1
 *
 * Manages simulation job lifecycle: submission, queue, status tracking,
 * cancellation, and result storage. Solver backends are injectable
 * for testability.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  SimJob,
  SimJobParams,
  SimResult,
  SimField,
  JobStatus,
  SimulationType,
} from './types';

/** Injectable solver backend — real implementations call CalculiX, OpenFOAM, etc. */
export interface ISolverBackend {
  /** Run the simulation and return result fields. */
  solve(job: SimJob): Promise<{ summary: Record<string, number>; fields: SimField[] }>;
}

/** Default mock solver that produces synthetic results for testing. */
export class MockSolverBackend implements ISolverBackend {
  async solve(job: SimJob): Promise<{ summary: Record<string, number>; fields: SimField[] }> {
    const values = Array.from({ length: 10 }, (_, i) => (i + 1) * 10);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;

    const fieldName = job.params.type.startsWith('cfd') ? 'velocity' : 'von_mises_stress';
    const unit = job.params.type.startsWith('cfd') ? 'm/s' : 'Pa';

    return {
      summary: { [fieldName + '_max']: max, [fieldName + '_min']: min, safety_factor: 2.5 },
      fields: [{ name: fieldName, unit, min, max, mean, values }],
    };
  }
}

let nextJobId = 1;
let nextResultId = 1;

export class SimManager implements IModule {
  readonly id = 'sim-manager';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private jobs = new Map<string, SimJob>();
  private results = new Map<string, SimResult>();
  private solver: ISolverBackend;

  constructor(solver?: ISolverBackend) {
    this.solver = solver ?? new MockSolverBackend();
  }

  async initialize(_config: ModuleConfig): Promise<void> {
    this.jobs.clear();
    this.results.clear();
    nextJobId = 1;
    nextResultId = 1;
  }

  async health(): Promise<HealthStatus> {
    const running = Array.from(this.jobs.values()).filter((j) => j.status === 'running').length;
    return {
      status: 'healthy',
      message: `${this.jobs.size} jobs (${running} running)`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    // Cancel any running jobs
    for (const job of this.jobs.values()) {
      if (job.status === 'running' || job.status === 'pending') {
        job.status = 'cancelled';
        job.completedAt = new Date().toISOString();
      }
    }
    this.jobs.clear();
    this.results.clear();
  }

  // --- Job Submission ---

  /** Submit a new simulation job. Returns the job in 'pending' status. */
  submitJob(params: SimJobParams): SimJob {
    if (!params.documentId) throw new Error('documentId is required');
    if (!params.type) throw new Error('Simulation type is required');

    const job: SimJob = {
      id: `job-${nextJobId++}`,
      params: structuredClone(params),
      status: 'pending',
      progress: 0,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      error: null,
      resultId: null,
    };

    this.jobs.set(job.id, job);
    return job;
  }

  // --- Job Execution ---

  /** Run a pending job through the solver backend. */
  async runJob(jobId: string): Promise<SimJob> {
    const job = this.requireJob(jobId);
    if (job.status !== 'pending') {
      throw new Error(`Job ${jobId} is ${job.status}, expected pending`);
    }

    job.status = 'running';
    job.startedAt = new Date().toISOString();
    job.progress = 0;

    try {
      const { summary, fields } = await this.solver.solve(job);

      const result: SimResult = {
        id: `result-${nextResultId++}`,
        jobId: job.id,
        type: job.params.type,
        summary,
        fields,
        createdAt: new Date().toISOString(),
      };

      this.results.set(result.id, result);
      job.resultId = result.id;
      job.status = 'completed';
      job.progress = 100;
      job.completedAt = new Date().toISOString();
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      job.completedAt = new Date().toISOString();
    }

    return job;
  }

  /** Submit and immediately run a job. */
  async submitAndRun(params: SimJobParams): Promise<SimJob> {
    const job = this.submitJob(params);
    return this.runJob(job.id);
  }

  // --- Status + Query ---

  /** Get job status. */
  getJobStatus(jobId: string): JobStatus {
    return this.requireJob(jobId).status;
  }

  /** Get full job record. */
  getJob(jobId: string): SimJob | undefined {
    return this.jobs.get(jobId);
  }

  /** List jobs, optionally filtered by status or type. */
  listJobs(filter?: { status?: JobStatus; type?: SimulationType }): SimJob[] {
    let jobs = Array.from(this.jobs.values());
    if (filter?.status) {
      jobs = jobs.filter((j) => j.status === filter.status);
    }
    if (filter?.type) {
      jobs = jobs.filter((j) => j.params.type === filter.type);
    }
    return jobs;
  }

  // --- Cancellation ---

  /** Cancel a pending or running job. */
  cancelJob(jobId: string): SimJob {
    const job = this.requireJob(jobId);
    if (job.status !== 'pending' && job.status !== 'running') {
      throw new Error(`Cannot cancel job in ${job.status} state`);
    }
    job.status = 'cancelled';
    job.completedAt = new Date().toISOString();
    return job;
  }

  // --- Results ---

  /** Get simulation result by ID. */
  getResult(resultId: string): SimResult | undefined {
    return this.results.get(resultId);
  }

  /** Get result for a completed job. */
  getJobResult(jobId: string): SimResult | undefined {
    const job = this.requireJob(jobId);
    if (!job.resultId) return undefined;
    return this.results.get(job.resultId);
  }

  // --- Helpers ---

  private requireJob(jobId: string): SimJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`No job with id ${jobId}`);
    return job;
  }
}
