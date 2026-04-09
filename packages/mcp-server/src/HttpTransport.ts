/**
 * MCP HTTP Transport — Doc 02 §6.2, Doc 03 §1.1
 *
 * Express.js HTTP transport for the MCP Server.
 * Exposes tool listing and execution via REST endpoints.
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import { MCPServer } from './MCPServer';
import type { UserRole } from '@mcp-cad/shared-types';

export interface HttpTransportConfig {
  port: number;
  mcpServer: MCPServer;
}

export function createHttpTransport(config: HttpTransportConfig) {
  const { mcpServer } = config;
  const app = express();

  app.use(cors());
  app.use(express.json());

  // Health check
  app.get('/health', async (_req: Request, res: Response) => {
    const health = await mcpServer.health();
    res.json(health);
  });

  // List available tools — Doc 03 §2
  app.get('/mcp/tools/list', (req: Request, res: Response) => {
    const role = (req.query.role as UserRole) || 'Designer';
    const tools = mcpServer.getAvailableTools(role);
    const toolList = tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      requiredRole: t.requiredRole,
      moduleId: t.moduleId,
    }));
    res.json({ tools: toolList });
  });

  // Call a tool — Doc 05 §1.1 step 3
  app.post('/mcp/tools/call', async (req: Request, res: Response) => {
    const { tool, input, callerType, callerRole, documentId } = req.body;

    if (!tool || !input) {
      res.status(400).json({ error: 'Missing "tool" or "input" in request body' });
      return;
    }

    try {
      const result = await mcpServer.callTool(
        tool,
        input,
        callerType || 'human',
        callerRole || 'Designer',
        documentId,
      );
      res.json({ result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status = message.includes('not registered')
        ? 404
        : message.includes('not authorized')
          ? 403
          : 500;
      res.status(status).json({ error: message });
    }
  });

  // Audit log
  app.get('/mcp/audit', (_req: Request, res: Response) => {
    res.json({ log: mcpServer.getAuditLog() });
  });

  return app;
}
