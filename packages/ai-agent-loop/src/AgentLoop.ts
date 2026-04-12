/**
 * AI Agent Loop — Doc 02 §7, Doc 05 §1.2
 *
 * Manages Claude agent sessions: system prompt construction (with DKD
 * injection), multi-step tool-call orchestration, message history, and
 * session lifecycle. Enforces safety policies including critical zone
 * confirmation and rate limiting hooks.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  AgentMessage,
  AgentSession,
  ChatResult,
  ClaudeClient,
  ClaudeContentBlock,
  ClaudeRequest,
  ClaudeResponse,
  ClaudeToolDefinition,
  CreateSessionOptions,
  SystemPromptContext,
  ToolDefinitionInput,
  ToolExecutor,
} from './types';

let nextId = 1;
function generateId(): string {
  return `session-${nextId++}`;
}

/**
 * Convert MCP tool definitions to the Claude API `tools` parameter shape.
 *
 * The Anthropic Messages API expects { name, description, input_schema }
 * while our MCPToolDefinition uses `inputSchema` (camelCase). This function
 * bridges the two.
 */
export function formatToolsForClaude(
  tools: ToolDefinitionInput[],
): ClaudeToolDefinition[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema,
  }));
}

/** Parsed critical zone from a DKD. */
export interface CriticalZone {
  id: string;
  reason: string;
  faceIds: number[];
}

/**
 * Extract critical zones from a DKD JSON string.
 *
 * Returns an empty array if the DKD is null, unparseable, or has no
 * criticalZones field — this is intentionally lenient so the system
 * prompt builder never throws.
 */
export function extractCriticalZones(dkdJson: string | null): CriticalZone[] {
  if (!dkdJson) return [];
  try {
    const dkd = JSON.parse(dkdJson) as { criticalZones?: CriticalZone[] };
    return Array.isArray(dkd.criticalZones) ? dkd.criticalZones : [];
  } catch {
    return [];
  }
}

/** Maximum tool-call rounds per chat turn to prevent runaway loops (Doc 01 §11.2). */
export const MAX_TOOL_ROUNDS = 25;

/**
 * Create a default Claude API client that calls the Anthropic Messages API.
 * Reads ANTHROPIC_API_KEY from env unless overridden.
 */
export interface CreateClaudeClientOptions {
  apiKey?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

export function createClaudeClient(
  opts: CreateClaudeClientOptions = {},
): ClaudeClient {
  const apiUrl = opts.apiUrl ?? 'https://api.anthropic.com/v1/messages';
  const fetchImpl = opts.fetchImpl ?? fetch;

  return async (request: ClaudeRequest) => {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        'ANTHROPIC_API_KEY is not set — provide one via createClaudeClient({ apiKey })',
      );
    }
    const res = await fetchImpl(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(request),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`Claude API error ${res.status}: ${detail}`);
    }
    return (await res.json()) as ClaudeResponse;
  };
}

/**
 * Build the system prompt per Doc 02 §7.2.
 *
 * Structure:
 *   1. Platform role statement
 *   2. Tool list
 *   3. DKD injection
 *   4. Safety rules
 *   5. Design context (recent changes)
 */
export function buildSystemPrompt(ctx: SystemPromptContext): string {
  const sections: string[] = [];

  // 1. Platform role statement
  sections.push(
    `You are an AI design engineer with full access to the MCP-CAD Platform. ` +
    `You are assisting a user with role "${ctx.userRole}" on document "${ctx.documentId}".`,
  );

  // 2. Tool list
  if (ctx.availableTools.length > 0) {
    sections.push(
      `Available MCP tools:\n${ctx.availableTools.map((t) => `  - ${t}`).join('\n')}`,
    );
  } else {
    sections.push('No MCP tools are currently available.');
  }

  // 3. DKD injection
  if (ctx.dkdJson) {
    sections.push(
      `Design Knowledge Document (DKD) for this document:\n${ctx.dkdJson}`,
    );
  } else {
    sections.push(
      'No Design Knowledge Document is available yet. Comprehension has not completed for this document.',
    );
  }

  // 4. Safety rules (with critical zone details from DKD)
  const zones = extractCriticalZones(ctx.dkdJson);
  let safetyBlock =
    'Safety rules:\n' +
    '- Features flagged as critical zones in the DKD require explicit user confirmation before modification.\n' +
    '- Always use the MCP rollback tool if a tool call produces an unexpected error.\n' +
    '- Do not exceed rate limits. If rate-limited, wait and inform the user.';
  if (zones.length > 0) {
    safetyBlock +=
      '\n\nCritical zones in this document (require user confirmation before modifying):\n' +
      zones
        .map((z) => `  - [${z.id}] ${z.reason} (faces: ${z.faceIds.join(', ')})`)
        .join('\n');
  }
  sections.push(safetyBlock);

  // 5. Design context
  if (ctx.recentChanges && ctx.recentChanges.length > 0) {
    sections.push(
      `Recent changes:\n${ctx.recentChanges.map((c) => `  - ${c}`).join('\n')}`,
    );
  }

  return sections.join('\n\n');
}

export class AgentLoop implements IModule {
  readonly id = 'ai-agent-loop';
  readonly version = '0.1.0';
  readonly dependencies = ['mcp-server', 'comprehension-engine'];

  private sessions = new Map<string, AgentSession>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.sessions.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    const counts: Record<string, number> = {};
    for (const s of this.sessions.values()) {
      counts[s.status] = (counts[s.status] ?? 0) + 1;
    }
    return {
      status: 'healthy',
      message: `${this.sessions.size} sessions (${JSON.stringify(counts)})`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    for (const s of this.sessions.values()) {
      s.status = 'closed';
    }
    this.sessions.clear();
  }

  /** Create a new agent session for a document. */
  createSession(opts: CreateSessionOptions): AgentSession {
    const now = new Date().toISOString();
    const session: AgentSession = {
      sessionId: generateId(),
      documentId: opts.documentId,
      userRole: opts.userRole,
      status: 'idle',
      messages: [],
      createdAt: now,
      lastActivityAt: now,
    };
    this.sessions.set(session.sessionId, session);
    return session;
  }

  /** Get an existing session. */
  getSession(sessionId: string): AgentSession | undefined {
    return this.sessions.get(sessionId);
  }

  /** Close a session. */
  closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.status = 'closed';
    }
  }

  /** List all sessions, optionally filtered by document. */
  listSessions(documentId?: string): AgentSession[] {
    const all = Array.from(this.sessions.values());
    if (documentId) {
      return all.filter((s) => s.documentId === documentId);
    }
    return all;
  }

  /** Add a user message to a session's history. */
  addUserMessage(sessionId: string, content: string): AgentMessage {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`No session with id ${sessionId}`);
    }
    if (session.status === 'closed') {
      throw new Error(`Session ${sessionId} is closed`);
    }
    const msg: AgentMessage = {
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };
    session.messages.push(msg);
    session.lastActivityAt = msg.timestamp;
    session.status = 'active';
    return msg;
  }

  /** Add an assistant message to a session's history. */
  addAssistantMessage(
    sessionId: string,
    content: string,
    toolUse?: AgentMessage['toolUse'],
  ): AgentMessage {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`No session with id ${sessionId}`);
    }
    const msg: AgentMessage = {
      role: 'assistant',
      content,
      toolUse,
      timestamp: new Date().toISOString(),
    };
    session.messages.push(msg);
    session.lastActivityAt = msg.timestamp;
    return msg;
  }

  /** Add a tool result message to a session's history. */
  addToolResult(
    sessionId: string,
    toolUseId: string,
    content: string,
  ): AgentMessage {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`No session with id ${sessionId}`);
    }
    const msg: AgentMessage = {
      role: 'tool_result',
      content,
      toolResultFor: toolUseId,
      timestamp: new Date().toISOString(),
    };
    session.messages.push(msg);
    session.lastActivityAt = msg.timestamp;
    return msg;
  }

  /** Get the conversation history for a session. */
  getHistory(sessionId: string): AgentMessage[] {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`No session with id ${sessionId}`);
    }
    return [...session.messages];
  }

  /**
   * Send a user message and run the full Claude tool-call loop (Doc 02 §7.3).
   *
   * 1. Adds the user message to history
   * 2. Builds the Claude API request (system prompt, messages, tools)
   * 3. Calls Claude; for each tool_use block, executes the tool via
   *    toolExecutor and feeds the result back to Claude
   * 4. Repeats until Claude returns end_turn or max rounds exceeded
   * 5. Records all messages in the session history
   */
  async chat(
    sessionId: string,
    userMessage: string,
    options: {
      claudeClient: ClaudeClient;
      toolExecutor: ToolExecutor;
      systemPrompt: string;
      tools?: ClaudeToolDefinition[];
      model?: string;
      maxTokens?: number;
    },
  ): Promise<ChatResult> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`No session with id ${sessionId}`);
    }
    if (session.status === 'closed') {
      throw new Error(`Session ${sessionId} is closed`);
    }

    // Add user message
    this.addUserMessage(sessionId, userMessage);

    const model = options.model ?? 'claude-sonnet-4-6';
    const maxTokens = options.maxTokens ?? 4096;
    const toolCalls: ChatResult['toolCalls'] = [];
    let toolCallRounds = 0;
    let finalText = '';
    let stopReason: ChatResult['stopReason'] = 'end_turn';

    // Build the messages array for the Claude API from session history.
    // We maintain a separate API messages array that uses the Claude
    // API format (not our internal AgentMessage format).
    const apiMessages: ClaudeRequest['messages'] = [];

    // Convert existing session messages to API format
    for (const msg of session.messages) {
      if (msg.role === 'user') {
        apiMessages.push({ role: 'user', content: msg.content });
      } else if (msg.role === 'assistant') {
        if (msg.toolUse) {
          apiMessages.push({
            role: 'assistant',
            content: [
              ...(msg.content ? [{ type: 'text' as const, text: msg.content }] : []),
              {
                type: 'tool_use' as const,
                id: msg.toolUse.id,
                name: msg.toolUse.name,
                input: msg.toolUse.input,
              },
            ],
          });
        } else {
          apiMessages.push({ role: 'assistant', content: msg.content });
        }
      } else if (msg.role === 'tool_result' && msg.toolResultFor) {
        apiMessages.push({
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: msg.toolResultFor, content: msg.content },
          ],
        });
      }
    }

    // Tool-call loop
    while (toolCallRounds < MAX_TOOL_ROUNDS) {
      const request: ClaudeRequest = {
        model,
        max_tokens: maxTokens,
        system: options.systemPrompt,
        messages: apiMessages,
        ...(options.tools && options.tools.length > 0 ? { tools: options.tools } : {}),
      };

      let response;
      try {
        response = await options.claudeClient(request);
      } catch (err) {
        session.status = 'error';
        session.error = err instanceof Error ? err.message : String(err);
        throw err;
      }

      stopReason = response.stop_reason;

      // Collect text and tool_use blocks
      const textBlocks = response.content.filter((b) => b.type === 'text');
      const toolUseBlocks = response.content.filter((b) => b.type === 'tool_use');
      const responseText = textBlocks.map((b) => b.text ?? '').join('');

      if (toolUseBlocks.length === 0) {
        // No tool calls — record assistant text and we're done
        finalText = responseText;
        this.addAssistantMessage(sessionId, responseText);
        apiMessages.push({ role: 'assistant', content: responseText });
        break;
      }

      // Process tool calls
      toolCallRounds++;

      // Record assistant response with first tool call
      const firstTool = toolUseBlocks[0];
      this.addAssistantMessage(sessionId, responseText, {
        id: firstTool.id!,
        name: firstTool.name!,
        input: firstTool.input ?? {},
      });

      // Build the assistant content block for the API
      const assistantContent: ClaudeContentBlock[] = [
        ...(responseText ? [{ type: 'text' as const, text: responseText }] : []),
        ...toolUseBlocks.map((b) => ({
          type: 'tool_use' as const,
          id: b.id,
          name: b.name,
          input: b.input,
        })),
      ];
      apiMessages.push({ role: 'assistant', content: assistantContent });

      // Execute each tool and collect results
      const toolResults: Array<{ type: 'tool_result'; tool_use_id: string; content: string }> = [];
      for (const block of toolUseBlocks) {
        let result: unknown;
        try {
          result = await options.toolExecutor(block.name!, block.input ?? {});
        } catch (err) {
          result = { error: err instanceof Error ? err.message : String(err) };
        }
        const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
        toolCalls.push({
          id: block.id!,
          name: block.name!,
          input: block.input ?? {},
          result,
        });
        this.addToolResult(sessionId, block.id!, resultStr);
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id!,
          content: resultStr,
        });
      }
      apiMessages.push({ role: 'user', content: toolResults });

      // If stop_reason is end_turn (not tool_use), we're done
      if (stopReason !== 'tool_use') {
        finalText = responseText;
        break;
      }
    }

    // If we hit the max rounds limit, record a warning
    if (toolCallRounds >= MAX_TOOL_ROUNDS && stopReason === 'tool_use') {
      const warning = `Agent loop terminated: exceeded ${MAX_TOOL_ROUNDS} tool-call rounds.`;
      this.addAssistantMessage(sessionId, warning);
      finalText = warning;
      stopReason = 'end_turn';
    }

    session.status = 'idle';
    return { text: finalText, toolCallRounds, toolCalls, stopReason };
  }
}
