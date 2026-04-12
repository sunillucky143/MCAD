import { AgentLoop, buildSystemPrompt } from '../src/AgentLoop';
import type { SystemPromptContext } from '../src/types';

describe('AgentLoop — M1.6.1 scaffold', () => {
  let loop: AgentLoop;

  beforeEach(async () => {
    loop = new AgentLoop();
    await loop.initialize({});
  });

  afterEach(async () => {
    await loop.shutdown();
  });

  it('implements IModule', () => {
    expect(loop.id).toBe('ai-agent-loop');
    expect(loop.version).toBe('0.1.0');
    expect(loop.dependencies).toContain('mcp-server');
    expect(loop.dependencies).toContain('comprehension-engine');
  });

  it('reports healthy with zero sessions after init', async () => {
    const h = await loop.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 sessions');
  });

  it('creates a session with idle status', () => {
    const session = loop.createSession({
      documentId: 'doc-1',
      userRole: 'Engineer',
    });
    expect(session.sessionId).toBeDefined();
    expect(session.documentId).toBe('doc-1');
    expect(session.userRole).toBe('Engineer');
    expect(session.status).toBe('idle');
    expect(session.messages).toEqual([]);
  });

  it('retrieves and lists sessions', () => {
    const s1 = loop.createSession({ documentId: 'doc-1', userRole: 'Designer' });
    const s2 = loop.createSession({ documentId: 'doc-2', userRole: 'Engineer' });
    expect(loop.getSession(s1.sessionId)).toBe(s1);
    expect(loop.listSessions()).toHaveLength(2);
    expect(loop.listSessions('doc-1')).toHaveLength(1);
    expect(loop.listSessions('doc-1')[0].sessionId).toBe(s1.sessionId);
    expect(loop.listSessions('doc-999')).toHaveLength(0);
  });

  it('closes a session', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Admin' });
    loop.closeSession(s.sessionId);
    expect(loop.getSession(s.sessionId)?.status).toBe('closed');
  });

  it('clears all sessions on shutdown', async () => {
    loop.createSession({ documentId: 'doc-1', userRole: 'Designer' });
    expect(loop.listSessions()).toHaveLength(1);
    await loop.shutdown();
    expect(loop.listSessions()).toHaveLength(0);
  });

  it('adds user messages and transitions to active', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    const msg = loop.addUserMessage(s.sessionId, 'Add a 20mm extrude');
    expect(msg.role).toBe('user');
    expect(msg.content).toBe('Add a 20mm extrude');
    expect(s.status).toBe('active');
    expect(s.messages).toHaveLength(1);
  });

  it('adds assistant and tool result messages', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Engineer' });
    loop.addUserMessage(s.sessionId, 'Extrude 20mm');
    loop.addAssistantMessage(s.sessionId, 'I\'ll extrude the sketch.', {
      id: 'tu-1',
      name: 'feature.add_extrude',
      input: { depth: 20 },
    });
    loop.addToolResult(s.sessionId, 'tu-1', '{"featureId":"f1","success":true}');
    loop.addAssistantMessage(s.sessionId, 'Done! The extrude was added.');
    expect(s.messages).toHaveLength(4);
    expect(s.messages[1].toolUse?.name).toBe('feature.add_extrude');
    expect(s.messages[2].toolResultFor).toBe('tu-1');
  });

  it('refuses to add messages to a closed session', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Admin' });
    loop.closeSession(s.sessionId);
    expect(() => loop.addUserMessage(s.sessionId, 'hello')).toThrow(/closed/);
  });

  it('throws for unknown session ids', () => {
    expect(() => loop.addUserMessage('bogus', 'hi')).toThrow(/No session/);
    expect(() => loop.addAssistantMessage('bogus', 'hi')).toThrow(/No session/);
    expect(() => loop.addToolResult('bogus', 'tu-1', 'x')).toThrow(/No session/);
    expect(() => loop.getHistory('bogus')).toThrow(/No session/);
  });

  it('returns a copy of history', () => {
    const s = loop.createSession({ documentId: 'doc-1', userRole: 'Designer' });
    loop.addUserMessage(s.sessionId, 'hello');
    const history = loop.getHistory(s.sessionId);
    expect(history).toHaveLength(1);
    // Mutating the returned array should not affect internal state
    history.pop();
    expect(loop.getHistory(s.sessionId)).toHaveLength(1);
  });
});

describe('buildSystemPrompt', () => {
  it('includes all five sections (Doc 02 §7.2)', () => {
    const ctx: SystemPromptContext = {
      documentId: 'doc-1',
      userRole: 'Engineer',
      availableTools: ['geometry.create_box', 'feature.add_extrude'],
      dkdJson: '{"identity":{"inferredPurpose":"bracket"}}',
      recentChanges: ['Added boss feature', 'Filleted edge 3'],
    };
    const prompt = buildSystemPrompt(ctx);
    // 1. Role statement
    expect(prompt).toContain('AI design engineer');
    expect(prompt).toContain('Engineer');
    expect(prompt).toContain('doc-1');
    // 2. Tool list
    expect(prompt).toContain('geometry.create_box');
    expect(prompt).toContain('feature.add_extrude');
    // 3. DKD
    expect(prompt).toContain('bracket');
    // 4. Safety
    expect(prompt).toContain('critical zones');
    expect(prompt).toContain('rollback');
    // 5. Context
    expect(prompt).toContain('Added boss feature');
  });

  it('handles missing DKD gracefully', () => {
    const prompt = buildSystemPrompt({
      documentId: 'doc-2',
      userRole: 'Designer',
      availableTools: [],
      dkdJson: null,
    });
    expect(prompt).toContain('Comprehension has not completed');
    expect(prompt).toContain('No MCP tools');
  });
});
