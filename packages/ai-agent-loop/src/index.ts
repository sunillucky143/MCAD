export {
  AgentLoop,
  buildSystemPrompt,
  formatToolsForClaude,
  extractCriticalZones,
  createClaudeClient,
  MAX_TOOL_ROUNDS,
} from './AgentLoop';
export type { CriticalZone, CreateClaudeClientOptions } from './AgentLoop';
export type {
  AgentMessage,
  AgentSession,
  AgentSessionStatus,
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
