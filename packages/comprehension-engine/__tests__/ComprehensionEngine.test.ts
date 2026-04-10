import {
  ComprehensionEngine,
  createClaudeDKDSynthesizer,
  createClaudeIntentInferer,
  type DependencyMapper,
  type DKDSynthesizer,
  type GeometryScanner,
  type IntentInferer,
  type MultiViewRenderer,
} from '../src/ComprehensionEngine';
import type {
  DependencyGraph,
  DesignIntentModel,
  DesignKnowledgeDocument,
  GeometryScanReport,
  MultiViewRender,
} from '../src/types';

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

const fakeIntent: DesignIntentModel = {
  inferredPurpose: 'mounting bracket',
  inferredFeatures: [
    { label: 'mounting hole', confidence: 0.92, faceIds: [3, 4] },
  ],
  inferredMaterial: 'aluminum',
  symmetry: 'mirror',
};

const fakeInferer: IntentInferer = async () => fakeIntent;

const fakeGraph: DependencyGraph = {
  nodes: [0, 1, 2, 3, 4, 5],
  edges: [
    { from: 0, to: 1, kind: 'adjacent' },
    { from: 0, to: 2, kind: 'adjacent' },
    { from: 1, to: 3, kind: 'tangent' },
  ],
};

const fakeMapper: DependencyMapper = async () => fakeGraph;

const fakeDKD: DesignKnowledgeDocument = {
  documentId: 'doc-1',
  generatedAt: '2026-04-10T12:00:00.000Z',
  identity: {
    inferredPurpose: 'mounting bracket',
    sourceFormat: 'STEP',
    parametricFidelity: 'dumb',
    materialInferred: 'aluminum',
    envelopeMm: { minX: 0, minY: 0, minZ: 0, maxX: 10, maxY: 10, maxZ: 10 },
  },
  featureInventory: [
    { id: 'f1', label: 'mounting hole', type: 'hole', faceIds: [3, 4] },
  ],
  dependencyGraph: fakeGraph.edges,
  criticalZones: [
    { id: 'cz1', reason: 'bolt interface', faceIds: [3] },
  ],
  unknowns: [
    { question: 'what torque rating?', context: 'mounting hole spec' },
  ],
  confidenceScores: {
    geometryUnderstood: 0.95,
    intentRecovered: 0.85,
    overallConfidence: 0.9,
  },
  claudeStatement: 'Aluminum mounting bracket with one through-hole.',
};

const fakeSynthesizer: DKDSynthesizer = async () => fakeDKD;

describe('ComprehensionEngine — M1.5.1 scaffold', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer, fakeInferer);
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
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer, fakeInferer);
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
      fakeInferer,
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
    const e2 = new ComprehensionEngine(customScanner, fakeRenderer, fakeInferer);
    await e2.initialize({});
    await e2.runScan('doc-1', 'shape-2', 'IGES');
    expect(e2.getJob('doc-1')?.scanReport?.faceCount).toBe(3);
    expect(e2.getJob('doc-1')?.shapeHandle).toBe('shape-2');
  });
});

describe('ComprehensionEngine — M1.5.3 Pass 2: multi-view', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer, fakeInferer);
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
      fakeInferer,
    );
    await failing.initialize({});
    await expect(failing.runScan('doc-y', 'shape-1', 'STEP')).rejects.toThrow();
    await expect(failing.runMultiView('doc-y')).rejects.toThrow(/Pass 1/);
  });

  it('marks job failed if renderer throws', async () => {
    const e = new ComprehensionEngine(
      fakeScanner,
      async () => { throw new Error('render offline'); },
      fakeInferer,
    );
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'STEP');
    await expect(e.runMultiView('doc-1')).rejects.toThrow('render offline');
    expect(e.getJob('doc-1')?.status).toBe('failed');
  });

  it('rejects renders that do not contain exactly 8 views', async () => {
    const e = new ComprehensionEngine(
      fakeScanner,
      async () => ({ shapeHandle: 'shape-1', views: fakeMultiView.views.slice(0, 6) }),
      fakeInferer,
    );
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'STEP');
    await expect(e.runMultiView('doc-1')).rejects.toThrow(/Expected 8 views/);
    expect(e.getJob('doc-1')?.status).toBe('failed');
  });
});

describe('ComprehensionEngine — M1.5.4 Pass 3: intent', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer, fakeInferer);
    await engine.initialize({});
  });

  it('runs Pass 3 after Passes 1 and 2 and stores intent on the job', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    await engine.runMultiView('doc-1');
    const intent = await engine.runIntent('doc-1', { partNumber: 'BR-001' });
    expect(intent).toEqual(fakeIntent);
    expect(engine.getJob('doc-1')?.intent).toEqual(fakeIntent);
    expect(engine.getJob('doc-1')?.status).toBe('inferring');
  });

  it('passes scan + multiView + sourceFormat + metadata to the inferer', async () => {
    let captured: Parameters<IntentInferer>[0] | undefined;
    const spy: IntentInferer = async (input) => {
      captured = input;
      return fakeIntent;
    };
    const e = new ComprehensionEngine(fakeScanner, fakeRenderer, spy);
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'IGES');
    await e.runMultiView('doc-1');
    await e.runIntent('doc-1', { author: 'Sunil' });
    expect(captured?.scan).toEqual(fakeReport);
    expect(captured?.multiView).toEqual(fakeMultiView);
    expect(captured?.sourceFormat).toBe('IGES');
    expect(captured?.fileMetadata).toEqual({ author: 'Sunil' });
  });

  it('refuses to run if Pass 2 has not completed', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    await expect(engine.runIntent('doc-1')).rejects.toThrow(/Pass 2/);
  });

  it('refuses to run if no job exists', async () => {
    await expect(engine.runIntent('doc-x')).rejects.toThrow(/No comprehension job/);
  });

  it('marks job failed when inferer throws', async () => {
    const e = new ComprehensionEngine(
      fakeScanner,
      fakeRenderer,
      async () => { throw new Error('claude rate limited'); },
    );
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'STEP');
    await e.runMultiView('doc-1');
    await expect(e.runIntent('doc-1')).rejects.toThrow('claude rate limited');
    expect(e.getJob('doc-1')?.status).toBe('failed');
  });
});

describe('createClaudeIntentInferer', () => {
  const inputArg = {
    scan: fakeReport,
    multiView: fakeMultiView,
    sourceFormat: 'STEP',
  };

  it('throws a clear error when no API key is configured', async () => {
    const original = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const inferer = createClaudeIntentInferer({ fetchImpl: (async () => new Response()) as typeof fetch });
      await expect(inferer(inputArg)).rejects.toThrow(/ANTHROPIC_API_KEY/);
    } finally {
      if (original !== undefined) process.env.ANTHROPIC_API_KEY = original;
    }
  });

  it('posts the 8 images + scan to Anthropic and parses the JSON reply', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const fakeFetch: typeof fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: JSON.stringify(fakeIntent) }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;
    const inferer = createClaudeIntentInferer({
      apiKey: 'sk-test',
      fetchImpl: fakeFetch,
    });
    const result = await inferer(inputArg);
    expect(result).toEqual(fakeIntent);
    const messages = capturedBody?.messages as Array<{ content: Array<{ type: string }> }>;
    const imageBlocks = messages[0].content.filter((c) => c.type === 'image');
    expect(imageBlocks).toHaveLength(8);
  });

  it('tolerates stray prose around the JSON reply', async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response(
        JSON.stringify({
          content: [
            {
              type: 'text',
              text: `Here you go: ${JSON.stringify(fakeIntent)} — let me know!`,
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const inferer = createClaudeIntentInferer({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    await expect(inferer(inputArg)).resolves.toEqual(fakeIntent);
  });

  it('surfaces non-200 responses with the body text', async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response('rate_limit_exceeded', { status: 429 })) as unknown as typeof fetch;
    const inferer = createClaudeIntentInferer({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    await expect(inferer(inputArg)).rejects.toThrow(/429/);
  });
});

describe('ComprehensionEngine — M1.5.5 Pass 4: dependency map', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(fakeScanner, fakeRenderer, fakeInferer, fakeMapper);
    await engine.initialize({});
  });

  it('builds the graph after Pass 1 and stores it on the job', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    const graph = await engine.runDependencyMap('doc-1');
    expect(graph).toEqual(fakeGraph);
    const job = engine.getJob('doc-1');
    expect(job?.dependencies).toEqual(fakeGraph);
    expect(job?.status).toBe('mapping');
  });

  it('does not require Pass 3 — can run directly after Pass 1', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    await expect(engine.runDependencyMap('doc-1')).resolves.toEqual(fakeGraph);
  });

  it('refuses to run if no job exists', async () => {
    await expect(engine.runDependencyMap('doc-x')).rejects.toThrow(/No comprehension job/);
  });

  it('refuses to run if Pass 1 has not produced a scan report', async () => {
    const failing = new ComprehensionEngine(
      async () => { throw new Error('boom'); },
      fakeRenderer,
      fakeInferer,
      fakeMapper,
    );
    await failing.initialize({});
    await expect(failing.runScan('doc-y', 'shape-1', 'STEP')).rejects.toThrow();
    await expect(failing.runDependencyMap('doc-y')).rejects.toThrow(/Pass 1/);
  });

  it('marks job failed when the mapper throws', async () => {
    const e = new ComprehensionEngine(
      fakeScanner,
      fakeRenderer,
      fakeInferer,
      async () => { throw new Error('graph offline'); },
    );
    await e.initialize({});
    await e.runScan('doc-1', 'shape-1', 'STEP');
    await expect(e.runDependencyMap('doc-1')).rejects.toThrow('graph offline');
    expect(e.getJob('doc-1')?.status).toBe('failed');
    expect(e.getJob('doc-1')?.error).toBe('graph offline');
  });
});

describe('ComprehensionEngine — M1.5.6 Pass 5: DKD synthesis', () => {
  let engine: ComprehensionEngine;

  beforeEach(async () => {
    engine = new ComprehensionEngine(
      fakeScanner,
      fakeRenderer,
      fakeInferer,
      fakeMapper,
      fakeSynthesizer,
    );
    await engine.initialize({});
  });

  async function runAllPriorPasses(e: ComprehensionEngine, docId = 'doc-1') {
    await e.runScan(docId, 'shape-1', 'STEP');
    await e.runMultiView(docId);
    await e.runIntent(docId);
    await e.runDependencyMap(docId);
  }

  it('synthesizes the DKD after all four prior passes and marks completed', async () => {
    await runAllPriorPasses(engine);
    const dkd = await engine.runSynthesis('doc-1');
    expect(dkd).toEqual(fakeDKD);
    const job = engine.getJob('doc-1');
    expect(job?.dkd).toEqual(fakeDKD);
    expect(job?.status).toBe('completed');
    expect(job?.completedAt).toBeDefined();
    expect(engine.hasCompletedDKD('doc-1')).toBe(true);
    expect(engine.getDKD('doc-1')).toEqual(fakeDKD);
  });

  it('passes all four prior outputs + metadata to the synthesizer', async () => {
    let captured: Parameters<DKDSynthesizer>[0] | undefined;
    const spy: DKDSynthesizer = async (input) => {
      captured = input;
      return fakeDKD;
    };
    const e = new ComprehensionEngine(
      fakeScanner,
      fakeRenderer,
      fakeInferer,
      fakeMapper,
      spy,
    );
    await e.initialize({});
    await runAllPriorPasses(e, 'doc-2');
    await e.runSynthesis('doc-2', { author: 'Sunil' });
    expect(captured?.documentId).toBe('doc-2');
    expect(captured?.sourceFormat).toBe('STEP');
    expect(captured?.scan).toEqual(fakeReport);
    expect(captured?.multiView).toEqual(fakeMultiView);
    expect(captured?.intent).toEqual(fakeIntent);
    expect(captured?.dependencies).toEqual(fakeGraph);
    expect(captured?.fileMetadata).toEqual({ author: 'Sunil' });
  });

  it('refuses to run if no job exists', async () => {
    await expect(engine.runSynthesis('doc-x')).rejects.toThrow(/No comprehension job/);
  });

  it('refuses to run before Pass 2', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    await expect(engine.runSynthesis('doc-1')).rejects.toThrow(/Pass 2/);
  });

  it('refuses to run before Pass 3', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    await engine.runMultiView('doc-1');
    await expect(engine.runSynthesis('doc-1')).rejects.toThrow(/Pass 3/);
  });

  it('refuses to run before Pass 4', async () => {
    await engine.runScan('doc-1', 'shape-1', 'STEP');
    await engine.runMultiView('doc-1');
    await engine.runIntent('doc-1');
    await expect(engine.runSynthesis('doc-1')).rejects.toThrow(/Pass 4/);
  });

  it('marks job failed when synthesizer throws', async () => {
    const e = new ComprehensionEngine(
      fakeScanner,
      fakeRenderer,
      fakeInferer,
      fakeMapper,
      async () => { throw new Error('claude overloaded'); },
    );
    await e.initialize({});
    await runAllPriorPasses(e);
    await expect(e.runSynthesis('doc-1')).rejects.toThrow('claude overloaded');
    expect(e.getJob('doc-1')?.status).toBe('failed');
    expect(e.hasCompletedDKD('doc-1')).toBe(false);
  });
});

describe('createClaudeDKDSynthesizer', () => {
  const inputArg = {
    documentId: 'doc-1',
    sourceFormat: 'STEP',
    scan: fakeReport,
    multiView: fakeMultiView,
    intent: fakeIntent,
    dependencies: fakeGraph,
  };

  it('throws a clear error when no API key is configured', async () => {
    const original = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const syn = createClaudeDKDSynthesizer({
        fetchImpl: (async () => new Response()) as typeof fetch,
      });
      await expect(syn(inputArg)).rejects.toThrow(/ANTHROPIC_API_KEY/);
    } finally {
      if (original !== undefined) process.env.ANTHROPIC_API_KEY = original;
    }
  });

  it('posts scan + intent + graph + 8 images and parses DKD JSON reply', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const fakeFetch: typeof fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: JSON.stringify(fakeDKD) }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const syn = createClaudeDKDSynthesizer({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    const result = await syn(inputArg);
    expect(result).toEqual(fakeDKD);
    const messages = capturedBody?.messages as Array<{ content: Array<{ type: string; text?: string }> }>;
    const imageBlocks = messages[0].content.filter((c) => c.type === 'image');
    expect(imageBlocks).toHaveLength(8);
    const textBlock = messages[0].content.find((c) => c.type === 'text')?.text ?? '';
    expect(textBlock).toContain('Intent:');
    expect(textBlock).toContain('Dependencies:');
  });

  it('tolerates stray prose around the JSON reply', async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response(
        JSON.stringify({
          content: [
            {
              type: 'text',
              text: `Here is the DKD: ${JSON.stringify(fakeDKD)}\nDone.`,
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const syn = createClaudeDKDSynthesizer({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    await expect(syn(inputArg)).resolves.toEqual(fakeDKD);
  });

  it('surfaces non-200 responses with the body text', async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response('server_error', { status: 500 })) as unknown as typeof fetch;
    const syn = createClaudeDKDSynthesizer({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    await expect(syn(inputArg)).rejects.toThrow(/500/);
  });
});
