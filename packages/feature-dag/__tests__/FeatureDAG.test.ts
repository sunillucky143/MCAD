import { FeatureDAG } from '../src/FeatureDAG';
import { EventBus } from '@mcp-cad/event-bus';

describe('FeatureDAG', () => {
  let dag: FeatureDAG;
  let bus: EventBus;

  beforeEach(async () => {
    dag = new FeatureDAG();
    bus = new EventBus();
    await dag.initialize({ eventBus: bus });
  });

  afterEach(async () => {
    await dag.shutdown();
  });

  // M0.3.2 — FeatureNode data structure
  describe('FeatureNode creation', () => {
    it('should create a node with correct fields', () => {
      const node = dag.addFeature('Extrude', { depth: 20 });
      expect(node.id).toBeDefined();
      expect(node.type).toBe('Extrude');
      expect(node.params.depth).toBe(20);
      expect(node.suppressed).toBe(false);
      expect(node.createdBy).toBe('human');
      expect(node.parentIds).toEqual([]);
      expect(node.childIds).toEqual([]);
    });

    it('should support AI-created features', () => {
      const node = dag.addFeature('Fillet', { radius: 5 }, [], 'ai');
      expect(node.createdBy).toBe('ai');
    });
  });

  // M0.3.3 — DAG add/remove
  describe('DAG add/remove', () => {
    it('should add features and track count', () => {
      dag.addFeature('Extrude', { depth: 10 });
      dag.addFeature('Fillet', { radius: 2 });
      expect(dag.size()).toBe(2);
    });

    it('should link parent-child relationships', () => {
      const parent = dag.addFeature('Extrude', { depth: 10 });
      const child = dag.addFeature('Fillet', { radius: 2 }, [parent.id]);
      expect(child.parentIds).toContain(parent.id);
      expect(dag.getFeature(parent.id).childIds).toContain(child.id);
    });

    it('should throw when adding with nonexistent parent', () => {
      expect(() => dag.addFeature('Fillet', { radius: 2 }, ['fake-id'])).toThrow(
        'does not exist',
      );
    });

    it('should remove feature and orphan children', () => {
      const a = dag.addFeature('Extrude', { depth: 10 });
      const b = dag.addFeature('Fillet', { radius: 2 }, [a.id]);
      const c = dag.addFeature('Chamfer', { distance: 1 }, [b.id]);

      const orphaned = dag.removeFeature(b.id);
      expect(orphaned).toContain(c.id);
      expect(dag.size()).toBe(2);
      // c should no longer reference b as parent
      expect(dag.getFeature(c.id).parentIds).not.toContain(b.id);
    });
  });

  // M0.3.4 — Topological sort
  describe('topological sort', () => {
    it('should return features in dependency order', () => {
      const a = dag.addFeature('Extrude', { depth: 10 });
      const b = dag.addFeature('Fillet', { radius: 2 }, [a.id]);
      const c = dag.addFeature('Chamfer', { distance: 1 }, [b.id]);

      const order = dag.topologicalOrder();
      expect(order.indexOf(a.id)).toBeLessThan(order.indexOf(b.id));
      expect(order.indexOf(b.id)).toBeLessThan(order.indexOf(c.id));
    });

    it('should list features in topological order', () => {
      const a = dag.addFeature('Extrude', { depth: 10 });
      const b = dag.addFeature('Fillet', { radius: 2 }, [a.id]);
      const list = dag.listFeatures();
      expect(list[0].id).toBe(a.id);
      expect(list[1].id).toBe(b.id);
    });
  });

  // M0.3.5 — Rollback
  describe('rollback', () => {
    it('should rollback to before a feature, removing it and later features', () => {
      const a = dag.addFeature('Extrude', { depth: 10 });
      const b = dag.addFeature('Fillet', { radius: 2 }, [a.id]);
      const c = dag.addFeature('Chamfer', { distance: 1 }, [b.id]);

      const result = dag.rollback(b.id);
      expect(result.success).toBe(true);
      expect(dag.size()).toBe(1);
      expect(() => dag.getFeature(b.id)).toThrow();
      expect(() => dag.getFeature(c.id)).toThrow();
      expect(dag.getFeature(a.id)).toBeDefined();
    });

    it('should support undo after rollback', () => {
      const a = dag.addFeature('Extrude', { depth: 10 });
      dag.addFeature('Fillet', { radius: 2 }, [a.id]);
      expect(dag.size()).toBe(2);

      dag.rollback(a.id);
      expect(dag.size()).toBe(0);

      dag.undo();
      expect(dag.size()).toBe(2);
    });
  });

  // M0.3.6 — Modify and events
  describe('modify feature', () => {
    it('should modify a parameter and track change history', () => {
      const node = dag.addFeature('Extrude', { depth: 10 });
      const result = dag.modifyFeature(node.id, 'depth', 25);
      expect(result.success).toBe(true);
      expect(dag.getFeature(node.id).params.depth).toBe(25);
      expect(dag.getFeature(node.id).changeHistory).toHaveLength(1);
    });

    it('should return downstream affected features', () => {
      const a = dag.addFeature('Extrude', { depth: 10 });
      const b = dag.addFeature('Fillet', { radius: 2 }, [a.id]);
      const result = dag.modifyFeature(a.id, 'depth', 30);
      expect(result.affectedFeatureIds).toContain(a.id);
      expect(result.affectedFeatureIds).toContain(b.id);
    });

    it('should publish event on modify', () => {
      const received: unknown[] = [];
      bus.subscribe('feature.modified', (payload) => received.push(payload));
      const node = dag.addFeature('Extrude', { depth: 10 });
      dag.modifyFeature(node.id, 'depth', 30);
      expect(received).toHaveLength(1);
    });
  });

  describe('suppress', () => {
    it('should suppress and unsuppress a feature', () => {
      const node = dag.addFeature('Extrude', { depth: 10 });
      dag.suppressFeature(node.id, true);
      expect(dag.getFeature(node.id).suppressed).toBe(true);
      dag.suppressFeature(node.id, false);
      expect(dag.getFeature(node.id).suppressed).toBe(false);
    });
  });

  describe('event publishing', () => {
    it('should publish feature.added on addFeature', () => {
      const received: unknown[] = [];
      bus.subscribe('feature.added', (payload) => received.push(payload));
      dag.addFeature('Extrude', { depth: 10 });
      expect(received).toHaveLength(1);
    });
  });
});
