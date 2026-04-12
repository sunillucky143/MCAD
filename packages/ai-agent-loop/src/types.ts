/**
 * AI Agent Loop Types — Doc 02 §7
 *
 * Session lifecycle, message history, and tool-call orchestration types.
 */

import type { UserRole } from '@mcp-cad/shared-types';

/** A single message in the conversation history. */
export interface AgentMessage {
  role: 'user' | 'assistant' | 'tool_result';
  content: string;
  /** Present when role === 'assistant' and Claude issued a tool call. */
  toolUse?: {
    id: string;
    name: string;
    input: Record<string, unknown>;
  };
  /** Present when role === 'tool_result'. */
  toolResultFor?: string; // tool_use id
  timestamp: string;
}

export type AgentSessionStatus = 'active' | 'idle' | 'closed' | 'error';

/** A single agent conversation session bound to a document. */
export interface AgentSession {
  sessionId: string;
  documentId: string;
  userRole: UserRole;
  status: AgentSessionStatus;
  messages: AgentMessage[];
  createdAt: string;
  lastActivityAt: string;
  error?: string;
}

/** Claude API tool definition shape (Anthropic Messages API). */
export interface ClaudeToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

/** Configuration for system prompt construction. */
export interface SystemPromptContext {
  documentId: string;
  userRole: UserRole;
  /** Tool names available for this role + document. */
  availableTools: string[];
  /** Full DKD JSON string (or null if comprehension not complete). */
  dkdJson: string | null;
  /** Recent change history entries. */
  recentChanges?: string[];
}

/** MCP tool definition shape (matches MCPToolDefinition from shared-types). */
export interface ToolDefinitionInput {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** Options for creating a new agent session. */
export interface CreateSessionOptions {
  documentId: string;
  userRole: UserRole;
  /** Injected DKD JSON; if omitted, the agent runs without DKD context. */
  dkdJson?: string | null;
  /** Available tool names; if omitted, agent has no tools. */
  availableTools?: string[];
}

/** A content block in a Claude API response. */
export interface ClaudeContentBlock {
  type: 'text' | 'tool_use';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
}

/** Minimal Claude Messages API response shape. */
export interface ClaudeResponse {
  content: ClaudeContentBlock[];
  stop_reason: 'end_turn' | 'tool_use' | 'max_tokens' | 'stop_sequence';
}

/** Minimal Claude Messages API request shape. */
export interface ClaudeRequest {
  model: string;
  max_tokens: number;
  system: string;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string | ClaudeContentBlock[] | Array<{ type: 'tool_result'; tool_use_id: string; content: string }>;
  }>;
  tools?: ClaudeToolDefinition[];
}

/**
 * Injectable Claude API client. In production this calls the Anthropic
 * Messages API; in tests it can be a stub that returns canned responses.
 */
export type ClaudeClient = (request: ClaudeRequest) => Promise<ClaudeResponse>;

/**
 * Injectable MCP tool executor. In production this calls
 * mcpServer.callTool(); in tests it can be a stub.
 */
export type ToolExecutor = (
  toolName: string,
  input: Record<string, unknown>,
) => Promise<unknown>;

/** Result of a single chat turn (may involve multiple tool-call rounds). */
export interface ChatResult {
  /** The final text response from Claude. */
  text: string;
  /** Number of tool-call rounds that occurred. */
  toolCallRounds: number;
  /** Tool calls made during this turn, in order. */
  toolCalls: Array<{
    id: string;
    name: string;
    input: Record<string, unknown>;
    result: unknown;
  }>;
  /** The stop reason from the final Claude response. */
  stopReason: ClaudeResponse['stop_reason'];
}
