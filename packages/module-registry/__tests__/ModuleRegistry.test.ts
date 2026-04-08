import { ModuleRegistry } from '../src/ModuleRegistry';
import { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';

function makeMock(id: string, deps: string[] = []): IModule {
  return {
    id,
    version: '1.0.0',
    dependencies: deps,
    initialize: jest.fn().mockResolvedValue(undefined),
    health: jest.fn().mockResolvedValue({
      status: 'healthy',
      timestamp: new Date().toISOString(),
    } as HealthStatus),
    shutdown: jest.fn().mockResolvedValue(undefined),
  };
}

describe('ModuleRegistry', () => {
  let registry: ModuleRegistry;

  beforeEach(() => {
    registry = new ModuleRegistry();
  });

  it('should register and resolve a module', () => {
    const mod = makeMock('geometry-kernel');
    registry.register(mod);
    expect(registry.resolve('geometry-kernel')).toBe(mod);
  });

  it('should throw on duplicate registration', () => {
    registry.register(makeMock('a'));
    expect(() => registry.register(makeMock('a'))).toThrow('already registered');
  });

  it('should throw when resolving unregistered module', () => {
    expect(() => registry.resolve('nope')).toThrow('not registered');
  });

  it('should list all modules', () => {
    registry.register(makeMock('a'));
    registry.register(makeMock('b'));
    expect(registry.list()).toHaveLength(2);
  });

  it('should return dependency order (leaf first)', () => {
    registry.register(makeMock('feature-dag', ['geometry-kernel']));
    registry.register(makeMock('geometry-kernel'));
    const order = registry.dependencyOrder();
    expect(order.indexOf('geometry-kernel')).toBeLessThan(order.indexOf('feature-dag'));
  });

  it('should detect circular dependencies', () => {
    registry.register(makeMock('a', ['b']));
    registry.register(makeMock('b', ['a']));
    expect(() => registry.dependencyOrder()).toThrow('Circular dependency');
  });

  it('should throw if dependency is missing', () => {
    registry.register(makeMock('a', ['missing']));
    expect(() => registry.dependencyOrder()).toThrow('not registered');
  });

  it('should initialize all modules in dependency order', async () => {
    const callOrder: string[] = [];
    const kernel = makeMock('geometry-kernel');
    (kernel.initialize as jest.Mock).mockImplementation(async () => { callOrder.push('geometry-kernel'); });
    const dag = makeMock('feature-dag', ['geometry-kernel']);
    (dag.initialize as jest.Mock).mockImplementation(async () => { callOrder.push('feature-dag'); });

    registry.register(dag);
    registry.register(kernel);
    await registry.initializeAll();

    expect(callOrder).toEqual(['geometry-kernel', 'feature-dag']);
  });

  it('should shutdown in reverse dependency order', async () => {
    const callOrder: string[] = [];
    const kernel = makeMock('geometry-kernel');
    (kernel.shutdown as jest.Mock).mockImplementation(async () => { callOrder.push('geometry-kernel'); });
    const dag = makeMock('feature-dag', ['geometry-kernel']);
    (dag.shutdown as jest.Mock).mockImplementation(async () => { callOrder.push('feature-dag'); });

    registry.register(dag);
    registry.register(kernel);
    await registry.initializeAll();
    await registry.shutdownAll();

    expect(callOrder).toEqual(['feature-dag', 'geometry-kernel']);
  });

  it('should report health for all modules', async () => {
    registry.register(makeMock('a'));
    registry.register(makeMock('b'));
    const results = await registry.healthCheck();
    expect(results.size).toBe(2);
    expect(results.get('a')!.status).toBe('healthy');
  });

  it('should prevent registration after initialization', async () => {
    registry.register(makeMock('a'));
    await registry.initializeAll();
    expect(() => registry.register(makeMock('b'))).toThrow('after initialization');
  });
});
