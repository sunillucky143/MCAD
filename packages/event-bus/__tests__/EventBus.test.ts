import { EventBus } from '../src/EventBus';
import { FeatureNode } from '@mcp-cad/shared-types';

describe('EventBus', () => {
  let bus: EventBus;

  beforeEach(() => {
    bus = new EventBus();
  });

  it('should deliver published events to subscribers', () => {
    const received: unknown[] = [];
    bus.subscribe('feature.added', (payload) => {
      received.push(payload);
    });

    const node: FeatureNode = {
      id: 'f1',
      type: 'Extrude',
      params: { depth: 20 },
      parentIds: [],
      childIds: [],
      suppressed: false,
      createdBy: 'human',
      createdAt: new Date().toISOString(),
      changeHistory: [],
    };

    bus.publish('feature.added', { node });
    expect(received).toHaveLength(1);
    expect((received[0] as { node: FeatureNode }).node.id).toBe('f1');
  });

  it('should support multiple subscribers for the same event', () => {
    let count = 0;
    bus.subscribe('geometry.rebuilt', () => { count++; });
    bus.subscribe('geometry.rebuilt', () => { count++; });

    bus.publish('geometry.rebuilt', {
      affectedShapeIds: ['s1'],
      result: { success: true, affectedFeatureIds: [], errors: [], durationMs: 10 },
    });

    expect(count).toBe(2);
  });

  it('should not deliver events after unsubscribe', () => {
    let count = 0;
    const handler = () => { count++; };
    bus.subscribe('dkd.completed', handler);
    bus.publish('dkd.completed', { documentId: 'd1', confidence: 0.9 });
    expect(count).toBe(1);

    bus.unsubscribe('dkd.completed', handler);
    bus.publish('dkd.completed', { documentId: 'd2', confidence: 0.8 });
    expect(count).toBe(1);
  });

  it('should not throw when publishing with no subscribers', () => {
    expect(() => {
      bus.publish('sim.completed', { jobId: 'j1', resultUrl: '/results/j1' });
    }).not.toThrow();
  });

  it('should isolate handler errors', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation();
    let secondCalled = false;

    bus.subscribe('dkd.completed', () => { throw new Error('boom'); });
    bus.subscribe('dkd.completed', () => { secondCalled = true; });

    bus.publish('dkd.completed', { documentId: 'd1', confidence: 0.5 });

    expect(secondCalled).toBe(true);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('should report correct listener count', () => {
    expect(bus.listenerCount('feature.added')).toBe(0);
    const h = () => {};
    bus.subscribe('feature.added', h);
    expect(bus.listenerCount('feature.added')).toBe(1);
    bus.unsubscribe('feature.added', h);
    expect(bus.listenerCount('feature.added')).toBe(0);
  });

  it('should clear all handlers', () => {
    bus.subscribe('feature.added', () => {});
    bus.subscribe('geometry.rebuilt', () => {});
    bus.clear();
    expect(bus.listenerCount('feature.added')).toBe(0);
    expect(bus.listenerCount('geometry.rebuilt')).toBe(0);
  });
});
