import { MCPServer } from '../src/MCPServer';
import { AuthService } from '@mcp-cad/auth-service';
import { createHttpTransport } from '../src/HttpTransport';
import { EventBus } from '@mcp-cad/event-bus';
import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import type { Express } from 'express';

let app: Express;
let mcpServer: MCPServer;
let authService: AuthService;
let jwtToken: string;

const echoTool: MCPToolDefinition = {
  name: 'test.echo',
  description: 'Echo input',
  inputSchema: { type: 'object', properties: { msg: { type: 'string' } }, required: ['msg'] },
  requiresDKD: false,
  requiredRole: ['Engineer', 'Admin', 'AIAgent'],
  moduleId: 'test',
  version: '0.1.0',
  handler: async (input) => ({ echo: input.msg }),
};

beforeAll(async () => {
  authService = new AuthService();
  await authService.initialize({});
  authService.addUser({
    id: 'u1', email: 'test@mcad.dev', displayName: 'Test', role: 'Engineer', passwordHash: 'pass123',
  });
  authService.addUser({
    id: 'u2', email: 'viewer@mcad.dev', displayName: 'Viewer', role: 'Viewer', passwordHash: 'view123',
  });

  mcpServer = new MCPServer();
  await mcpServer.initialize({ eventBus: new EventBus() });
  mcpServer.registerTool(echoTool);

  app = createHttpTransport({ port: 3999, mcpServer, authService });

  const tokens = authService.login('test@mcad.dev', 'pass123');
  jwtToken = tokens.token;
});

async function req(method: string, path: string, body?: Record<string, unknown>, headers?: Record<string, string>) {
  const url = `http://localhost:3999${path}`;
  const opts: RequestInit = { method, headers: { 'Content-Type': 'application/json', ...headers } };
  if (body) opts.body = JSON.stringify(body);

  // Use supertest-like approach via the express app directly
  const { default: supertest } = await import('supertest');
  const agent = supertest(app);

  if (method === 'GET') {
    return agent.get(path).set(headers || {});
  }
  return agent.post(path).set(headers || {}).send(body);
}

describe('HttpTransport — MSEC.1 Security', () => {
  // ── /api/* requires JWT ──────────────────────────────────────

  it('rejects /api/call without auth header', async () => {
    const res = await req('POST', '/api/call', { tool: 'test.echo', input: { msg: 'hi' } });
    expect(res.status).toBe(401);
    expect(res.body.error).toContain('Bearer token required');
  });

  it('rejects /api/call with invalid JWT', async () => {
    const res = await req('POST', '/api/call',
      { tool: 'test.echo', input: { msg: 'hi' } },
      { Authorization: 'Bearer invalid.token.here' },
    );
    expect(res.status).toBe(401);
    expect(res.body.error).toContain('Invalid or expired');
  });

  it('rejects /api/call without CSRF token', async () => {
    const res = await req('POST', '/api/call',
      { tool: 'test.echo', input: { msg: 'hi' } },
      { Authorization: `Bearer ${jwtToken}` },
    );
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('CSRF');
  });

  it('accepts /api/call with valid JWT + CSRF', async () => {
    const csrfRes = await req('GET', '/api/auth/csrf');
    const csrfToken = csrfRes.body.csrfToken;

    const res = await req('POST', '/api/call',
      { tool: 'test.echo', input: { msg: 'hello' } },
      { Authorization: `Bearer ${jwtToken}`, 'X-CSRF-Token': csrfToken },
    );
    expect(res.status).toBe(200);
    expect(res.body.result).toEqual({ echo: 'hello' });
  });

  it('extracts role from JWT, ignores request body role', async () => {
    const csrfRes = await req('GET', '/api/auth/csrf');
    const csrfToken = csrfRes.body.csrfToken;

    const viewerTokens = authService.login('viewer@mcad.dev', 'view123');
    const res = await req('POST', '/api/call',
      { tool: 'test.echo', input: { msg: 'hi' }, callerRole: 'Admin' },
      { Authorization: `Bearer ${viewerTokens.token}`, 'X-CSRF-Token': csrfToken },
    );
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('not authorized');
  });

  // ── /mcp/* requires API key ──────────────────────────────────

  it('rejects /mcp/tools/call without API key', async () => {
    const res = await req('POST', '/mcp/tools/call', { tool: 'test.echo', input: { msg: 'hi' } });
    expect(res.status).toBe(401);
    expect(res.body.error).toContain('X-API-Key');
  });

  it('rejects /mcp/tools/call with invalid API key', async () => {
    const res = await req('POST', '/mcp/tools/call',
      { tool: 'test.echo', input: { msg: 'hi' } },
      { 'X-API-Key': 'bad-key' },
    );
    expect(res.status).toBe(401);
    expect(res.body.error).toContain('Invalid API key');
  });

  it('accepts /mcp/tools/call with valid API key', async () => {
    const res = await req('POST', '/mcp/tools/call',
      { tool: 'test.echo', input: { msg: 'agent' } },
      { 'X-API-Key': 'mcad-ai-agent-key-dev' },
    );
    expect(res.status).toBe(200);
    expect(res.body.result).toEqual({ echo: 'agent' });
  });

  // ── Login endpoint ──────────────────────────────────────────

  it('login returns JWT on valid credentials', async () => {
    const res = await req('POST', '/api/auth/login', { email: 'test@mcad.dev', password: 'pass123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });

  it('login rejects invalid credentials', async () => {
    const res = await req('POST', '/api/auth/login', { email: 'test@mcad.dev', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  // ── CSRF token reuse blocked ────────────────────────────────

  it('CSRF token cannot be reused', async () => {
    const csrfRes = await req('GET', '/api/auth/csrf');
    const csrfToken = csrfRes.body.csrfToken;

    const res1 = await req('POST', '/api/call',
      { tool: 'test.echo', input: { msg: '1' } },
      { Authorization: `Bearer ${jwtToken}`, 'X-CSRF-Token': csrfToken },
    );
    expect(res1.status).toBe(200);

    const res2 = await req('POST', '/api/call',
      { tool: 'test.echo', input: { msg: '2' } },
      { Authorization: `Bearer ${jwtToken}`, 'X-CSRF-Token': csrfToken },
    );
    expect(res2.status).toBe(403);
  });

  // ── Audit log requires admin ────────────────────────────────

  it('audit log requires Admin role', async () => {
    const res = await req('GET', '/api/audit', undefined,
      { Authorization: `Bearer ${jwtToken}` },
    );
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('Admin');
  });
});
