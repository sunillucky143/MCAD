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
  GeometryScanReport,
  MultiViewRender,
} from './types';

/** Function that fetches a Pass-1 geometry scan for a shape. Injectable for tests. */
export type GeometryScanner = (shapeHandle: string) => Promise<GeometryScanReport>;

/** Function that renders a Pass-2 multi-view image set for a shape. Injectable for tests. */
export type MultiViewRenderer = (shapeHandle: string) => Promise<MultiViewRender>;

const DEFAULT_GEOMETRY_API = 'http://127.0.0.1:9876';

/** Default scanner that hits the Python geometry kernel HTTP API. */
export function createHttpGeometryScanner(
  baseUrl: string = DEFAULT_GEOMETRY_API,
): GeometryScanner {
  return async (shapeHandle: string) => {
    const res = await fetch(`${baseUrl}/geometry/${shapeHandle}/scan`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(`Geometry scan failed: ${(err as { detail?: string }).detail}`);
    }
    return (await res.json()) as GeometryScanReport;
  };
}

/** Default multi-view renderer that hits the Python geometry kernel HTTP API. */
export function createHttpMultiViewRenderer(
  baseUrl: string = DEFAULT_GEOMETRY_API,
  width = 256,
  height = 256,
): MultiViewRenderer {
  return async (shapeHandle: string) => {
    const url = `${baseUrl}/geometry/${shapeHandle}/multiview?width=${width}&height=${height}`;
    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(`Multi-view render failed: ${(err as { detail?: string }).detail}`);
    }
    return (await res.json()) as MultiViewRender;
  };
}

export class ComprehensionEngine implements IModule {
  readonly id = 'comprehension-engine';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel', 'tessellation-svc'];

  // documentId -> job
  private jobs = new Map<string, ComprehensionJob>();
  private scanner: GeometryScanner;
  private multiViewRenderer: MultiViewRenderer;

  constructor(
    scanner: GeometryScanner = createHttpGeometryScanner(),
    multiViewRenderer: MultiViewRenderer = createHttpMultiViewRenderer(),
  ) {
    this.scanner = scanner;
    this.multiViewRenderer = multiViewRenderer;
  }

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

  /**
   * Pass 1 — Geometry scan (Doc 01 §7.2).
   *
   * Runs the topology census via the geometry kernel and stores the result
   * on the job. Caller is responsible for advancing the job through later
   * passes; on failure the job is marked failed and the error is rethrown.
   */
  async runScan(
    documentId: string,
    shapeHandle: string,
    sourceFormat: string,
  ): Promise<GeometryScanReport> {
    const job = this.createJob(documentId, shapeHandle, sourceFormat);
    job.status = 'scanning';
    try {
      const report = await this.scanner(shapeHandle);
      job.scanReport = report;
      return report;
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }

  /**
   * Pass 2 — Multi-view tessellation render (Doc 01 §7.2).
   *
   * Renders 8 standard views to be sent to Claude Vision in Pass 3.
   * Requires Pass 1 to have completed for this document — the scan
   * gates the renderer so we never render a job without topology context.
   */
  async runMultiView(documentId: string): Promise<MultiViewRender> {
    const job = this.jobs.get(documentId);
    if (!job) {
      throw new Error(`No comprehension job for document ${documentId} — run Pass 1 first`);
    }
    if (!job.scanReport) {
      throw new Error(`Pass 1 (scan) has not completed for ${documentId}`);
    }
    job.status = 'rendering';
    try {
      const render = await this.multiViewRenderer(job.shapeHandle);
      if (render.views.length !== 8) {
        throw new Error(`Expected 8 views, got ${render.views.length}`);
      }
      job.multiView = render;
      return render;
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }
}
