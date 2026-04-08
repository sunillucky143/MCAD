/**
 * MCP Server types — Doc 01 Section 6.1, Doc 03
 */

export type UserRole = 'Viewer' | 'Designer' | 'Engineer' | 'Admin' | 'AIAgent';

export interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  requiresDKD: boolean;
  requiredRole: UserRole[];
  moduleId: string;
  version: string;
  handler: (input: Record<string, unknown>) => Promise<unknown>;
}

export interface MCPToolCallRecord {
  id: string;
  documentId: string;
  toolName: string;
  params: Record<string, unknown>;
  callerType: 'human' | 'ai';
  result: unknown;
  timestamp: string;
}

export interface IMCPServer {
  registerTool(tool: MCPToolDefinition): void;
  getAvailableTools(role: UserRole): MCPToolDefinition[];
  callTool(name: string, input: Record<string, unknown>): Promise<unknown>;
}
