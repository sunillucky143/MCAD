import {
  AgentLoop,
  buildSystemPrompt,
  createClaudeClient,
  extractCriticalZones,
  formatToolsForClaude,
  MAX_TOOL_ROUNDS,
} from '../src/AgentLoop';
import type {
  ClaudeClient,
  ClaudeRequest,
  ClaudeResponse,
  SystemPromptContext,
  ToolDefinitionInput,
  ToolExecutor,
} from '../src/types';

describe('AgentLoop — M1.6.1 scaffold', () => {
  let loop: AgentLoop;

  beforeEach(async () => {
    loop = new AgentLoop();
    await loop.initialize({});
  });

  afterEach(async () => {
    await loop.shutdown();
  });

  it('implements IModule', () => {
    expect(loop.id).toBe('ai-agent-loop');
    expect(loop.version).toBe('0.1.0');
    expect(loop.dependencies).toContain('mcp-server');
    expect(loop.dependencies).toContain('comprehension-engine');
  });

  it('reports healthy with zero sessions after init', async () => {
    const h = await loop.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 sessions');
  });

  it('creates a session with idle status', () => {
    const session = loop.createSession({
      documentId: 'doc-1',
      userRole: 'Engineer',
    });
    expect(session.sessionId).toBeDefined();
    expect(session.documentId).toBe('doc-1');
    expect(session.userRole).toBe('Engineer');
    expect(session.status).toBe('idle');
    expect(session.messages).toEqual([]);
  });

  it('retrieves and lists sessions', () => {
    const s1 = loop.createSession({ documentId: 'doc-1', userRole: 'Designer' });
    const s2 = loop.createSession({ documentId: 'doc-2', userRole: 'Engineer' });
    expect(loop.getSession(s1.sessionId)).toBe(s1);
    expect(loop.listSessions()).toHaveLength(2);
    expect(loop.listSessions('doc-1')).toHaveLength(1);
    expect(loop.listSessions('doc-1')[0].sessionId).toBe(s1.sessionId);
    expect(loop.listSessions('doc-999')).toHaveLength(0);
  });

  it('closes a session', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Admin' });
    loop.closeSession(s.sessionId);
    expect(loop.getSession(s.sessionId)?.status).toBe('closed');
  });

  it('clears all sessions on shutdown', async () => {
    loop.createSession({ documentId: 'doc-1', userRole: 'Designer' });
    expect(loop.listSessions()).toHaveLength(1);
    await loop.shutdown();
    expect(loop.listSessions()).toHaveLength(0);
  });

  it('adds user messages and transitions to active', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const msg = loop.addUserMessage(s.sessionId, 'Add a 20mm extrude');
    expect(msg.role).toBe('user');
    expect(msg.content).toBe('Add a 20mm extrude');
    expect(s.status).toBe('active');
    expect(s.messages).toHaveLength(1);
  });

  it('adds assistant and tool result messages', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    loop.addUserMessage(s.sessionId, 'Extrude 20mm');
    loop.addAssistantMessage(s.sessionId, 'I\'ll extrude the sketch.', {
      id: 'tu-1',
      name: 'feature.add_extrude',
      input: { depth: 20 },
    });
    loop.addToolResult(s.sessionId, 'tu-1', '{"featureId":"f1","success":true}');
    loop.addAssistantMessage(s.sessionId, 'Done! The extrude was added.');
    expect(s.messages).toHaveLength(4);
    expect(s.messages[1].toolUse?.name).toBe('feature.add_extrude');
    expect(s.messages[2].toolResultFor).toBe('tu-1');
  });

  it('refuses to add messages to a closed session', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Admin' });
    loop.closeSession(s.sessionId);
    expect(() => loop.addUserMessage(s.sessionId, 'hello')).toThrow(/closed/);
  });

  it('throws for unknown session ids', () => {
    expect(() => loop.addUserMessage('bogus', 'hi')).toThrow(/No session/);
    expect(() => loop.addAssistantMessage('bogus', 'hi')).toThrow(/No session/);
    expect(() => loop.addToolResult('bogus', 'tu-1', 'x')).toThrow(/No session/);
    expect(() => loop.getHistory('bogus')).toThrow(/No session/);
  });

  it('returns a copy of history', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Designer' });
    loop.addUserMessage(s.sessionId, 'hello');
    const history = loop.getHistory(s.sessionId);
    expect(history).toHaveLength(1);
    // Mutating the returned array should not affect internal state
    history.pop();
    expect(loop.getHistory(s.sessionId)).toHaveLength(1);
  });
});

describe('buildSystemPrompt', () => {
  it('includes all five sections (Doc 02 §7.2)', () => {
    const ctx: SystemPromptContext = {
      documentId: 'doc-1',
      userRole: 'Engineer',
      availableTools: ['geometry.create_box', 'feature.add_extrude'],
      dkdJson: '{"identity":{"inferredPurpose":"bracket"}}',
      recentChanges: ['Added boss feature', 'Filleted edge 3'],
    };
    const prompt = buildSystemPrompt(ctx);
    // 1. Role statement
    expect(prompt).toContain('AI design engineer');
    expect(prompt).toContain('Engineer');
    expect(prompt).toContain('doc-1');
    // 2. Tool list
    expect(prompt).toContain('geometry.create_box');
    expect(prompt).toContain('feature.add_extrude');
    // 3. DKD
    expect(prompt).toContain('bracket');
    // 4. Safety
    expect(prompt).toContain('critical zones');
    expect(prompt).toContain('rollback');
    // 5. Context
    expect(prompt).toContain('Added boss feature');
  });

  it('handles missing DKD gracefully', () => {
    const prompt = buildSystemPrompt({
      documentId: 'doc-2',
      userRole: 'Designer',
      availableTools: [],
      dkdJson: null,
    });
    expect(prompt).toContain('Comprehension has not completed');
    expect(prompt).toContain('No MCP tools');
  });

  it('injects critical zones from DKD into safety rules', () => {
    const dkd = {
      criticalZones: [
        { id: 'cz1', reason: 'bolt interface', faceIds: [3, 4] },
        { id: 'cz2', reason: 'load-bearing wall', faceIds: [7] },
      ],
    };
    const prompt = buildSystemPrompt({
      documentId: 'doc-3',
      userRole: 'Engineer',
      availableTools: ['geometry.create_box'],
      dkdJson: JSON.stringify(dkd),
    });
    expect(prompt).toContain('[cz1] bolt interface (faces: 3, 4)');
    expect(prompt).toContain('[cz2] load-bearing wall (faces: 7)');
    expect(prompt).toContain('require user confirmation');
  });
});

describe('formatToolsForClaude — M1.6.2', () => {
  it('converts MCPToolDefinition inputSchema to Claude input_schema', () => {
    const tools: ToolDefinitionInput[] = [
      {
        name: 'geometry.create_box',
        description: 'Create a box',
        inputSchema: {
          type: 'object',
          properties: { width: { type: 'number' } },
          required: ['width'],
        },
      },
      {
        name: 'feature.add_extrude',
        description: 'Extrude a sketch',
        inputSchema: {
          type: 'object',
          properties: { depth: { type: 'number' } },
        },
      },
    ];
    const claude = formatToolsForClaude(tools);
    expect(claude).toHaveLength(2);
    expect(claude[0].name).toBe('geometry.create_box');
    expect(claude[0].description).toBe('Create a box');
    expect(claude[0].input_schema).toEqual(tools[0].inputSchema);
    expect(claude[1].name).toBe('feature.add_extrude');
    expect(claude[1].input_schema).toEqual(tools[1].inputSchema);
  });

  it('returns empty array for empty input', () => {
    expect(formatToolsForClaude([])).toEqual([]);
  });
});

describe('extractCriticalZones — M1.6.2', () => {
  it('extracts zones from valid DKD JSON', () => {
    const dkd = {
      criticalZones: [
        { id: 'cz1', reason: 'mounting hole', faceIds: [3] },
      ],
    };
    const zones = extractCriticalZones(JSON.stringify(dkd));
    expect(zones).toHaveLength(1);
    expect(zones[0].id).toBe('cz1');
    expect(zones[0].faceIds).toEqual([3]);
  });

  it('returns empty array for null DKD', () => {
    expect(extractCriticalZones(null)).toEqual([]);
  });

  it('returns empty array for invalid JSON', () => {
    expect(extractCriticalZones('not json {')).toEqual([]);
  });

  it('returns empty array when criticalZones is missing', () => {
    expect(extractCriticalZones('{"identity":{}}')).toEqual([]);
  });

  it('returns empty array when criticalZones is not an array', () => {
    expect(extractCriticalZones('{"criticalZones":"oops"}')).toEqual([]);
  });
});

describe('AgentLoop.chat — M1.6.3 tool-call loop', () => {
  let loop: AgentLoop;

  beforeEach(async () => {
    loop = new AgentLoop();
    await loop.initialize({});
  });

  const systemPrompt = 'You are a CAD assistant.';

  /** Helper: Claude client that returns a simple text response. */
  function textClient(text: string): ClaudeClient {
    return async () => ({
      content: [{ type: 'text', text }],
      stop_reason: 'end_turn',
    });
  }

  /** Helper: Claude client that calls a tool then responds with text. */
  function toolThenTextClient(
    toolId: string,
    toolName: string,
    toolInput: Record<string, unknown>,
    finalText: string,
  ): ClaudeClient {
    let callCount = 0;
    return async () => {
      callCount++;
      if (callCount === 1) {
        return {
          content: [
            { type: 'text', text: 'Let me do that.' },
            { type: 'tool_use', id: toolId, name: toolName, input: toolInput },
          ],
          stop_reason: 'tool_use',
        };
      }
      return {
        content: [{ type: 'text', text: finalText }],
        stop_reason: 'end_turn',
      };
    };
  }

  const noopExecutor: ToolExecutor = async () => ({ success: true });

  it('handles a simple text-only response (no tool calls)', async () => {
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const result = await loop.chat(session.sessionId, 'Hello', {
      claudeClient: textClient('Hi there!'),
      toolExecutor: noopExecutor,
      systemPrompt,
    });
    expect(result.text).toBe('Hi there!');
    expect(result.toolCallRounds).toBe(0);
    expect(result.toolCalls).toHaveLength(0);
    expect(result.stopReason).toBe('end_turn');
    // Session messages: user + assistant
    expect(loop.getHistory(session.sessionId)).toHaveLength(2);
    expect(session.status).toBe('idle');
  });

  it('executes one tool call round and returns final text', async () => {
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const executor: ToolExecutor = async (name, input) => {
      expect(name).toBe('geometry.create_box');
      expect(input).toEqual({ width: 10 });
      return { handle: 'box-1' };
    };
    const result = await loop.chat(session.sessionId, 'Make a 10mm box', {
      claudeClient: toolThenTextClient(
        'tu-1', 'geometry.create_box', { width: 10 }, 'Box created!',
      ),
      toolExecutor: executor,
      systemPrompt,
    });
    expect(result.text).toBe('Box created!');
    expect(result.toolCallRounds).toBe(1);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolCalls[0].name).toBe('geometry.create_box');
    expect(result.toolCalls[0].result).toEqual({ handle: 'box-1' });
    // Messages: user, assistant(tool_use), tool_result, assistant(text)
    expect(loop.getHistory(session.sessionId)).toHaveLength(4);
  });

  it('handles multiple sequential tool call rounds', async () => {
    let callCount = 0;
    const client: ClaudeClient = async () => {
      callCount++;
      if (callCount <= 2) {
        return {
          content: [
            { type: 'tool_use', id: `tu-${callCount}`, name: `tool-${callCount}`, input: {} },
          ],
          stop_reason: 'tool_use',
        };
      }
      return {
        content: [{ type: 'text', text: 'All done.' }],
        stop_reason: 'end_turn',
      };
    };
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const result = await loop.chat(session.sessionId, 'Do two things', {
      claudeClient: client,
      toolExecutor: noopExecutor,
      systemPrompt,
    });
    expect(result.toolCallRounds).toBe(2);
    expect(result.toolCalls).toHaveLength(2);
    expect(result.text).toBe('All done.');
  });

  it('catches tool executor errors and feeds them back to Claude', async () => {
    const failingExecutor: ToolExecutor = async () => {
      throw new Error('tool crashed');
    };
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const result = await loop.chat(session.sessionId, 'Try this', {
      claudeClient: toolThenTextClient('tu-1', 'bad.tool', {}, 'I see the error.'),
      toolExecutor: failingExecutor,
      systemPrompt,
    });
    // The error should have been caught and sent back to Claude
    expect(result.toolCalls[0].result).toEqual({ error: 'tool crashed' });
    expect(result.text).toBe('I see the error.');
  });

  it('terminates after MAX_TOOL_ROUNDS and returns a warning', async () => {
    // Claude always wants to call a tool
    const infiniteClient: ClaudeClient = async () => ({
      content: [{ type: 'tool_use', id: 'tu-x', name: 'runaway', input: {} }],
      stop_reason: 'tool_use',
    });
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const result = await loop.chat(session.sessionId, 'loop forever', {
      claudeClient: infiniteClient,
      toolExecutor: noopExecutor,
      systemPrompt,
    });
    expect(result.toolCallRounds).toBe(MAX_TOOL_ROUNDS);
    expect(result.text).toContain('exceeded');
    expect(result.text).toContain(String(MAX_TOOL_ROUNDS));
  });

  it('throws and marks session error when Claude API fails', async () => {
    const failingClient: ClaudeClient = async () => {
      throw new Error('API down');
    };
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    await expect(
      loop.chat(session.sessionId, 'hi', {
        claudeClient: failingClient,
        toolExecutor: noopExecutor,
        systemPrompt,
      }),
    ).rejects.toThrow('API down');
    expect(session.status).toBe('error');
    expect(session.error).toBe('API down');
  });

  it('refuses to chat on a closed session', async () => {
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    loop.closeSession(session.sessionId);
    await expect(
      loop.chat(session.sessionId, 'hi', {
        claudeClient: textClient('x'),
        toolExecutor: noopExecutor,
        systemPrompt,
      }),
    ).rejects.toThrow(/closed/);
  });

  it('passes tools and model to the Claude request', async () => {
    let capturedRequest: ClaudeRequest | undefined;
    const spyClient: ClaudeClient = async (req) => {
      capturedRequest = req;
      return { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' };
    };
    const session = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    await loop.chat(session.sessionId, 'test', {
      claudeClient: spyClient,
      toolExecutor: noopExecutor,
      systemPrompt: 'custom prompt',
      tools: [{ name: 'test.tool', description: 'A tool', input_schema: { type: 'object' } }],
      model: 'claude-opus-4-6',
      maxTokens: 2048,
    });
    expect(capturedRequest?.system).toBe('custom prompt');
    expect(capturedRequest?.model).toBe('claude-opus-4-6');
    expect(capturedRequest?.max_tokens).toBe(2048);
    expect(capturedRequest?.tools).toHaveLength(1);
    expect(capturedRequest?.tools?.[0].name).toBe('test.tool');
  });
});

describe('createClaudeClient — M1.6.3', () => {
  it('throws when no API key is available', async () => {
    const original = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const client = createClaudeClient({
        fetchImpl: (async () => new Response()) as typeof fetch,
      });
      await expect(
        client({ model: 'test', max_tokens: 100, system: '', messages: [] }),
      ).rejects.toThrow(/ANTHROPIC_API_KEY/);
    } finally {
      if (original !== undefined) process.env.ANTHROPIC_API_KEY = original;
    }
  });

  it('sends a proper request and returns the parsed response', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const fakeFetch: typeof fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'hello' }],
          stop_reason: 'end_turn',
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const client = createClaudeClient({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    const result = await client({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(result.content[0].text).toBe('hello');
    expect(result.stop_reason).toBe('end_turn');
    expect(capturedBody?.model).toBe('claude-sonnet-4-6');
  });

  it('surfaces non-200 errors', async () => {
    const fakeFetch: typeof fetch = (async () =>
      new Response('rate limited', { status: 429 })) as unknown as typeof fetch;
    const client = createClaudeClient({ apiKey: 'sk-test', fetchImpl: fakeFetch });
    await expect(
      client({ model: 'test', max_tokens: 100, system: '', messages: [] }),
    ).rejects.toThrow(/429/);
  });
});
