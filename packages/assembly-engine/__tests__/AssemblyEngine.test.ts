import { AssemblyEngine } from '../src/AssemblyEngine';

describe('AssemblyEngine', () => {
  let engine: AssemblyEngine;

  beforeEach(async () => {
    engine = new AssemblyEngine();
    await engine.initialize({});
  });

  // --- M1.2.1: IModule interface ---
  describe('IModule interface', () => {
    it('should have correct module metadata', () => {
      expect(engine.id).toBe('assembly-engine');
      expect(engine.version).toBe('0.1.0');
      expect(engine.dependencies).toContain('geometry-kernel');
    });

    it('should report healthy status', async () => {
      const health = await engine.health();
      expect(health.status).toBe('healthy');
      expect(health.timestamp).toBeTruthy();
    });

    it('should shutdown cleanly', async () => {
      engine.addComponent('part-1', 'Bolt');
      await engine.shutdown();
      expect(engine.componentCount()).toBe(0);
    });
  });

  // --- M1.2.2: Component add/remove ---
  describe('component management', () => {
    it('should add components', () => {
      const id1 = engine.addComponent('part-1', 'Bolt');
      const id2 = engine.addComponent('part-2', 'Nut');
      const id3 = engine.addComponent('part-3', 'Washer');
      expect(engine.componentCount()).toBe(3);
      expect(id1).toBeTruthy();
      expect(id2).toBeTruthy();
      expect(id3).toBeTruthy();
    });

    it('should add component with position', () => {
      const id = engine.addComponent('part-1', 'Bolt', { x: 10, y: 20, z: 30 });
      const comp = engine.getComponent(id);
      expect(comp.position).toEqual({ x: 10, y: 20, z: 30 });
    });

    it('should remove component', () => {
      const id1 = engine.addComponent('part-1', 'Bolt');
      engine.addComponent('part-2', 'Nut');
      engine.addComponent('part-3', 'Washer');
      engine.removeComponent(id1);
      expect(engine.componentCount()).toBe(2);
    });

    it('should remove dependent mates when removing component', () => {
      const id1 = engine.addComponent('part-1', 'Bolt');
      const id2 = engine.addComponent('part-2', 'Nut');
      engine.addMate('coincident', id1, 'face-0', id2, 'face-0');
      expect(engine.mateCount()).toBe(1);
      engine.removeComponent(id1);
      expect(engine.mateCount()).toBe(0);
    });

    it('should throw on removing non-existent component', () => {
      expect(() => engine.removeComponent('nope')).toThrow("not found");
    });

    it('should move unconstrained component', () => {
      const id = engine.addComponent('part-1', 'Bolt');
      engine.moveComponent(id, { x: 50, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
      const comp = engine.getComponent(id);
      expect(comp.position.x).toBe(50);
    });

    it('should reject move on constrained component', () => {
      const id1 = engine.addComponent('part-1', 'Bolt');
      const id2 = engine.addComponent('part-2', 'Nut');
      engine.addMate('coincident', id1, 'face-0', id2, 'face-0');
      expect(() => engine.moveComponent(id1, { x: 99, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }))
        .toThrow('constrained');
    });
  });

  // --- M1.2.3: Mate constraints ---
  describe('mate constraints', () => {
    it('should add coincident mate and position components', () => {
      const id1 = engine.addComponent('part-1', 'Bolt', { x: 10, y: 0, z: 0 });
      const id2 = engine.addComponent('part-2', 'Nut', { x: 50, y: 50, z: 50 });
      engine.addMate('coincident', id1, 'face-0', id2, 'face-0');
      const comp2 = engine.getComponent(id2);
      expect(comp2.position).toEqual({ x: 10, y: 0, z: 0 });
    });

    it('should add distance mate', () => {
      const id1 = engine.addComponent('part-1', 'Plate', { x: 0, y: 0, z: 0 });
      const id2 = engine.addComponent('part-2', 'Bracket');
      engine.addMate('distance', id1, 'face-0', id2, 'face-0', 25);
      const comp2 = engine.getComponent(id2);
      expect(comp2.position.x).toBe(25);
    });

    it('should reject self-mate', () => {
      const id = engine.addComponent('part-1', 'Bolt');
      expect(() => engine.addMate('coincident', id, 'face-0', id, 'face-1')).toThrow('itself');
    });

    it('should reject mate with missing component', () => {
      const id = engine.addComponent('part-1', 'Bolt');
      expect(() => engine.addMate('coincident', id, 'face-0', 'nope', 'face-0')).toThrow('not found');
    });

    it('should remove mate', () => {
      const id1 = engine.addComponent('part-1', 'Bolt');
      const id2 = engine.addComponent('part-2', 'Nut');
      const mateId = engine.addMate('parallel', id1, 'face-0', id2, 'face-0');
      expect(engine.mateCount()).toBe(1);
      engine.removeMate(mateId);
      expect(engine.mateCount()).toBe(0);
    });
  });

  // --- M1.2.4: Interference check ---
  describe('interference check', () => {
    it('should detect overlapping components', () => {
      engine.addComponent('part-1', 'Bolt', { x: 0, y: 0, z: 0 });
      engine.addComponent('part-2', 'Nut', { x: 0, y: 0, z: 0 });
      const report = engine.checkInterference(1.0);
      expect(report.hasInterference).toBe(true);
      expect(report.pairs.length).toBe(1);
    });

    it('should not detect interference for distant components', () => {
      engine.addComponent('part-1', 'Bolt', { x: 0, y: 0, z: 0 });
      engine.addComponent('part-2', 'Nut', { x: 100, y: 0, z: 0 });
      const report = engine.checkInterference(1.0);
      expect(report.hasInterference).toBe(false);
      expect(report.pairs.length).toBe(0);
    });
  });

  // --- M1.2.5: BOM extraction ---
  describe('BOM extraction', () => {
    it('should generate flat BOM', () => {
      engine.addComponent('bolt-m6', 'M6 Bolt');
      engine.addComponent('bolt-m6', 'M6 Bolt');
      engine.addComponent('nut-m6', 'M6 Nut');
      engine.addComponent('washer-m6', 'M6 Washer');
      engine.addComponent('washer-m6', 'M6 Washer');

      const bom = engine.getBOM('flat');
      expect(bom.type).toBe('flat');
      expect(bom.totalComponents).toBe(5);
      expect(bom.entries.length).toBe(3);

      const bolts = bom.entries.find(e => e.partDocId === 'bolt-m6');
      expect(bolts?.quantity).toBe(2);
      const washers = bom.entries.find(e => e.partDocId === 'washer-m6');
      expect(washers?.quantity).toBe(2);
      const nuts = bom.entries.find(e => e.partDocId === 'nut-m6');
      expect(nuts?.quantity).toBe(1);
    });

    it('should generate multilevel BOM', () => {
      engine.addComponent('bolt-m6', 'M6 Bolt');
      const bom = engine.getBOM('multilevel');
      expect(bom.type).toBe('multilevel');
    });
  });

  // --- Assembly tree ---
  describe('assembly tree', () => {
    it('should return full tree', () => {
      const id1 = engine.addComponent('part-1', 'Bolt');
      const id2 = engine.addComponent('part-2', 'Nut');
      engine.addMate('coincident', id1, 'face-0', id2, 'face-0');

      const tree = engine.getTree();
      expect(tree.components.length).toBe(2);
      expect(tree.mates.length).toBe(1);
    });
  });
});
