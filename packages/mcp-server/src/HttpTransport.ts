/**
 * MCP HTTP Transport — Doc 02 §6.2, MSEC.1
 *
 * Two transport layers sharing the same business logic:
 * - /api/*  — REST API for human frontend (JWT auth + CSRF)
 * - /mcp/*  — MCP protocol for AI agents (API key auth)
 *
 * Role is ALWAYS extracted from auth token, never from request body.
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { MCPServer } from './MCPServer';
import { AuthService } from '@mcp-cad/auth-service';
import type { UserRole } from '@mcp-cad/shared-types';

export interface HttpTransportConfig {
  port: number;
  mcpServer: MCPServer;
  authService: AuthService;
}

interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    email: string;
    role: UserRole;
    callerType: 'human' | 'ai';
  };
  csrfToken?: string;
}

const API_KEYS = new Map<string, { name: string; role: UserRole }>([
  ['mcad-ai-agent-key-dev', { name: 'AI Agent (dev)', role: 'AIAgent' }],
]);

const csrfTokens = new Set<string>();

export function createHttpTransport(config: HttpTransportConfig) {
  const { mcpServer, authService } = config;
  const app = express();

  app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174'],
    credentials: true,
  }));
  app.use(express.json());

  // ── Health ───────────────────────────────────────────────────

  app.get('/health', async (_req: Request, res: Response) => {
    const health = await mcpServer.health();
    res.json(health);
  });

  // ── Auth endpoints (public) ─────────────────────────────────

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'email and password required' });
      return;
    }
    try {
      const result = authService.login(email, password);
      res.json(result);
    } catch {
      res.status(401).json({ error: 'Invalid credentials' });
    }
  });

  app.get('/api/auth/csrf', (_req: Request, res: Response) => {
    const token = crypto.randomBytes(32).toString('hex');
    csrfTokens.add(token);
    if (csrfTokens.size > 10000) {
      const first = csrfTokens.values().next().value;
      if (first) csrfTokens.delete(first);
    }
    res.json({ csrfToken: token });
  });

  // ── JWT auth middleware for /api/* ───────────────────────────

  function jwtAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authorization header with Bearer token required' });
      return;
    }
    const token = authHeader.slice(7);
    try {
      const payload = authService.validateToken(token);
      req.auth = {
        userId: payload.userId,
        email: payload.email,
        role: payload.role,
        callerType: 'human',
      };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  // ── CSRF middleware for /api/* (except GET) ─────────────────

  function csrfCheck(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    if (req.method === 'GET') { next(); return; }
    const token = req.headers['x-csrf-token'] as string;
    if (!token || !csrfTokens.has(token)) {
      res.status(403).json({ error: 'Invalid or missing CSRF token' });
      return;
    }
    csrfTokens.delete(token);
    next();
  }

  // ── API key middleware for /mcp/* ────────────────────────────

  function apiKeyAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const apiKey = req.headers['x-api-key'] as string;
    if (!apiKey) {
      res.status(401).json({ error: 'X-API-Key header required' });
      return;
    }
    const keyEntry = API_KEYS.get(apiKey);
    if (!keyEntry) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }
    req.auth = {
      userId: `apikey-${keyEntry.name}`,
      email: '',
      role: keyEntry.role,
      callerType: 'ai',
    };
    next();
  }

  // ── REST API for humans (/api/*) ────────────────────────────

  app.post('/api/call', jwtAuth, csrfCheck, async (req: AuthenticatedRequest, res: Response) => {
    const { tool, input } = req.body;
    const auth = req.auth!;

    if (!tool || !input) {
      res.status(400).json({ error: 'Missing "tool" or "input" in request body' });
      return;
    }

    try {
      const result = await mcpServer.callTool(
        tool,
        input,
        'human',
        auth.role,
        req.body.documentId,
      );
      res.json({ result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status = message.includes('not registered') ? 404
        : message.includes('not authorized') ? 403
        : 500;
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/tools/list', jwtAuth, (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth!;
    const tools = mcpServer.getAvailableTools(auth.role);
    const toolList = tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      requiredRole: t.requiredRole,
      moduleId: t.moduleId,
    }));
    res.json({ tools: toolList });
  });

  // ── MCP protocol for AI agents (/mcp/*) ─────────────────────

  app.get('/mcp/tools/list', apiKeyAuth, (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth!;
    const tools = mcpServer.getAvailableTools(auth.role);
    const toolList = tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      requiredRole: t.requiredRole,
      moduleId: t.moduleId,
    }));
    res.json({ tools: toolList });
  });

  app.post('/mcp/tools/call', apiKeyAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { tool, input, documentId } = req.body;
    const auth = req.auth!;

    if (!tool || !input) {
      res.status(400).json({ error: 'Missing "tool" or "input" in request body' });
      return;
    }

    try {
      const result = await mcpServer.callTool(
        tool,
        input,
        'ai',
        auth.role,
        documentId,
      );
      res.json({ result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status = message.includes('not registered') ? 404
        : message.includes('not authorized') ? 403
        : 500;
      res.status(status).json({ error: message });
    }
  });

  // ── Audit log (admin only) ──────────────────────────────────

  app.get('/api/audit', jwtAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth!.role !== 'Admin') {
      res.status(403).json({ error: 'Admin role required for audit log' });
      return;
    }
    res.json({ log: mcpServer.getAuditLog() });
  });

  return app;
}
