/**
 * Comprehension Engine — Doc 01 §7.2, Doc 05 §1.3
 *
 * 5-pass DKD generation pipeline for imported documents.
 * Each imported file must complete this pipeline before any AI write
 * action is permitted (DKD gate enforced by MCP server middleware).
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  ComprehensionJob,
  ComprehensionStatus,
  DesignKnowledgeDocument,
} from './types';

export class ComprehensionEngine implements IModule {
  readonly id = 'comprehension-engine';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel', 'tessellation-svc'];

  // documentId -> job
  private jobs = new Map<string, ComprehensionJob>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.jobs.clear();
  }

  async health(): Promise<HealthStatus> {
    const counts: Record<string, number> = {};
    for (const job of this.jobs.values()) {
      counts[job.status] = (counts[job.status] ?? 0) + 1;
    }
    return {
      status: 'healthy',
      message: `${this.jobs.size} jobs (${JSON.stringify(counts)})`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.jobs.clear();
  }

  /** Get current job state for a document. */
  getJob(documentId: string): ComprehensionJob | undefined {
    return this.jobs.get(documentId);
  }

  getStatus(documentId: string): ComprehensionStatus {
    return this.jobs.get(documentId)?.status ?? 'idle';
  }

  /** Returns the DKD if comprehension has completed for this document. */
  getDKD(documentId: string): DesignKnowledgeDocument | null {
    return this.jobs.get(documentId)?.dkd ?? null;
  }

  /** True iff comprehension has completed and produced a DKD. */
  hasCompletedDKD(documentId: string): boolean {
    const job = this.jobs.get(documentId);
    return job?.status === 'completed' && job.dkd != null;
  }

  /** Internal: create or reset a job entry. */
  protected createJob(
    documentId: string,
    shapeHandle: string,
    sourceFormat: string,
  ): ComprehensionJob {
    const job: ComprehensionJob = {
      documentId,
      shapeHandle,
      sourceFormat,
      status: 'idle',
      startedAt: new Date().toISOString(),
    };
    this.jobs.set(documentId, job);
    return job;
  }
}
