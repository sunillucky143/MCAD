/**
 * Mesh Generator — Doc 02 §9
 *
 * Generates tetrahedral/hex meshes from geometry, computes quality
 * metrics, supports refinement zones, and exports to multiple formats.
 * Uses a mock meshing backend (real impl would call Gmsh).
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  Mesh,
  MeshParams,
  MeshNode,
  MeshElement,
  MeshQualityReport,
  ElementQuality,
  RefinementZone,
  MeshExportFormat,
  ElementType,
} from './types';

let nextMeshId = 1;

export class MeshGenerator implements IModule {
  readonly id = 'mesh-generator';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private meshes = new Map<string, Mesh>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.meshes.clear();
    nextMeshId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.meshes.size} meshes`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.meshes.clear();
  }

  // --- Mesh Generation ---

  /**
   * Generate a mesh from geometry parameters.
   * In production this would call Gmsh; here we generate a simple structured mesh.
   */
  generate(params: MeshParams): Mesh {
    if (!params.shapeId) throw new Error('shapeId is required');
    if (params.elementSize <= 0) throw new Error('elementSize must be positive');

    const is3D = params.elementType.startsWith('tet') || params.elementType.startsWith('hex');
    const dim = is3D ? '3D' : '2D';

    // Generate a structured grid based on element size
    const gridSize = Math.max(2, Math.round(100 / params.elementSize));
    const nodes = this.generateNodes(gridSize, is3D);
    const elements = this.generateElements(nodes, gridSize, params.elementType, is3D);

    const mesh: Mesh = {
      id: `mesh-${nextMeshId++}`,
      shapeId: params.shapeId,
      dimension: dim,
      elementType: params.elementType,
      nodes,
      elements,
      refinementZones: [],
      createdAt: new Date().toISOString(),
    };

    this.meshes.set(mesh.id, mesh);
    return mesh;
  }

  /** Get a mesh by ID. */
  getMesh(meshId: string): Mesh | undefined {
    return this.meshes.get(meshId);
  }

  /** List all meshes. */
  listMeshes(): Mesh[] {
    return Array.from(this.meshes.values());
  }

  // --- Refinement Zones ---

  /** Add a refinement zone to a mesh (re-meshes locally). */
  addRefinementZone(meshId: string, zone: Omit<RefinementZone, 'id'>): RefinementZone {
    const mesh = this.requireMesh(meshId);
    if (zone.elementSize <= 0) throw new Error('Refinement elementSize must be positive');
    if (zone.influenceRadius <= 0) throw new Error('influenceRadius must be positive');

    const refinement: RefinementZone = {
      id: `refine-${mesh.refinementZones.length + 1}`,
      ...zone,
    };
    mesh.refinementZones.push(refinement);

    // In production, re-mesh the affected region.
    // Here, add finer nodes/elements to simulate refinement.
    const extraNodes = this.generateRefinementNodes(mesh, refinement);
    const startId = mesh.elements.length + 1;
    const extraElements = extraNodes.length > 3
      ? this.createRefinementElements(extraNodes, startId, mesh.elementType)
      : [];

    mesh.nodes.push(...extraNodes);
    mesh.elements.push(...extraElements);

    return refinement;
  }

  // --- Quality Metrics ---

  /** Compute quality metrics for all elements in a mesh. */
  computeQuality(meshId: string): MeshQualityReport {
    const mesh = this.requireMesh(meshId);
    const qualities = mesh.elements.map((el) => this.elementQuality(mesh, el));

    const aspectRatios = qualities.map((q) => q.aspectRatio);
    const skewnesses = qualities.map((q) => q.skewness);
    const jacobians = qualities.map((q) => q.jacobian);

    const stats = (arr: number[]) => ({
      min: Math.min(...arr),
      max: Math.max(...arr),
      mean: arr.reduce((a, b) => a + b, 0) / arr.length,
    });

    const arStats = stats(aspectRatios);
    const skStats = stats(skewnesses);
    const jcStats = stats(jacobians);

    return {
      elementCount: mesh.elements.length,
      nodeCount: mesh.nodes.length,
      aspectRatio: arStats,
      skewness: skStats,
      jacobian: jcStats,
      qualityPass: arStats.max < 10 && skStats.max < 0.9 && jcStats.min > 0.1,
    };
  }

  /** Compute quality for a single element. */
  private elementQuality(mesh: Mesh, element: MeshElement): ElementQuality {
    const nodes = element.nodeIds.map((nid) => mesh.nodes.find((n) => n.id === nid)!);

    // Compute edge lengths
    const edges: number[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const b = nodes[(i + 1) % nodes.length];
      edges.push(Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2));
    }

    const minEdge = Math.min(...edges);
    const maxEdge = Math.max(...edges);
    const aspectRatio = minEdge > 0 ? maxEdge / minEdge : Infinity;

    // Skewness: deviation from ideal shape (0 = perfect, 1 = degenerate)
    const meanEdge = edges.reduce((a, b) => a + b, 0) / edges.length;
    const variance = edges.reduce((sum, e) => sum + (e - meanEdge) ** 2, 0) / edges.length;
    const skewness = meanEdge > 0 ? Math.sqrt(variance) / meanEdge : 1;

    // Jacobian: simplified metric (positive = valid, >0.3 = good)
    const jacobian = aspectRatio < 20 ? 1 / aspectRatio : 0.01;

    return {
      elementId: element.id,
      aspectRatio: Math.round(aspectRatio * 100) / 100,
      skewness: Math.round(skewness * 1000) / 1000,
      jacobian: Math.round(jacobian * 1000) / 1000,
    };
  }

  // --- Export ---

  /** Export mesh in the specified format. */
  export(meshId: string, format: MeshExportFormat): string {
    const mesh = this.requireMesh(meshId);

    switch (format) {
      case 'gmsh': return this.exportGmsh(mesh);
      case 'calculix': return this.exportCalculix(mesh);
      case 'vtk': return this.exportVtk(mesh);
      case 'stl': return this.exportStl(mesh);
      default: throw new Error(`Unsupported format: ${format}`);
    }
  }

  private exportGmsh(mesh: Mesh): string {
    const lines: string[] = ['$MeshFormat', '4.1 0 8', '$EndMeshFormat'];
    lines.push('$Nodes', `1 ${mesh.nodes.length} 1 ${mesh.nodes.length}`);
    lines.push(`2 1 0 ${mesh.nodes.length}`);
    for (const n of mesh.nodes) lines.push(`${n.id}`);
    for (const n of mesh.nodes) lines.push(`${n.x} ${n.y} ${n.z}`);
    lines.push('$EndNodes');
    lines.push('$Elements', `1 ${mesh.elements.length} 1 ${mesh.elements.length}`);
    const gmshType = this.gmshElementType(mesh.elementType);
    lines.push(`2 1 ${gmshType} ${mesh.elements.length}`);
    for (const el of mesh.elements) {
      lines.push(`${el.id} ${el.nodeIds.join(' ')}`);
    }
    lines.push('$EndElements');
    return lines.join('\n');
  }

  private exportCalculix(mesh: Mesh): string {
    const lines: string[] = ['*NODE'];
    for (const n of mesh.nodes) {
      lines.push(`${n.id}, ${n.x}, ${n.y}, ${n.z}`);
    }
    const ccxType = this.ccxElementType(mesh.elementType);
    lines.push(`*ELEMENT, TYPE=${ccxType}`);
    for (const el of mesh.elements) {
      lines.push(`${el.id}, ${el.nodeIds.join(', ')}`);
    }
    return lines.join('\n');
  }

  private exportVtk(mesh: Mesh): string {
    const lines: string[] = [
      '# vtk DataFile Version 3.0',
      `Mesh ${mesh.id}`,
      'ASCII',
      'DATASET UNSTRUCTURED_GRID',
    ];
    lines.push(`POINTS ${mesh.nodes.length} float`);
    for (const n of mesh.nodes) {
      lines.push(`${n.x} ${n.y} ${n.z}`);
    }
    const cellDataSize = mesh.elements.reduce((s, el) => s + 1 + el.nodeIds.length, 0);
    lines.push(`CELLS ${mesh.elements.length} ${cellDataSize}`);
    for (const el of mesh.elements) {
      lines.push(`${el.nodeIds.length} ${el.nodeIds.map((n) => n - 1).join(' ')}`);
    }
    lines.push(`CELL_TYPES ${mesh.elements.length}`);
    const vtkType = this.vtkCellType(mesh.elementType);
    for (let i = 0; i < mesh.elements.length; i++) {
      lines.push(`${vtkType}`);
    }
    return lines.join('\n');
  }

  private exportStl(mesh: Mesh): string {
    const lines: string[] = [`solid mesh_${mesh.id}`];
    for (const el of mesh.elements) {
      const nodes = el.nodeIds.slice(0, 3).map((nid) => mesh.nodes.find((n) => n.id === nid)!);
      if (nodes.length < 3 || nodes.some((n) => !n)) continue;
      lines.push('  facet normal 0 0 1');
      lines.push('    outer loop');
      for (const n of nodes) {
        lines.push(`      vertex ${n.x} ${n.y} ${n.z}`);
      }
      lines.push('    endloop');
      lines.push('  endfacet');
    }
    lines.push(`endsolid mesh_${mesh.id}`);
    return lines.join('\n');
  }

  // --- Node/Element Generation (mock structured mesh) ---

  private generateNodes(gridSize: number, is3D: boolean): MeshNode[] {
    const nodes: MeshNode[] = [];
    let id = 1;
    const zMax = is3D ? gridSize : 0;
    for (let z = 0; z <= zMax; z++) {
      for (let y = 0; y <= gridSize; y++) {
        for (let x = 0; x <= gridSize; x++) {
          nodes.push({ id: id++, x, y, z });
        }
      }
    }
    return nodes;
  }

  private generateElements(
    nodes: MeshNode[],
    gridSize: number,
    elementType: ElementType,
    is3D: boolean,
  ): MeshElement[] {
    const elements: MeshElement[] = [];
    let id = 1;
    const rowLen = gridSize + 1;

    if (is3D && (elementType === 'hex8' || elementType === 'hex20')) {
      const layerSize = rowLen * rowLen;
      for (let z = 0; z < gridSize; z++) {
        for (let y = 0; y < gridSize; y++) {
          for (let x = 0; x < gridSize; x++) {
            const n0 = z * layerSize + y * rowLen + x + 1;
            elements.push({
              id: id++,
              type: elementType,
              nodeIds: [
                n0, n0 + 1, n0 + rowLen + 1, n0 + rowLen,
                n0 + layerSize, n0 + layerSize + 1,
                n0 + layerSize + rowLen + 1, n0 + layerSize + rowLen,
              ],
            });
          }
        }
      }
    } else if (is3D) {
      // Tet: split each hex cell into 5 tets
      const layerSize = rowLen * rowLen;
      for (let z = 0; z < gridSize; z++) {
        for (let y = 0; y < gridSize; y++) {
          for (let x = 0; x < gridSize; x++) {
            const n0 = z * layerSize + y * rowLen + x + 1;
            const n1 = n0 + 1;
            const n2 = n0 + rowLen + 1;
            const n3 = n0 + rowLen;
            const n4 = n0 + layerSize;
            const n5 = n4 + 1;
            const n6 = n4 + rowLen + 1;
            const n7 = n4 + rowLen;
            // 5-tet decomposition of hex
            elements.push({ id: id++, type: elementType, nodeIds: [n0, n1, n3, n4] });
            elements.push({ id: id++, type: elementType, nodeIds: [n1, n2, n3, n6] });
            elements.push({ id: id++, type: elementType, nodeIds: [n1, n4, n5, n6] });
            elements.push({ id: id++, type: elementType, nodeIds: [n3, n4, n6, n7] });
            elements.push({ id: id++, type: elementType, nodeIds: [n1, n3, n4, n6] });
          }
        }
      }
    } else if (elementType === 'quad4' || elementType === 'quad8') {
      for (let y = 0; y < gridSize; y++) {
        for (let x = 0; x < gridSize; x++) {
          const n0 = y * rowLen + x + 1;
          elements.push({
            id: id++,
            type: elementType,
            nodeIds: [n0, n0 + 1, n0 + rowLen + 1, n0 + rowLen],
          });
        }
      }
    } else {
      // Triangles: split each quad into 2 triangles
      for (let y = 0; y < gridSize; y++) {
        for (let x = 0; x < gridSize; x++) {
          const n0 = y * rowLen + x + 1;
          const n1 = n0 + 1;
          const n2 = n0 + rowLen + 1;
          const n3 = n0 + rowLen;
          elements.push({ id: id++, type: elementType, nodeIds: [n0, n1, n2] });
          elements.push({ id: id++, type: elementType, nodeIds: [n0, n2, n3] });
        }
      }
    }

    return elements;
  }

  private generateRefinementNodes(mesh: Mesh, zone: RefinementZone): MeshNode[] {
    const maxId = Math.max(...mesh.nodes.map((n) => n.id), 0);
    const cx = mesh.nodes.reduce((s, n) => s + n.x, 0) / mesh.nodes.length;
    const cy = mesh.nodes.reduce((s, n) => s + n.y, 0) / mesh.nodes.length;
    const cz = mesh.nodes.reduce((s, n) => s + n.z, 0) / mesh.nodes.length;

    const r = zone.influenceRadius;
    const step = zone.elementSize;
    const nodes: MeshNode[] = [];
    let id = maxId + 1;

    for (let dx = -r; dx <= r; dx += step) {
      for (let dy = -r; dy <= r; dy += step) {
        if (dx * dx + dy * dy <= r * r) {
          nodes.push({ id: id++, x: cx + dx, y: cy + dy, z: cz });
        }
      }
    }
    return nodes;
  }

  private createRefinementElements(
    nodes: MeshNode[],
    startId: number,
    elementType: ElementType,
  ): MeshElement[] {
    const elements: MeshElement[] = [];
    let id = startId;
    // Create simple triangulation from refinement nodes
    for (let i = 0; i < nodes.length - 2; i += 2) {
      if (i + 2 < nodes.length) {
        elements.push({
          id: id++,
          type: elementType.startsWith('tri') ? elementType : 'tri3',
          nodeIds: [nodes[i].id, nodes[i + 1].id, nodes[i + 2].id],
        });
      }
    }
    return elements;
  }

  // --- Format mappings ---

  private gmshElementType(t: ElementType): number {
    const map: Record<ElementType, number> = {
      tri3: 2, tri6: 9, quad4: 3, quad8: 16,
      tet4: 4, tet10: 11, hex8: 5, hex20: 17,
    };
    return map[t] ?? 4;
  }

  private ccxElementType(t: ElementType): string {
    const map: Record<ElementType, string> = {
      tet4: 'C3D4', tet10: 'C3D10', hex8: 'C3D8', hex20: 'C3D20',
      tri3: 'S3', tri6: 'S6', quad4: 'S4', quad8: 'S8',
    };
    return map[t] ?? 'C3D4';
  }

  private vtkCellType(t: ElementType): number {
    const map: Record<ElementType, number> = {
      tri3: 5, tri6: 22, quad4: 9, quad8: 23,
      tet4: 10, tet10: 24, hex8: 12, hex20: 25,
    };
    return map[t] ?? 10;
  }

  // --- Helpers ---

  private requireMesh(meshId: string): Mesh {
    const mesh = this.meshes.get(meshId);
    if (!mesh) throw new Error(`No mesh with id ${meshId}`);
    return mesh;
  }
}
