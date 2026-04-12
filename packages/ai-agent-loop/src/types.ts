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
