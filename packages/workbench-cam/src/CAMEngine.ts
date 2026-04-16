/**
 * CAM Engine — Doc 02 §8
 *
 * Computer-Aided Manufacturing: machining setup with stock/WCS/tools,
 * pocket and profile toolpath generation, toolpath simulation,
 * and G-code export with configurable post-processor.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  CAMSetup,
  CuttingTool,
  ToolType,
  Stock,
  WCS,
  MachiningOperation,
  OperationType,
  CuttingParams,
  ToolpathSegment,
  PostProcessor,
  SimulationResult,
  CoolantMode,
} from './types';

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

const DEFAULT_POST: PostProcessor = {
  name: 'Generic Fanuc',
  lineIncrement: 10,
  absolute: true,
  units: 'mm',
  safeZ: 25,
};

export class CAMEngine implements IModule {
  readonly id = 'workbench-cam';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private setups = new Map<string, CAMSetup>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.setups.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.setups.size} setups`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.setups.clear();
  }

  // --- Setup ---

  createSetup(partId: string, stock: Stock, wcs?: Partial<WCS>): CAMSetup {
    if (!partId) throw new Error('partId is required');
    if (stock.dimensions.length === 0) throw new Error('Stock dimensions are required');
    if (stock.dimensions.some((d) => d <= 0)) throw new Error('Stock dimensions must be positive');

    const setup: CAMSetup = {
      id: genId('cam'),
      partId,
      stock: { ...stock },
      wcs: {
        origin: wcs?.origin ?? [0, 0, 0],
        xDirection: wcs?.xDirection ?? [1, 0, 0],
        zDirection: wcs?.zDirection ?? [0, 0, 1],
      },
      tools: [],
      operations: [],
      createdAt: new Date().toISOString(),
    };
    this.setups.set(setup.id, setup);
    return setup;
  }

  getSetup(setupId: string): CAMSetup | undefined {
    return this.setups.get(setupId);
  }

  listSetups(): CAMSetup[] {
    return Array.from(this.setups.values());
  }

  // --- Tool Table ---

  addTool(
    setupId: string,
    name: string,
    type: ToolType,
    diameter: number,
    options: { fluteLength?: number; flutes?: number; totalLength?: number } = {},
  ): CuttingTool {
    const setup = this.requireSetup(setupId);
    if (diameter <= 0) throw new Error('Tool diameter must be positive');

    const tool: CuttingTool = {
      id: genId('tool'),
      name,
      type,
      diameter,
      fluteLength: options.fluteLength ?? diameter * 3,
      flutes: options.flutes ?? (type === 'drill_bit' ? 2 : 4),
      totalLength: options.totalLength ?? diameter * 5,
    };
    setup.tools.push(tool);
    return tool;
  }

  listTools(setupId: string): CuttingTool[] {
    return this.requireSetup(setupId).tools;
  }

  // --- Operations ---

  addOperation(
    setupId: string,
    type: OperationType,
    toolId: string,
    targetIds: string[],
    params: Partial<CuttingParams> & { topZ: number; bottomZ: number },
  ): MachiningOperation {
    const setup = this.requireSetup(setupId);
    const tool = setup.tools.find((t) => t.id === toolId);
    if (!tool) throw new Error(`Tool '${toolId}' not found in setup`);
    if (params.topZ <= params.bottomZ) throw new Error('topZ must be greater than bottomZ');

    const cutting: CuttingParams = {
      spindleSpeed: params.spindleSpeed ?? this.defaultSpindleSpeed(tool),
      feedRate: params.feedRate ?? this.defaultFeedRate(tool),
      plungeFeedRate: params.plungeFeedRate ?? this.defaultFeedRate(tool) * 0.3,
      depthOfCut: params.depthOfCut ?? tool.diameter * 0.5,
      stepover: params.stepover ?? tool.diameter * 0.4,
      coolant: params.coolant ?? 'flood',
    };

    const op: MachiningOperation = {
      id: genId('op'),
      type,
      toolId,
      targetIds: [...targetIds],
      params: cutting,
      topZ: params.topZ,
      bottomZ: params.bottomZ,
      toolpath: [],
    };

    // Generate toolpath
    op.toolpath = this.generateToolpath(op, tool, setup);
    setup.operations.push(op);
    return op;
  }

  listOperations(setupId: string): MachiningOperation[] {
    return this.requireSetup(setupId).operations;
  }

  // --- Toolpath Generation ---

  private generateToolpath(op: MachiningOperation, tool: CuttingTool, setup: CAMSetup): ToolpathSegment[] {
    switch (op.type) {
      case 'pocket': return this.generatePocketPath(op, tool, setup);
      case 'profile': return this.generateProfilePath(op, tool, setup);
      case 'drill': return this.generateDrillPath(op, tool);
      case 'face': return this.generateFacePath(op, tool, setup);
      default: return this.generateProfilePath(op, tool, setup);
    }
  }

  private generatePocketPath(op: MachiningOperation, tool: CuttingTool, setup: CAMSetup): ToolpathSegment[] {
    const segments: ToolpathSegment[] = [];
    const safeZ = DEFAULT_POST.safeZ;
    const stepover = op.params.stepover;
    const doc = op.params.depthOfCut;
    const stockW = setup.stock.dimensions[0] ?? 100;
    const stockH = setup.stock.dimensions[1] ?? 100;
    const pocketW = stockW * 0.6;
    const pocketH = stockH * 0.6;
    const offsetX = (stockW - pocketW) / 2;
    const offsetY = (stockH - pocketH) / 2;

    let currentZ = op.topZ;
    while (currentZ > op.bottomZ) {
      currentZ = Math.max(currentZ - doc, op.bottomZ);

      // Rapid to start position
      segments.push({ type: 'rapid', x: offsetX + tool.diameter / 2, y: offsetY + tool.diameter / 2, z: safeZ, feedRate: 0 });
      // Plunge
      segments.push({ type: 'linear', x: offsetX + tool.diameter / 2, y: offsetY + tool.diameter / 2, z: currentZ, feedRate: op.params.plungeFeedRate });

      // Zigzag pocket clearing
      let y = offsetY + tool.diameter / 2;
      let dir = 1;
      while (y < offsetY + pocketH - tool.diameter / 2) {
        const xEnd = dir === 1 ? offsetX + pocketW - tool.diameter / 2 : offsetX + tool.diameter / 2;
        segments.push({ type: 'linear', x: xEnd, y, z: currentZ, feedRate: op.params.feedRate });
        y += stepover;
        if (y < offsetY + pocketH - tool.diameter / 2) {
          segments.push({ type: 'linear', x: xEnd, y, z: currentZ, feedRate: op.params.feedRate });
        }
        dir *= -1;
      }
    }

    // Retract
    segments.push({ type: 'rapid', x: segments[segments.length - 1]?.x ?? 0, y: segments[segments.length - 1]?.y ?? 0, z: safeZ, feedRate: 0 });
    return segments;
  }

  private generateProfilePath(op: MachiningOperation, tool: CuttingTool, setup: CAMSetup): ToolpathSegment[] {
    const segments: ToolpathSegment[] = [];
    const safeZ = DEFAULT_POST.safeZ;
    const doc = op.params.depthOfCut;
    const stockW = setup.stock.dimensions[0] ?? 100;
    const stockH = setup.stock.dimensions[1] ?? 100;
    const offset = tool.diameter / 2;

    let currentZ = op.topZ;
    while (currentZ > op.bottomZ) {
      currentZ = Math.max(currentZ - doc, op.bottomZ);

      // Rapid to start
      segments.push({ type: 'rapid', x: -offset, y: -offset, z: safeZ, feedRate: 0 });
      segments.push({ type: 'linear', x: -offset, y: -offset, z: currentZ, feedRate: op.params.plungeFeedRate });

      // Contour around stock
      segments.push({ type: 'linear', x: stockW + offset, y: -offset, z: currentZ, feedRate: op.params.feedRate });
      segments.push({ type: 'linear', x: stockW + offset, y: stockH + offset, z: currentZ, feedRate: op.params.feedRate });
      segments.push({ type: 'linear', x: -offset, y: stockH + offset, z: currentZ, feedRate: op.params.feedRate });
      segments.push({ type: 'linear', x: -offset, y: -offset, z: currentZ, feedRate: op.params.feedRate });
    }

    segments.push({ type: 'rapid', x: -offset, y: -offset, z: safeZ, feedRate: 0 });
    return segments;
  }

  private generateDrillPath(op: MachiningOperation, _tool: CuttingTool): ToolpathSegment[] {
    const segments: ToolpathSegment[] = [];
    const safeZ = DEFAULT_POST.safeZ;
    const peckDepth = op.params.depthOfCut;

    // Drill at origin (simplified — real would use hole positions)
    segments.push({ type: 'rapid', x: 0, y: 0, z: safeZ, feedRate: 0 });

    let currentZ = op.topZ;
    while (currentZ > op.bottomZ) {
      currentZ = Math.max(currentZ - peckDepth, op.bottomZ);
      segments.push({ type: 'linear', x: 0, y: 0, z: currentZ, feedRate: op.params.plungeFeedRate });
      // Peck retract
      if (currentZ > op.bottomZ) {
        segments.push({ type: 'rapid', x: 0, y: 0, z: op.topZ + 1, feedRate: 0 });
      }
    }

    segments.push({ type: 'rapid', x: 0, y: 0, z: safeZ, feedRate: 0 });
    return segments;
  }

  private generateFacePath(op: MachiningOperation, tool: CuttingTool, setup: CAMSetup): ToolpathSegment[] {
    const segments: ToolpathSegment[] = [];
    const safeZ = DEFAULT_POST.safeZ;
    const stockW = setup.stock.dimensions[0] ?? 100;
    const stockH = setup.stock.dimensions[1] ?? 100;
    const stepover = op.params.stepover;
    const overlap = tool.diameter * 0.1;

    segments.push({ type: 'rapid', x: -overlap, y: -overlap, z: safeZ, feedRate: 0 });
    segments.push({ type: 'linear', x: -overlap, y: -overlap, z: op.bottomZ, feedRate: op.params.plungeFeedRate });

    let y = -overlap;
    let dir = 1;
    while (y < stockH + overlap) {
      const xEnd = dir === 1 ? stockW + overlap : -overlap;
      segments.push({ type: 'linear', x: xEnd, y, z: op.bottomZ, feedRate: op.params.feedRate });
      y += stepover;
      if (y < stockH + overlap) {
        segments.push({ type: 'linear', x: xEnd, y, z: op.bottomZ, feedRate: op.params.feedRate });
      }
      dir *= -1;
    }

    segments.push({ type: 'rapid', x: 0, y: 0, z: safeZ, feedRate: 0 });
    return segments;
  }

  // --- Simulation ---

  simulateToolpath(setupId: string): SimulationResult {
    const setup = this.requireSetup(setupId);
    if (setup.operations.length === 0) throw new Error('No operations to simulate');

    let totalLength = 0;
    let totalTime = 0;
    const toolIds = new Set<string>();
    let prevX = 0, prevY = 0, prevZ = DEFAULT_POST.safeZ;

    for (const op of setup.operations) {
      toolIds.add(op.toolId);
      for (const seg of op.toolpath) {
        const dx = seg.x - prevX;
        const dy = seg.y - prevY;
        const dz = seg.z - prevZ;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        totalLength += dist;

        if (seg.type === 'rapid') {
          totalTime += dist / 10000; // rapid at 10m/min
        } else {
          totalTime += seg.feedRate > 0 ? dist / seg.feedRate : 0;
        }
        prevX = seg.x;
        prevY = seg.y;
        prevZ = seg.z;
      }
    }

    // Simplified material removal volume
    const stockVol = setup.stock.dimensions.reduce((a, b) => a * b, 1);
    const materialRemoved = stockVol * 0.3; // ~30% removal assumed

    return {
      machiningTime: Math.round(totalTime * 100) / 100,
      totalLength: Math.round(totalLength * 10) / 10,
      toolChanges: toolIds.size - 1,
      materialRemoved: Math.round(materialRemoved),
      collisionDetected: false,
      collisionDetails: [],
    };
  }

  // --- G-code Export ---

  exportGCode(setupId: string, post?: Partial<PostProcessor>): string {
    const setup = this.requireSetup(setupId);
    const pp: PostProcessor = { ...DEFAULT_POST, ...post };
    const lines: string[] = [];
    let lineNum = pp.lineIncrement;

    const ln = () => {
      const n = `N${lineNum}`;
      lineNum += pp.lineIncrement;
      return n;
    };

    // Header
    lines.push('%');
    lines.push(`O0001 (${setup.partId})`);
    lines.push(`${ln()} ${pp.units === 'mm' ? 'G21' : 'G20'} (${pp.units})`);
    lines.push(`${ln()} ${pp.absolute ? 'G90' : 'G91'} (${pp.absolute ? 'absolute' : 'incremental'})`);
    lines.push(`${ln()} G17 (XY plane)`);
    lines.push(`${ln()} G54 (WCS 1)`);

    let currentTool = '';

    for (const op of setup.operations) {
      const tool = setup.tools.find((t) => t.id === op.toolId);
      if (!tool) continue;

      // Tool change
      if (op.toolId !== currentTool) {
        const toolNum = setup.tools.indexOf(tool) + 1;
        lines.push(`${ln()} T${toolNum} M6 (${tool.name})`);
        lines.push(`${ln()} S${Math.round(op.params.spindleSpeed)} M3 (spindle CW)`);

        const coolantCode = this.coolantMCode(op.params.coolant);
        if (coolantCode) lines.push(`${ln()} ${coolantCode}`);

        currentTool = op.toolId;
      }

      // Comment
      lines.push(`(${op.type} operation - ${op.id})`);

      // Toolpath segments
      for (const seg of op.toolpath) {
        const xStr = `X${seg.x.toFixed(3)}`;
        const yStr = `Y${seg.y.toFixed(3)}`;
        const zStr = `Z${seg.z.toFixed(3)}`;

        switch (seg.type) {
          case 'rapid':
            lines.push(`${ln()} G0 ${xStr} ${yStr} ${zStr}`);
            break;
          case 'linear':
            lines.push(`${ln()} G1 ${xStr} ${yStr} ${zStr} F${Math.round(seg.feedRate)}`);
            break;
          case 'arc_cw':
            lines.push(`${ln()} G2 ${xStr} ${yStr} ${zStr} I${(seg.i ?? 0).toFixed(3)} J${(seg.j ?? 0).toFixed(3)} F${Math.round(seg.feedRate)}`);
            break;
          case 'arc_ccw':
            lines.push(`${ln()} G3 ${xStr} ${yStr} ${zStr} I${(seg.i ?? 0).toFixed(3)} J${(seg.j ?? 0).toFixed(3)} F${Math.round(seg.feedRate)}`);
            break;
        }
      }
    }

    // Footer
    lines.push(`${ln()} M9 (coolant off)`);
    lines.push(`${ln()} M5 (spindle off)`);
    lines.push(`${ln()} G28 G91 Z0 (home Z)`);
    lines.push(`${ln()} M30 (program end)`);
    lines.push('%');

    return lines.join('\n');
  }

  // --- Helpers ---

  private defaultSpindleSpeed(tool: CuttingTool): number {
    // Vc = 100 m/min for steel, RPM = Vc*1000 / (π*D)
    return Math.round((100 * 1000) / (Math.PI * tool.diameter));
  }

  private defaultFeedRate(tool: CuttingTool): number {
    // fz = 0.05 mm/tooth, F = fz * z * RPM
    const rpm = this.defaultSpindleSpeed(tool);
    return Math.round(0.05 * tool.flutes * rpm);
  }

  private coolantMCode(coolant: CoolantMode): string | null {
    switch (coolant) {
      case 'flood': return 'M8 (coolant flood)';
      case 'mist': return 'M7 (coolant mist)';
      case 'through_tool': return 'M8 (coolant through-tool)';
      default: return null;
    }
  }

  private requireSetup(setupId: string): CAMSetup {
    const setup = this.setups.get(setupId);
    if (!setup) throw new Error(`No CAM setup with id ${setupId}`);
    return setup;
  }
}
