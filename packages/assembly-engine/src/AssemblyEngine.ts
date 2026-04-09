/**
 * Assembly Engine — Doc 02 §5
 *
 * Manages component placement, mate relationships, interference checking,
 * and bill of materials extraction.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  AssemblyComponent, Mate, MateType, Vec3,
  InterferenceReport, InterferenceResult,
  BOMStructure, BOMEntry, AssemblyTree,
} from './types';

let idCounter = 0;
function nextId(prefix: string): string {
  return `${prefix}-${++idCounter}`;
}

export class AssemblyEngine implements IModule {
  readonly id = 'assembly-engine';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private components = new Map<string, AssemblyComponent>();
  private mates = new Map<string, Mate>();
  private assemblyName = 'Untitled Assembly';

  async initialize(_config: ModuleConfig): Promise<void> {
    this.components.clear();
    this.mates.clear();
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.components.size} components, ${this.mates.size} mates`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.components.clear();
    this.mates.clear();
  }

  // --- Component Management (Doc 03 §2.3) ---

  addComponent(
    partDocId: string,
    name: string,
    position: Vec3 = { x: 0, y: 0, z: 0 },
    rotation: Vec3 = { x: 0, y: 0, z: 0 },
    shapeHandle?: string,
  ): string {
    const id = nextId('comp');
    this.components.set(id, { id, partDocId, name, position, rotation, shapeHandle });
    return id;
  }

  removeComponent(componentId: string): void {
    if (!this.components.has(componentId)) {
      throw new Error(`Component '${componentId}' not found`);
    }
    // Check for dependent mates
    const dependentMates = [...this.mates.values()].filter(
      m => m.comp1Id === componentId || m.comp2Id === componentId,
    );
    // Remove dependent mates automatically
    for (const mate of dependentMates) {
      this.mates.delete(mate.id);
    }
    this.components.delete(componentId);
  }

  getComponent(componentId: string): AssemblyComponent {
    const comp = this.components.get(componentId);
    if (!comp) throw new Error(`Component '${componentId}' not found`);
    return { ...comp };
  }

  moveComponent(componentId: string, position: Vec3, rotation: Vec3): void {
    const comp = this.components.get(componentId);
    if (!comp) throw new Error(`Component '${componentId}' not found`);
    // Check if component has mates — constrained components cannot be freely moved
    const hasMates = [...this.mates.values()].some(
      m => m.comp1Id === componentId || m.comp2Id === componentId,
    );
    if (hasMates) {
      throw new Error(`Component '${componentId}' is constrained by mates — remove mates first`);
    }
    comp.position = position;
    comp.rotation = rotation;
  }

  componentCount(): number {
    return this.components.size;
  }

  // --- Mate Constraints (Doc 02 §5.2, Doc 03 §2.3) ---

  addMate(
    type: MateType,
    comp1Id: string,
    entity1Id: string,
    comp2Id: string,
    entity2Id: string,
    offset?: number,
  ): string {
    if (!this.components.has(comp1Id)) {
      throw new Error(`Component '${comp1Id}' not found`);
    }
    if (!this.components.has(comp2Id)) {
      throw new Error(`Component '${comp2Id}' not found`);
    }
    if (comp1Id === comp2Id) {
      throw new Error('Cannot mate a component to itself');
    }

    const id = nextId('mate');
    this.mates.set(id, { id, type, comp1Id, entity1Id, comp2Id, entity2Id, offset });

    // Apply coincident mate: move comp2 to comp1's position (simplified)
    if (type === 'coincident') {
      const comp1 = this.components.get(comp1Id)!;
      const comp2 = this.components.get(comp2Id)!;
      comp2.position = { ...comp1.position };
      if (offset) {
        // Apply offset along Z (simplified — real implementation uses face normals)
        comp2.position.z += offset;
      }
    } else if (type === 'distance') {
      const comp1 = this.components.get(comp1Id)!;
      const comp2 = this.components.get(comp2Id)!;
      const dist = offset ?? 0;
      // Place comp2 at distance along X from comp1 (simplified)
      comp2.position = { x: comp1.position.x + dist, y: comp1.position.y, z: comp1.position.z };
    }

    return id;
  }

  removeMate(mateId: string): void {
    if (!this.mates.has(mateId)) {
      throw new Error(`Mate '${mateId}' not found`);
    }
    this.mates.delete(mateId);
  }

  mateCount(): number {
    return this.mates.size;
  }

  // --- Interference Check (Doc 03 §2.3) ---

  checkInterference(tolerance: number = 0.01): InterferenceReport {
    const pairs: InterferenceResult[] = [];
    const compList = [...this.components.values()];

    for (let i = 0; i < compList.length; i++) {
      for (let j = i + 1; j < compList.length; j++) {
        const a = compList[i];
        const b = compList[j];
        // Simplified check: components at same position with tolerance
        const dx = a.position.x - b.position.x;
        const dy = a.position.y - b.position.y;
        const dz = a.position.z - b.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        if (dist < tolerance) {
          pairs.push({
            component1: a.id,
            component2: b.id,
            overlapVolume: tolerance - dist,
          });
        }
      }
    }

    return {
      hasInterference: pairs.length > 0,
      pairs,
    };
  }

  // --- BOM (Doc 03 §2.3) ---

  getBOM(type: 'flat' | 'multilevel' = 'flat'): BOMStructure {
    const partCounts = new Map<string, { name: string; count: number }>();

    for (const comp of this.components.values()) {
      const existing = partCounts.get(comp.partDocId);
      if (existing) {
        existing.count++;
      } else {
        partCounts.set(comp.partDocId, { name: comp.name, count: 1 });
      }
    }

    const entries: BOMEntry[] = [...partCounts.entries()].map(([partDocId, info]) => ({
      partDocId,
      name: info.name,
      quantity: info.count,
    }));

    return {
      type,
      entries,
      totalComponents: this.components.size,
    };
  }

  // --- Assembly Tree (Doc 03 §2.3) ---

  getTree(): AssemblyTree {
    return {
      id: 'root',
      name: this.assemblyName,
      components: [...this.components.values()].map(c => ({ ...c })),
      mates: [...this.mates.values()].map(m => ({ ...m })),
    };
  }

  setName(name: string): void {
    this.assemblyName = name;
  }
}
