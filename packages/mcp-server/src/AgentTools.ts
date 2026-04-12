/**
 * AI Agent Tool Registration — Doc 02 §7, Doc 05 §1.2
 *
 * MCP tools for interacting with the AI agent:
 *   agent.chat        — send a message and get a response (full tool-call loop)
 *   agent.get_history — retrieve conversation history for a session
 */

import type { MCPToolDefinition, UserRole } from '@mcp-cad/shared-types';
import {
  AgentLoop,
  buildSystemPrompt,
  createClaudeClient,
  formatToolsForClaude,
} from '@mcp-cad/ai-agent-loop';
import type { ClaudeClient, ToolExecutor } from '@mcp-cad/ai-agent-loop';
import type { MCPServer } from './MCPServer';

/** Dependencies injected by server.ts at registration time. */
export interface AgentToolsDeps {
  mcpServer: MCPServer;
  claudeClient?: ClaudeClient;
}

export function createAgentTools(deps: AgentToolsDeps): MCPToolDefinition[] {
  const loop = new AgentLoop();
  loop.initialize({});

  // documentId → sessionId mapping (one active session per document)
  const activeSessions = new Map<string, string>();

  const claudeClient = deps.claudeClient ?? createClaudeClient();

  /** Build a ToolExecutor that routes through the MCP server. */
  const createToolExecutor = (callerRole: UserRole): ToolExecutor => {
    return async (toolName, input) => {
      return deps.mcpServer.callTool(toolName, input, 'ai', callerRole);
    };
  };

  return [
    {
      name: 'agent.chat',
      description:
        'Send a message to the AI agent and receive a response. ' +
        'The agent may call MCP tools as part of its response.',
      inputSchema: {
        type: 'object',
        properties: {
          message: { type: 'string', description: 'User message to send to Claude' },
          documentId: { type: 'string', description: 'Document context for the conversation' },
          dkdJson: { type: 'string', description: 'Optional DKD JSON for the document' },
        },
        required: ['message', 'documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin'],
      moduleId: 'ai-agent-loop',
      version: '0.1.0',
      handler: async (input) => {
        const message = input.message as string;
        const documentId = input.documentId as string;
        const dkdJson = (input.dkdJson as string) ?? null;
        const callerRole: UserRole = 'Engineer';

        // Get or create session for this document
        let sessionId = activeSessions.get(documentId);
        if (!sessionId || !loop.getSession(sessionId) || loop.getSession(sessionId)?.status === 'closed') {
          const session = loop.createSession({
            documentId,
            userRole: callerRole,
          });
          sessionId = session.sessionId;
          activeSessions.set(documentId, sessionId);
        }

        // Build available tools for the system prompt
        const allTools = deps.mcpServer.getAvailableTools(callerRole);
        const toolNames = allTools.map((t) => t.name);
        const claudeTools = formatToolsForClaude(
          allTools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        );

        const systemPrompt = buildSystemPrompt({
          documentId,
          userRole: callerRole,
          availableTools: toolNames,
          dkdJson,
        });

        const result = await loop.chat(sessionId, message, {
          claudeClient,
          toolExecutor: createToolExecutor(callerRole),
          systemPrompt,
          tools: claudeTools,
        });

        return result;
      },
    },
    {
      name: 'agent.get_history',
      description: 'Get the conversation history for a document\'s active agent session.',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string', description: 'Document ID' },
        },
        required: ['documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin'],
      moduleId: 'ai-agent-loop',
      version: '0.1.0',
      handler: async (input) => {
        const documentId = input.documentId as string;
        const sessionId = activeSessions.get(documentId);
        if (!sessionId) {
          return { documentId, messages: [], hasSession: false };
        }
        const session = loop.getSession(sessionId);
        if (!session) {
          return { documentId, messages: [], hasSession: false };
        }
        return {
          documentId,
          sessionId,
          status: session.status,
          messages: loop.getHistory(sessionId),
          hasSession: true,
        };
      },
    },
  ];
}
