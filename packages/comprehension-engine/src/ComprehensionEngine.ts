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
  DependencyGraph,
  DesignIntentModel,
  DesignKnowledgeDocument,
  GeometryScanReport,
  MultiViewRender,
} from './types';

/** Function that fetches a Pass-1 geometry scan for a shape. Injectable for tests. */
export type GeometryScanner = (shapeHandle: string) => Promise<GeometryScanReport>;

/** Function that renders a Pass-2 multi-view image set for a shape. Injectable for tests. */
export type MultiViewRenderer = (shapeHandle: string) => Promise<MultiViewRender>;

/** Pass-3 input: scan + visual + metadata, all already produced by earlier passes. */
export interface IntentInfererInput {
  scan: GeometryScanReport;
  multiView: MultiViewRender;
  sourceFormat: string;
  fileMetadata?: Record<string, unknown>;
}

/** Function that calls a vision model to infer semantic design intent. */
export type IntentInferer = (input: IntentInfererInput) => Promise<DesignIntentModel>;

/** Function that builds a Pass-4 dependency graph for a shape. Injectable for tests. */
export type DependencyMapper = (shapeHandle: string) => Promise<DependencyGraph>;

/** Pass-5 input: everything the prior four passes produced. */
export interface DKDSynthesizerInput {
  documentId: string;
  sourceFormat: string;
  scan: GeometryScanReport;
  multiView: MultiViewRender;
  intent: DesignIntentModel;
  dependencies: DependencyGraph;
  fileMetadata?: Record<string, unknown>;
}

/** Function that calls a language model to synthesize a final DKD. */
export type DKDSynthesizer = (input: DKDSynthesizerInput) => Promise<DesignKnowledgeDocument>;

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

/**
 * Default Claude Vision intent inferer.
 *
 * Sends the 8 view PNGs + the scan report + source metadata to the
 * Anthropic Messages API and parses the model's JSON reply into a
 * DesignIntentModel. Reads ANTHROPIC_API_KEY from env unless overridden.
 *
 * The factory itself is cheap — it does NOT validate the key. The error
 * surfaces only when the inferer is actually called without a key, which
 * keeps the engine constructible in tests and CI without secrets.
 */
export interface ClaudeIntentInfererOptions {
  apiKey?: string;
  model?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

export function createClaudeIntentInferer(
  opts: ClaudeIntentInfererOptions = {},
): IntentInferer {
  const apiUrl = opts.apiUrl ?? 'https://api.anthropic.com/v1/messages';
  const model = opts.model ?? 'claude-opus-4-6';
  const fetchImpl = opts.fetchImpl ?? fetch;

  return async (input) => {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        'ANTHROPIC_API_KEY is not set — provide one via createClaudeIntentInferer({ apiKey })',
      );
    }

    const systemPrompt =
      'You are a CAD design-intent analyst. You will be given a topology scan and 8 ' +
      'orthographic + isometric renders of a B-Rep solid. Reply with ONLY a JSON object ' +
      'matching this TypeScript shape: { inferredPurpose: string; inferredFeatures: ' +
      '{ label: string; confidence: number; faceIds: number[] }[]; inferredMaterial: ' +
      'string | null; symmetry: "none" | "mirror" | "rotational" | "multi" }. No prose.';

    const userContent: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text:
          `Source format: ${input.sourceFormat}\n` +
          `Scan: ${JSON.stringify(input.scan)}\n` +
          `File metadata: ${JSON.stringify(input.fileMetadata ?? {})}`,
      },
    ];
    for (const view of input.multiView.views) {
      userContent.push({
        type: 'text',
        text: `View: ${view.name}`,
      });
      userContent.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/png',
          data: view.imageBase64,
        },
      });
    }

    const res = await fetchImpl(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }],
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`Claude API error ${res.status}: ${detail}`);
    }

    const body = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = body.content?.find((b) => b.type === 'text')?.text ?? '';
    if (!text) {
      throw new Error('Claude API returned no text content');
    }

    // The model is instructed to return JSON only, but tolerate stray prose.
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}');
    if (jsonStart < 0 || jsonEnd <= jsonStart) {
      throw new Error(`Claude reply is not JSON: ${text.slice(0, 200)}`);
    }
    const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as DesignIntentModel;
    return parsed;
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

/** Default dependency mapper that hits the Python geometry kernel HTTP API. */
export function createHttpDependencyMapper(
  baseUrl: string = DEFAULT_GEOMETRY_API,
): DependencyMapper {
  return async (shapeHandle: string) => {
    const res = await fetch(`${baseUrl}/geometry/${shapeHandle}/dependency-graph`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(`Dependency graph failed: ${(err as { detail?: string }).detail}`);
    }
    return (await res.json()) as DependencyGraph;
  };
}

/**
 * Default Claude DKD synthesizer (Pass 5).
 *
 * Hands Claude the full set of pass 1-4 artifacts (scan, 8 view PNGs,
 * intent, dependency graph) and asks it to return a DesignKnowledgeDocument
 * matching the Doc 01 §7.3 schema. Reads ANTHROPIC_API_KEY from env unless
 * overridden. The factory is cheap — it does not validate the key.
 */
export interface ClaudeDKDSynthesizerOptions {
  apiKey?: string;
  model?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

export function createClaudeDKDSynthesizer(
  opts: ClaudeDKDSynthesizerOptions = {},
): DKDSynthesizer {
  const apiUrl = opts.apiUrl ?? 'https://api.anthropic.com/v1/messages';
  const model = opts.model ?? 'claude-opus-4-6';
  const fetchImpl = opts.fetchImpl ?? fetch;

  return async (input) => {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        'ANTHROPIC_API_KEY is not set — provide one via createClaudeDKDSynthesizer({ apiKey })',
      );
    }

    const systemPrompt =
      'You are a CAD design-knowledge synthesist. You will be given the full output ' +
      'of a 4-pass comprehension pipeline for a B-Rep solid: a topology scan, 8 ' +
      'orthographic + isometric renders, an inferred design intent, and a face ' +
      'adjacency graph. Your job is to return ONLY a JSON object matching this ' +
      'TypeScript shape: { documentId: string; generatedAt: string; identity: ' +
      '{ inferredPurpose: string; sourceFormat: string; parametricFidelity: ' +
      '"full" | "partial" | "dumb"; materialInferred: string | null; envelopeMm: ' +
      '{ minX:number; minY:number; minZ:number; maxX:number; maxY:number; maxZ:number } }; ' +
      'featureInventory: { id: string; label: string; type: string; faceIds: number[] }[]; ' +
      'dependencyGraph: { from:number; to:number; kind:"adjacent"|"tangent"|"parent"|"child" }[]; ' +
      'criticalZones: { id: string; reason: string; faceIds: number[] }[]; ' +
      'unknowns: { question: string; context: string }[]; ' +
      'confidenceScores: { geometryUnderstood: number; intentRecovered: number; overallConfidence: number }; ' +
      'claudeStatement: string }. No prose outside the JSON.';

    const userContent: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text:
          `Document: ${input.documentId}\n` +
          `Source format: ${input.sourceFormat}\n` +
          `Scan: ${JSON.stringify(input.scan)}\n` +
          `Intent: ${JSON.stringify(input.intent)}\n` +
          `Dependencies: ${JSON.stringify(input.dependencies)}\n` +
          `File metadata: ${JSON.stringify(input.fileMetadata ?? {})}`,
      },
    ];
    for (const view of input.multiView.views) {
      userContent.push({ type: 'text', text: `View: ${view.name}` });
      userContent.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/png',
          data: view.imageBase64,
        },
      });
    }

    const res = await fetchImpl(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }],
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`Claude API error ${res.status}: ${detail}`);
    }

    const body = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = body.content?.find((b) => b.type === 'text')?.text ?? '';
    if (!text) {
      throw new Error('Claude API returned no text content');
    }
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}');
    if (jsonStart < 0 || jsonEnd <= jsonStart) {
      throw new Error(`Claude DKD reply is not JSON: ${text.slice(0, 200)}`);
    }
    return JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as DesignKnowledgeDocument;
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
  private intentInferer: IntentInferer;
  private dependencyMapper: DependencyMapper;
  private dkdSynthesizer: DKDSynthesizer;

  constructor(
    scanner: GeometryScanner = createHttpGeometryScanner(),
    multiViewRenderer: MultiViewRenderer = createHttpMultiViewRenderer(),
    intentInferer: IntentInferer = createClaudeIntentInferer(),
    dependencyMapper: DependencyMapper = createHttpDependencyMapper(),
    dkdSynthesizer: DKDSynthesizer = createClaudeDKDSynthesizer(),
  ) {
    this.scanner = scanner;
    this.multiViewRenderer = multiViewRenderer;
    this.intentInferer = intentInferer;
    this.dependencyMapper = dependencyMapper;
    this.dkdSynthesizer = dkdSynthesizer;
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

  /**
   * Pass 3 — Semantic intent inference (Doc 01 §7.2).
   *
   * Sends the scan + 8 view renders + source metadata to Claude Vision
   * (or any injected IntentInferer) and stores the resulting
   * DesignIntentModel on the job. Gated on Pass 1 + Pass 2.
   */
  async runIntent(
    documentId: string,
    fileMetadata?: Record<string, unknown>,
  ): Promise<DesignIntentModel> {
    const job = this.jobs.get(documentId);
    if (!job) {
      throw new Error(`No comprehension job for document ${documentId} — run Pass 1 first`);
    }
    if (!job.scanReport) {
      throw new Error(`Pass 1 (scan) has not completed for ${documentId}`);
    }
    if (!job.multiView) {
      throw new Error(`Pass 2 (multi-view) has not completed for ${documentId}`);
    }
    job.status = 'inferring';
    try {
      const intent = await this.intentInferer({
        scan: job.scanReport,
        multiView: job.multiView,
        sourceFormat: job.sourceFormat,
        fileMetadata,
      });
      job.intent = intent;
      return intent;
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }

  /**
   * Pass 4 — Dependency + risk map (Doc 01 §7.2).
   *
   * Deterministic OCCT adjacency traversal; does not require the LLM.
   * Gated on Pass 1 so we never build a map for an unscanned shape,
   * but intentionally does NOT require Pass 3 — the graph is purely
   * geometric and can safely overlap with the Claude call.
   */
  async runDependencyMap(documentId: string): Promise<DependencyGraph> {
    const job = this.jobs.get(documentId);
    if (!job) {
      throw new Error(`No comprehension job for document ${documentId} — run Pass 1 first`);
    }
    if (!job.scanReport) {
      throw new Error(`Pass 1 (scan) has not completed for ${documentId}`);
    }
    job.status = 'mapping';
    try {
      const graph = await this.dependencyMapper(job.shapeHandle);
      job.dependencies = graph;
      return graph;
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }

  /**
   * Pass 5 — DKD synthesis (Doc 01 §7.2, §7.3).
   *
   * Sends all prior pass outputs to Claude and stores the resulting
   * DesignKnowledgeDocument on the job. This is the terminal pass:
   * on success the job transitions to `completed` and `completedAt`
   * is stamped, unlocking AI write tools via the DKD gate middleware.
   * Gated on Passes 1-4 having produced their respective outputs.
   */
  async runSynthesis(
    documentId: string,
    fileMetadata?: Record<string, unknown>,
  ): Promise<DesignKnowledgeDocument> {
    const job = this.jobs.get(documentId);
    if (!job) {
      throw new Error(`No comprehension job for document ${documentId} — run Pass 1 first`);
    }
    if (!job.scanReport) {
      throw new Error(`Pass 1 (scan) has not completed for ${documentId}`);
    }
    if (!job.multiView) {
      throw new Error(`Pass 2 (multi-view) has not completed for ${documentId}`);
    }
    if (!job.intent) {
      throw new Error(`Pass 3 (intent) has not completed for ${documentId}`);
    }
    if (!job.dependencies) {
      throw new Error(`Pass 4 (dependency map) has not completed for ${documentId}`);
    }
    job.status = 'synthesizing';
    try {
      const dkd = await this.dkdSynthesizer({
        documentId,
        sourceFormat: job.sourceFormat,
        scan: job.scanReport,
        multiView: job.multiView,
        intent: job.intent,
        dependencies: job.dependencies,
        fileMetadata,
      });
      job.dkd = dkd;
      job.status = 'completed';
      job.completedAt = new Date().toISOString();
      return dkd;
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }
}
