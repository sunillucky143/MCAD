import { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';

export class ModuleRegistry {
  private modules: Map<string, IModule> = new Map();
  private configs: Map<string, ModuleConfig> = new Map();
  private initialized = false;

  register(module: IModule, config?: ModuleConfig): void {
    if (this.initialized) {
      throw new Error(`Cannot register module "${module.id}" after initialization`);
    }
    if (this.modules.has(module.id)) {
      throw new Error(`Module "${module.id}" is already registered`);
    }
    this.modules.set(module.id, module);
    this.configs.set(module.id, config ?? {});
  }

  resolve(id: string): IModule {
    const mod = this.modules.get(id);
    if (!mod) {
      throw new Error(`Module "${id}" is not registered`);
    }
    return mod;
  }

  has(id: string): boolean {
    return this.modules.has(id);
  }

  list(): IModule[] {
    return Array.from(this.modules.values());
  }

  /**
   * Returns module IDs in dependency order (leaf modules first).
   * Throws on circular dependencies.
   */
  dependencyOrder(): string[] {
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const order: string[] = [];

    const visit = (id: string) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        throw new Error(`Circular dependency detected involving module "${id}"`);
      }
      visiting.add(id);

      const mod = this.modules.get(id);
      if (!mod) {
        throw new Error(`Dependency "${id}" is not registered`);
      }

      for (const depId of mod.dependencies) {
        visit(depId);
      }

      visiting.delete(id);
      visited.add(id);
      order.push(id);
    };

    for (const id of this.modules.keys()) {
      visit(id);
    }

    return order;
  }

  /**
   * Initialize all modules in dependency order.
   */
  async initializeAll(): Promise<void> {
    const order = this.dependencyOrder();
    for (const id of order) {
      const mod = this.modules.get(id)!;
      const config = this.configs.get(id) ?? {};
      await mod.initialize(config);
    }
    this.initialized = true;
  }

  /**
   * Shutdown all modules in reverse dependency order.
   */
  async shutdownAll(): Promise<void> {
    const order = this.dependencyOrder().reverse();
    for (const id of order) {
      const mod = this.modules.get(id)!;
      await mod.shutdown();
    }
    this.initialized = false;
  }

  async healthCheck(): Promise<Map<string, HealthStatus>> {
    const results = new Map<string, HealthStatus>();
    for (const [id, mod] of this.modules) {
      try {
        results.set(id, await mod.health());
      } catch (err) {
        results.set(id, {
          status: 'failed',
          message: err instanceof Error ? err.message : 'Unknown error',
          timestamp: new Date().toISOString(),
        });
      }
    }
    return results;
  }
}
