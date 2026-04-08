/**
 * Feature DAG Module — Doc 02 Section 3
 *
 * Manages the ordered parametric feature history as a directed acyclic graph.
 * Supports rollback, reorder, suppress/unsuppress. Owns undo/redo history
 * and parametric propagation logic.
 */

import { v4 as uuid } from 'uuid';
import {
  FeatureNode,
  FeatureType,
  ParametricValue,
  RebuildResult,
  IModule,
  ModuleConfig,
  HealthStatus,
} from '@mcp-cad/shared-types';
import { EventBus } from '@mcp-cad/event-bus';

export interface DAGSnapshot {
  nodes: Map<string, FeatureNode>;
  rootIds: string[];
}

export class FeatureDAG implements IModule {
  readonly id = 'feature-dag';
  readonly version = '0.1.0';
  readonly dependencies = ['event-bus'];

  private nodes: Map<string, FeatureNode> = new Map();
  private rootIds: string[] = [];
  private snapshots: DAGSnapshot[] = [];
  private maxSnapshots = 50;
  private eventBus: EventBus | null = null;

  async initialize(config: ModuleConfig): Promise<void> {
    this.maxSnapshots = (config.maxSnapshots as number) ?? 50;
    if (config.eventBus) {
      this.eventBus = config.eventBus as EventBus;
    }
  }

  async health(): Promise<HealthStatus> {
    return { status: 'healthy', timestamp: new Date().toISOString() };
  }

  async shutdown(): Promise<void> {
    this.nodes.clear();
    this.rootIds = [];
    this.snapshots = [];
  }

  /**
   * Add a new feature node to the DAG.
   */
  addFeature(
    type: FeatureType,
    params: Record<string, ParametricValue>,
    parentIds: string[] = [],
    createdBy: 'human' | 'ai' = 'human',
  ): FeatureNode {
    this.saveSnapshot();

    for (const pid of parentIds) {
      if (!this.nodes.has(pid)) {
        throw new Error(`Parent feature "${pid}" does not exist`);
      }
    }

    const node: FeatureNode = {
      id: uuid(),
      type,
      params,
      parentIds: [...parentIds],
      childIds: [],
      suppressed: false,
      createdBy,
      createdAt: new Date().toISOString(),
      changeHistory: [],
    };

    this.nodes.set(node.id, node);

    // Link to parents
    for (const pid of parentIds) {
      const parent = this.nodes.get(pid)!;
      parent.childIds.push(node.id);
    }

    // If no parents, it's a root
    if (parentIds.length === 0) {
      this.rootIds.push(node.id);
    }

    this.eventBus?.publish('feature.added', { node });

    return node;
  }

  /**
   * Get a feature node by ID.
   */
  getFeature(id: string): FeatureNode {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`Feature "${id}" not found`);
    return node;
  }

  /**
   * List all features in topological order.
   */
  listFeatures(): FeatureNode[] {
    return this.topologicalOrder().map((id) => this.nodes.get(id)!);
  }

  /**
   * Modify a parameter on a feature.
   */
  modifyFeature(
    id: string,
    paramName: string,
    value: ParametricValue,
  ): RebuildResult {
    this.saveSnapshot();

    const node = this.getFeature(id);
    const previousParams = { ...node.params };
    node.params[paramName] = value;
    node.changeHistory.push({
      timestamp: new Date().toISOString(),
      author: 'human',
      description: `Changed ${paramName} to ${value}`,
      previousParams,
    });

    const affected = this.getDownstream(id);
    affected.unshift(id);

    this.eventBus?.publish('feature.modified', {
      featureId: id,
      params: { [paramName]: value },
    });

    return {
      success: true,
      affectedFeatureIds: affected,
      errors: [],
      durationMs: 0,
    };
  }

  /**
   * Suppress or unsuppress a feature.
   */
  suppressFeature(id: string, suppressed: boolean): RebuildResult {
    this.saveSnapshot();
    const node = this.getFeature(id);
    node.suppressed = suppressed;
    const affected = this.getDownstream(id);
    affected.unshift(id);
    return {
      success: true,
      affectedFeatureIds: affected,
      errors: [],
      durationMs: 0,
    };
  }

  /**
   * Remove a feature and orphan its children.
   */
  removeFeature(id: string): string[] {
    this.saveSnapshot();
    const node = this.getFeature(id);

    // Remove from parents' childIds
    for (const pid of node.parentIds) {
      const parent = this.nodes.get(pid);
      if (parent) {
        parent.childIds = parent.childIds.filter((c) => c !== id);
      }
    }

    // Orphan children (remove this node from their parentIds)
    const orphaned: string[] = [];
    for (const cid of node.childIds) {
      const child = this.nodes.get(cid);
      if (child) {
        child.parentIds = child.parentIds.filter((p) => p !== id);
        if (child.parentIds.length === 0) {
          this.rootIds.push(cid);
        }
        orphaned.push(cid);
      }
    }

    // Remove from roots if it was one
    this.rootIds = this.rootIds.filter((r) => r !== id);

    this.nodes.delete(id);
    return orphaned;
  }

  /**
   * Rollback to the state before a specific feature was added.
   * Removes that feature and everything added after it.
   */
  rollback(featureId: string): RebuildResult {
    const order = this.topologicalOrder();
    const idx = order.indexOf(featureId);
    if (idx === -1) {
      return { success: false, affectedFeatureIds: [], errors: ['Feature not found'], durationMs: 0 };
    }

    this.saveSnapshot();

    const toRemove = order.slice(idx);
    for (const id of toRemove.reverse()) {
      const node = this.nodes.get(id);
      if (node) {
        for (const pid of node.parentIds) {
          const parent = this.nodes.get(pid);
          if (parent) {
            parent.childIds = parent.childIds.filter((c) => c !== id);
          }
        }
        this.rootIds = this.rootIds.filter((r) => r !== id);
        this.nodes.delete(id);
      }
    }

    return {
      success: true,
      affectedFeatureIds: toRemove,
      errors: [],
      durationMs: 0,
    };
  }

  /**
   * Undo: restore the last snapshot.
   */
  undo(): boolean {
    const snapshot = this.snapshots.pop();
    if (!snapshot) return false;
    this.nodes = snapshot.nodes;
    this.rootIds = snapshot.rootIds;
    return true;
  }

  /**
   * Get all downstream feature IDs (transitive children).
   */
  getDownstream(id: string): string[] {
    const result: string[] = [];
    const visited = new Set<string>();
    const queue = [...(this.nodes.get(id)?.childIds ?? [])];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      result.push(current);
      const node = this.nodes.get(current);
      if (node) queue.push(...node.childIds);
    }
    return result;
  }

  /**
   * Topological sort of all features (respects dependency order).
   */
  topologicalOrder(): string[] {
    const visited = new Set<string>();
    const order: string[] = [];

    const visit = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      const node = this.nodes.get(id);
      if (!node) return;
      for (const pid of node.parentIds) {
        visit(pid);
      }
      order.push(id);
    };

    for (const id of this.nodes.keys()) {
      visit(id);
    }

    return order;
  }

  /**
   * Number of features in the DAG.
   */
  size(): number {
    return this.nodes.size;
  }

  private saveSnapshot(): void {
    const clonedNodes = new Map<string, FeatureNode>();
    for (const [id, node] of this.nodes) {
      clonedNodes.set(id, {
        ...node,
        params: { ...node.params },
        parentIds: [...node.parentIds],
        childIds: [...node.childIds],
        changeHistory: [...node.changeHistory],
      });
    }
    this.snapshots.push({ nodes: clonedNodes, rootIds: [...this.rootIds] });
    if (this.snapshots.length > this.maxSnapshots) {
      this.snapshots.shift();
    }
  }
}
