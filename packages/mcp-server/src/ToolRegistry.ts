/**
 * MCP Tool Registry — Doc 01 Section 6.1
 *
 * Manages registration and lookup of MCP tools.
 * Every module registers its tools at startup.
 */

import {
  MCPToolDefinition,
  MCPToolCallRecord,
  UserRole,
} from '@mcp-cad/shared-types';

export class ToolRegistry {
  private tools: Map<string, MCPToolDefinition> = new Map();

  register(tool: MCPToolDefinition): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered`);
    }
    this.tools.set(tool.name, tool);
  }

  unregister(name: string): void {
    this.tools.delete(name);
  }

  get(name: string): MCPToolDefinition | undefined {
    return this.tools.get(name);
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Get all tools available to a given role.
   */
  getAvailableTools(role: UserRole): MCPToolDefinition[] {
    return Array.from(this.tools.values()).filter((t) =>
      t.requiredRole.includes(role),
    );
  }

  /**
   * List all registered tool names.
   */
  listToolNames(): string[] {
    return Array.from(this.tools.keys());
  }

  /**
   * Total number of registered tools.
   */
  size(): number {
    return this.tools.size;
  }
}
