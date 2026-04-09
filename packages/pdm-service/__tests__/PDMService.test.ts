import { PDMService } from '../src/PDMService';

describe('PDMService', () => {
  let pdm: PDMService;

  beforeEach(async () => {
    pdm = new PDMService();
    await pdm.initialize({});
  });

  // --- M1.3.1: IModule interface ---
  describe('IModule interface', () => {
    it('should have correct module metadata', () => {
      expect(pdm.id).toBe('pdm-service');
      expect(pdm.version).toBe('0.1.0');
      expect(pdm.dependencies).toContain('feature-dag');
    });

    it('should report healthy status', async () => {
      const health = await pdm.health();
      expect(health.status).toBe('healthy');
      expect(health.message).toContain('0 documents');
    });

    it('should shutdown cleanly', async () => {
      pdm.commit('doc-1', 'Initial', { features: {} });
      await pdm.shutdown();
      expect(pdm.documentCount()).toBe(0);
    });
  });

  // --- M1.3.2: Revision commit ---
  describe('commit', () => {
    it('should create a revision record', () => {
      const rev = pdm.commit('doc-1', 'Initial design', {
        features: { f1: { type: 'Box', params: { w: 10, h: 10, d: 10 } } },
      });
      expect(rev.documentId).toBe('doc-1');
      expect(rev.changeDescription).toBe('Initial design');
      expect(rev.commitSha).toHaveLength(40);
      expect(rev.status).toBe('WIP');
      expect(rev.revisionLabel).toBe('Rev A');
      expect(rev.createdAt).toBeTruthy();
    });

    it('should auto-increment revision labels', () => {
      const r1 = pdm.commit('doc-1', 'v1', { features: {} });
      const r2 = pdm.commit('doc-1', 'v2', { features: {} });
      expect(r1.revisionLabel).toBe('Rev A');
      expect(r2.revisionLabel).toBe('Rev B');
    });

    it('should accept custom revision label', () => {
      const rev = pdm.commit('doc-1', 'Release', { features: {} }, {
        revisionLabel: 'v1.0.0',
      });
      expect(rev.revisionLabel).toBe('v1.0.0');
    });

    it('should store author info', () => {
      const rev = pdm.commit('doc-1', 'AI generated', { features: {} }, {
        authorId: 'claude-agent',
        authorType: 'ai',
      });
      expect(rev.authorId).toBe('claude-agent');
      expect(rev.authorType).toBe('ai');
    });

    it('should store snapshot', () => {
      const snapshot = { features: { f1: { type: 'Box' } } };
      pdm.commit('doc-1', 'test', snapshot);
      expect(pdm.revisionCount('doc-1')).toBe(1);
    });
  });

  // --- M1.3.3: History + checkout ---
  describe('getHistory', () => {
    it('should return revisions in reverse chronological order', () => {
      pdm.commit('doc-1', 'First', { features: {} });
      pdm.commit('doc-1', 'Second', { features: {} });
      pdm.commit('doc-1', 'Third', { features: {} });

      const history = pdm.getHistory('doc-1');
      expect(history.length).toBe(3);
      expect(history[0].changeDescription).toBe('Third');
      expect(history[2].changeDescription).toBe('First');
    });

    it('should respect limit', () => {
      pdm.commit('doc-1', 'v1', { features: {} });
      pdm.commit('doc-1', 'v2', { features: {} });
      pdm.commit('doc-1', 'v3', { features: {} });

      const history = pdm.getHistory('doc-1', 2);
      expect(history.length).toBe(2);
    });

    it('should return empty array for unknown document', () => {
      expect(pdm.getHistory('unknown')).toEqual([]);
    });
  });

  describe('checkout', () => {
    it('should restore historical snapshot', () => {
      const snap1 = { features: { f1: { type: 'Box', params: { w: 10 } } } };
      const snap2 = { features: { f1: { type: 'Box', params: { w: 20 } }, f2: { type: 'Hole' } } };

      const r1 = pdm.commit('doc-1', 'Initial', snap1);
      pdm.commit('doc-1', 'Added hole', snap2);

      const restored = pdm.checkout('doc-1', r1.id);
      expect(restored).toEqual(snap1);
    });

    it('should throw for unknown document', () => {
      expect(() => pdm.checkout('nope', 'any')).toThrow('not found');
    });

    it('should throw for unknown revision', () => {
      pdm.commit('doc-1', 'test', { features: {} });
      expect(() => pdm.checkout('doc-1', 'nope')).toThrow('not found');
    });
  });

  // --- M1.3.4: Diff ---
  describe('diff', () => {
    it('should detect added features', () => {
      const r1 = pdm.commit('doc-1', 'v1', { features: { f1: { type: 'Box' } } });
      const r2 = pdm.commit('doc-1', 'v2', { features: { f1: { type: 'Box' }, f2: { type: 'Hole' } } });

      const report = pdm.diff('doc-1', r1.id, r2.id);
      expect(report.changes.length).toBe(1);
      expect(report.changes[0].type).toBe('added');
      expect(report.changes[0].featureId).toBe('f2');
    });

    it('should detect removed features', () => {
      const r1 = pdm.commit('doc-1', 'v1', { features: { f1: { type: 'Box' }, f2: { type: 'Hole' } } });
      const r2 = pdm.commit('doc-1', 'v2', { features: { f1: { type: 'Box' } } });

      const report = pdm.diff('doc-1', r1.id, r2.id);
      expect(report.changes.length).toBe(1);
      expect(report.changes[0].type).toBe('removed');
      expect(report.changes[0].featureId).toBe('f2');
    });

    it('should detect modified features', () => {
      const r1 = pdm.commit('doc-1', 'v1', { features: { f1: { type: 'Box', w: 10 } } });
      const r2 = pdm.commit('doc-1', 'v2', { features: { f1: { type: 'Box', w: 20 } } });

      const report = pdm.diff('doc-1', r1.id, r2.id);
      expect(report.changes.length).toBe(1);
      expect(report.changes[0].type).toBe('modified');
      expect(report.changes[0].before).toEqual({ type: 'Box', w: 10 });
      expect(report.changes[0].after).toEqual({ type: 'Box', w: 20 });
    });

    it('should detect no changes for identical revisions', () => {
      const snap = { features: { f1: { type: 'Box' } } };
      const r1 = pdm.commit('doc-1', 'v1', snap);
      const r2 = pdm.commit('doc-1', 'v2', snap);

      const report = pdm.diff('doc-1', r1.id, r2.id);
      expect(report.changes.length).toBe(0);
    });
  });

  // --- Status management ---
  describe('status management', () => {
    it('should update revision status', () => {
      const rev = pdm.commit('doc-1', 'design', { features: {} });
      pdm.setStatus('doc-1', rev.id, 'Released');

      const history = pdm.getHistory('doc-1');
      expect(history[0].status).toBe('Released');
      expect(history[0].releasedAt).toBeTruthy();
    });
  });
});
