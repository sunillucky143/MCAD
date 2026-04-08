import { MCPServer, ToolCallContext } from '../src/MCPServer';
import { EventBus } from '@mcp-cad/event-bus';
import { MCPToolDefinition } from '@mcp-cad/shared-types';

function makeTool(name: string, handler?: (input: Record<string, unknown>) => Promise<unknown>): MCPToolDefinition {
  return {
    name,
    description: `Test tool: ${name}`,
    inputSchema: {},
    requiresDKD: false,
    requiredRole: ['Designer', 'Engineer', 'AIAgent'],
    moduleId: 'test-module',
    version: '1.0.0',
    handler: handler ?? (async (input) => ({ ok: true, ...input })),
  };
}

describe('MCPServer', () => {
  let server: MCPServer;
  let bus: EventBus;

  beforeEach(async () => {
    server = new MCPServer();
    bus = new EventBus();
    await server.initialize({ eventBus: bus });
  });

  // M0.6.2 — Tool Registry
  describe('tool registry', () => {
    it('should register a tool', () => {
      server.registerTool(makeTool('feature.add_extrude'));
      expect(server.hasTool('feature.add_extrude')).toBe(true);
      expect(server.toolCount()).toBe(1);
    });

    it('should list tool names', () => {
      server.registerTool(makeTool('sketch.create'));
      server.registerTool(makeTool('feature.add_extrude'));
      expect(server.listToolNames()).toContain('sketch.create');
      expect(server.listToolNames()).toContain('feature.add_extrude');
    });

    it('should filter tools by role', () => {
      server.registerTool(makeTool('feature.add_extrude'));
      const viewerTool: MCPToolDefinition = {
        ...makeTool('doc.get'),
        requiredRole: ['Viewer', 'Designer'],
      };
      server.registerTool(viewerTool);

      const aiTools = server.getAvailableTools('AIAgent');
      expect(aiTools).toHaveLength(1);
      expect(aiTools[0].name).toBe('feature.add_extrude');

      const designerTools = server.getAvailableTools('Designer');
      expect(designerTools).toHaveLength(2);
    });

    it('should throw on duplicate registration', () => {
      server.registerTool(makeTool('a'));
      expect(() => server.registerTool(makeTool('a'))).toThrow('already registered');
    });
  });

  // M0.6.5 — Auth middleware
  describe('tool execution', () => {
    it('should call tool handler and return result', async () => {
      server.registerTool(makeTool('test.echo', async (input) => ({ echo: input })));
      const result = await server.callTool('test.echo', { msg: 'hello' });
      expect(result).toEqual({ echo: { msg: 'hello' } });
    });

    it('should reject unauthorized role', async () => {
      const tool: MCPToolDefinition = {
        ...makeTool('admin.only'),
        requiredRole: ['Admin'],
      };
      server.registerTool(tool);
      await expect(
        server.callTool('admin.only', {}, 'human', 'Viewer'),
      ).rejects.toThrow('not authorized');
    });

    it('should throw for unregistered tool', async () => {
      await expect(server.callTool('nonexistent', {})).rejects.toThrow('not registered');
    });
  });

  // M0.6.6 — Audit middleware
  describe('audit log', () => {
    it('should log every tool call', async () => {
      server.registerTool(makeTool('test.action'));
      await server.callTool('test.action', { x: 1 }, 'ai', 'AIAgent', 'doc-123');
      const log = server.getAuditLog();
      expect(log).toHaveLength(1);
      expect(log[0].toolName).toBe('test.action');
      expect(log[0].callerType).toBe('ai');
      expect(log[0].documentId).toBe('doc-123');
    });
  });

  // Middleware chain
  describe('middleware', () => {
    it('should execute middleware in order', async () => {
      const order: string[] = [];

      server.use(async (_ctx, next) => {
        order.push('mw1-before');
        const result = await next();
        order.push('mw1-after');
        return result;
      });

      server.use(async (_ctx, next) => {
        order.push('mw2-before');
        const result = await next();
        order.push('mw2-after');
        return result;
      });

      server.registerTool(makeTool('test.mw', async () => {
        order.push('handler');
        return 'done';
      }));

      await server.callTool('test.mw', {});
      expect(order).toEqual(['mw1-before', 'mw2-before', 'handler', 'mw2-after', 'mw1-after']);
    });

    it('should allow middleware to modify context', async () => {
      server.use(async (ctx, next) => {
        ctx.input.injected = true;
        return next();
      });

      server.registerTool(makeTool('test.inject', async (input) => input));
      const result = await server.callTool('test.inject', { original: true }) as Record<string, unknown>;
      expect(result.injected).toBe(true);
    });
  });

  // Event publishing
  describe('events', () => {
    it('should publish mcp.tool_called event', async () => {
      const received: unknown[] = [];
      bus.subscribe('mcp.tool_called', (p) => received.push(p));

      server.registerTool(makeTool('test.event'));
      await server.callTool('test.event', {}, 'ai', 'AIAgent');

      expect(received).toHaveLength(1);
      expect((received[0] as { toolName: string }).toolName).toBe('test.event');
    });
  });
});
