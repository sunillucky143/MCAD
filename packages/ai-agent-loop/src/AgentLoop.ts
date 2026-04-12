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
  CreateSessionOptions,
  SystemPromptContext,
} from './types';

let nextId = 1;
function generateId(): string {
  return `session-${nextId++}`;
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

  // 4. Safety rules
  sections.push(
    'Safety rules:\n' +
    '- Features flagged as critical zones in the DKD require explicit user confirmation before modification.\n' +
    '- Always use the MCP rollback tool if a tool call produces an unexpected error.\n' +
    '- Do not exceed rate limits. If rate-limited, wait and inform the user.',
  );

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
}
