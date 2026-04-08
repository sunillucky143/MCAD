/**
 * MCP Server — Doc 01 Section 6, Doc 02 Section 6
 *
 * Implements the MCP protocol server. Manages tool registration,
 * middleware chain, and tool execution.
 */

import {
  MCPToolDefinition,
  MCPToolCallRecord,
  UserRole,
  IModule,
  ModuleConfig,
  HealthStatus,
  IMCPServer,
} from '@mcp-cad/shared-types';
import { EventBus } from '@mcp-cad/event-bus';
import { ToolRegistry } from './ToolRegistry';

export type Middleware = (
  ctx: ToolCallContext,
  next: () => Promise<unknown>,
) => Promise<unknown>;

export interface ToolCallContext {
  toolName: string;
  input: Record<string, unknown>;
  callerType: 'human' | 'ai';
  callerRole: UserRole;
  documentId?: string;
  timestamp: string;
  result?: unknown;
  error?: string;
}

export class MCPServer implements IModule, IMCPServer {
  readonly id = 'mcp-server';
  readonly version = '0.1.0';
  readonly dependencies = ['event-bus'];

  private registry = new ToolRegistry();
  private middlewares: Middleware[] = [];
  private auditLog: MCPToolCallRecord[] = [];
  private eventBus: EventBus | null = null;

  async initialize(config: ModuleConfig): Promise<void> {
    if (config.eventBus) {
      this.eventBus = config.eventBus as EventBus;
    }
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.registry.size()} tools registered`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.auditLog = [];
  }

  // --- Tool Registration (Doc 02 §6.3) ---

  registerTool(tool: MCPToolDefinition): void {
    this.registry.register(tool);
  }

  getAvailableTools(role: UserRole): MCPToolDefinition[] {
    return this.registry.getAvailableTools(role);
  }

  listToolNames(): string[] {
    return this.registry.listToolNames();
  }

  hasTool(name: string): boolean {
    return this.registry.has(name);
  }

  // --- Middleware (Doc 01 §6.2) ---

  use(middleware: Middleware): void {
    this.middlewares.push(middleware);
  }

  // --- Tool Execution ---

  async callTool(
    name: string,
    input: Record<string, unknown>,
    callerType: 'human' | 'ai' = 'human',
    callerRole: UserRole = 'Designer',
    documentId?: string,
  ): Promise<unknown> {
    const tool = this.registry.get(name);
    if (!tool) {
      throw new Error(`Tool "${name}" is not registered`);
    }

    // Check role
    if (!tool.requiredRole.includes(callerRole)) {
      throw new Error(
        `Role "${callerRole}" is not authorized for tool "${name}"`,
      );
    }

    const ctx: ToolCallContext = {
      toolName: name,
      input,
      callerType,
      callerRole,
      documentId,
      timestamp: new Date().toISOString(),
    };

    // Build middleware chain
    const chain = this.buildChain(ctx, tool);
    const result = await chain();

    // Audit log
    const record: MCPToolCallRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      documentId: documentId ?? '',
      toolName: name,
      params: input,
      callerType,
      result: ctx.result ?? result,
      timestamp: ctx.timestamp,
    };
    this.auditLog.push(record);

    // Publish event
    this.eventBus?.publish('mcp.tool_called', {
      toolName: name,
      callerType,
      summary: `${callerType} called ${name}`,
    });

    return ctx.result ?? result;
  }

  private buildChain(
    ctx: ToolCallContext,
    tool: MCPToolDefinition,
  ): () => Promise<unknown> {
    let idx = 0;
    const middlewares = this.middlewares;

    const next = async (): Promise<unknown> => {
      if (idx < middlewares.length) {
        const mw = middlewares[idx++];
        return mw(ctx, next);
      }
      // End of chain — call the actual tool handler
      const result = await tool.handler(ctx.input);
      ctx.result = result;
      return result;
    };

    return next;
  }

  // --- Audit ---

  getAuditLog(): MCPToolCallRecord[] {
    return [...this.auditLog];
  }

  toolCount(): number {
    return this.registry.size();
  }
}
