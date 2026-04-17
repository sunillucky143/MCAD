/**
 * Piping Engine — Doc 02 §8, M4.3
 *
 * Pipe run creation, fittings library with auto-insertion,
 * isometric drawing generation, and piping BOM.
 */

import type { IModule, HealthStatus } from '@mcp-cad/shared-types';
import type {
  Point3D,
  PipeSchedule,
  PipeMaterial,
  FittingType,
  ConnectionType,
  PipeSpec,
  PipeRun,
  PipeFitting,
  WeldSymbol,
  ISOSegment,
  IsometricDrawing,
  PipingBOMItem,
} from './types';

let nextId = 1;
function uid(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

/** Standard pipe dimensions: NPS → { OD mm, wall mm per schedule }. */
const PIPE_DATA: Record<number, { od: number; wall: Record<string, number> }> = {
  0.5: { od: 21.3, wall: { '5': 1.65, '10': 2.11, '40': 2.77, '80': 3.73, '160': 4.78, 'XXS': 7.47 } },
  1:   { od: 33.4, wall: { '5': 1.65, '10': 2.77, '40': 3.38, '80': 4.55, '160': 6.35, 'XXS': 9.09 } },
  2:   { od: 60.3, wall: { '5': 1.65, '10': 2.77, '40': 3.91, '80': 5.54, '160': 8.74, 'XXS': 11.07 } },
  3:   { od: 88.9, wall: { '5': 2.11, '10': 3.05, '40': 5.49, '80': 7.62, '160': 11.13, 'XXS': 15.24 } },
  4:   { od: 114.3, wall: { '5': 2.11, '10': 3.05, '40': 6.02, '80': 8.56, '160': 13.49, 'XXS': 17.12 } },
  6:   { od: 168.3, wall: { '5': 2.77, '10': 3.40, '40': 7.11, '80': 10.97, '160': 18.26, 'XXS': 21.95 } },
  8:   { od: 219.1, wall: { '5': 2.77, '10': 3.76, '40': 8.18, '80': 12.70, '160': 23.01, 'XXS': 22.23 } },
  10:  { od: 273.1, wall: { '5': 3.40, '10': 4.19, '40': 9.27, '80': 15.09, '160': 28.58, 'XXS': 25.40 } },
  12:  { od: 323.8, wall: { '5': 3.96, '10': 4.57, '40': 10.31, '80': 17.48, '160': 33.32, 'XXS': 25.40 } },
};

/** Fitting weights in kg (simplified: based on NPS). */
function fittingWeight(type: FittingType, nps: number): number {
  const baseWeight = nps * 0.5; // ~0.5kg per inch NPS
  const multipliers: Record<FittingType, number> = {
    elbow_90: 1.0, elbow_45: 0.7, tee: 1.5, reducer: 0.8,
    cap: 0.5, flange: 2.0, coupling: 0.6,
    valve_gate: 5.0, valve_ball: 4.0, valve_check: 3.5,
  };
  return Math.round(baseWeight * (multipliers[type] ?? 1.0) * 100) / 100;
}

/** Generate catalog part number. */
function catalogPN(type: FittingType, nps: number, material: PipeMaterial): string {
  const prefix: Record<string, string> = {
    carbon_steel: 'CS', stainless_304: 'SS304', stainless_316: 'SS316',
    copper: 'CU', pvc: 'PVC', cpvc: 'CPVC',
  };
  const typeCode: Record<string, string> = {
    elbow_90: 'EL90', elbow_45: 'EL45', tee: 'TEE', reducer: 'RED',
    cap: 'CAP', flange: 'FLG', coupling: 'CPL',
    valve_gate: 'VGT', valve_ball: 'VBL', valve_check: 'VCK',
  };
  return `${prefix[material] ?? 'XX'}-${typeCode[type] ?? 'FIT'}-${nps}`;
}

function dist3D(a: Point3D, b: Point3D): number {
  return Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2);
}

function angleBetweenSegments(a: Point3D, b: Point3D, c: Point3D): number {
  const v1: Point3D = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v2: Point3D = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
  const m1 = Math.sqrt(v1[0] ** 2 + v1[1] ** 2 + v1[2] ** 2);
  const m2 = Math.sqrt(v2[0] ** 2 + v2[1] ** 2 + v2[2] ** 2);
  if (m1 === 0 || m2 === 0) return 0;
  const cosA = Math.max(-1, Math.min(1, dot / (m1 * m2)));
  return Math.round(180 - (Math.acos(cosA) * 180) / Math.PI);
}

export class PipingEngine implements IModule {
  readonly id = 'workbench-piping';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private specs = new Map<string, PipeSpec>();
  private runs = new Map<string, PipeRun>();
  private fittings = new Map<string, PipeFitting>();

  async initialize(_config: Record<string, unknown>): Promise<void> {
    nextId = 1;
    this.specs.clear();
    this.runs.clear();
    this.fittings.clear();
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.specs.size} specs, ${this.runs.size} runs, ${this.fittings.size} fittings`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.specs.clear();
    this.runs.clear();
    this.fittings.clear();
  }

  // ── Pipe Specs ────────────────────────────────────────────

  createSpec(
    name: string,
    nominalSize: number,
    schedule: PipeSchedule,
    material: PipeMaterial,
    connectionType: ConnectionType = 'butt_weld',
  ): PipeSpec {
    if (!name) throw new Error('Spec name is required');
    const data = PIPE_DATA[nominalSize];
    if (!data) throw new Error(`Unsupported NPS: ${nominalSize}. Supported: ${Object.keys(PIPE_DATA).join(', ')}`);
    const wall = data.wall[schedule];
    if (wall === undefined) throw new Error(`Schedule ${schedule} not available for NPS ${nominalSize}`);

    const id = uid('spec');
    const spec: PipeSpec = {
      id,
      name,
      nominalSize,
      schedule,
      material,
      outerDiameter: data.od,
      wallThickness: wall,
      innerDiameter: Math.round((data.od - 2 * wall) * 100) / 100,
      connectionType,
    };
    this.specs.set(id, spec);
    return spec;
  }

  getSpec(id: string): PipeSpec | undefined {
    return this.specs.get(id);
  }

  listSpecs(): PipeSpec[] {
    return [...this.specs.values()];
  }

  // ── Pipe Runs ─────────────────────────────────────────────

  /**
   * Create a pipe run with waypoints. Auto-inserts fittings at bends.
   */
  createRun(name: string, specId: string, waypoints: Point3D[]): PipeRun {
    if (!name) throw new Error('Run name is required');
    const spec = this.specs.get(specId);
    if (!spec) throw new Error(`Spec not found: ${specId}`);
    if (waypoints.length < 2) throw new Error('Pipe run requires at least 2 waypoints');

    const id = uid('run');
    const fittingIds: string[] = [];

    // Calculate total length and auto-insert fittings at bends
    let totalLength = 0;
    for (let i = 1; i < waypoints.length; i++) {
      totalLength += dist3D(waypoints[i - 1], waypoints[i]);

      // Check for bend at this waypoint (not first or last)
      if (i < waypoints.length - 1) {
        const angle = angleBetweenSegments(waypoints[i - 1], waypoints[i], waypoints[i + 1]);
        if (angle > 5) { // Non-trivial bend
          const fittingType: FittingType = angle > 60 ? 'elbow_90' : 'elbow_45';
          const fitting = this.insertFitting(id, fittingType, waypoints[i], spec.nominalSize, spec.material, angle);
          fittingIds.push(fitting.id);
        }
      }
    }

    const run: PipeRun = {
      id,
      name,
      specId,
      waypoints: waypoints.map((w) => [...w] as Point3D),
      totalLength: Math.round(totalLength * 10) / 10,
      fittingIds,
      createdAt: new Date().toISOString(),
    };
    this.runs.set(id, run);
    return run;
  }

  getRun(id: string): PipeRun | undefined {
    return this.runs.get(id);
  }

  listRuns(): PipeRun[] {
    return [...this.runs.values()];
  }

  // ── Fittings ──────────────────────────────────────────────

  /**
   * Manually add a fitting to a run.
   */
  addFitting(
    runId: string,
    type: FittingType,
    position: Point3D,
    opts?: { secondarySize?: number },
  ): PipeFitting {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run not found: ${runId}`);
    const spec = this.specs.get(run.specId)!;

    const fitting = this.insertFitting(runId, type, position, spec.nominalSize, spec.material, undefined, opts?.secondarySize);
    run.fittingIds.push(fitting.id);
    return fitting;
  }

  getFitting(id: string): PipeFitting | undefined {
    return this.fittings.get(id);
  }

  listFittings(runId?: string): PipeFitting[] {
    const all = [...this.fittings.values()];
    if (runId) return all.filter((f) => f.runId === runId);
    return all;
  }

  // ── Isometric Drawing ─────────────────────────────────────

  /**
   * Generate an isometric drawing for a pipe run.
   */
  generateISO(runId: string): IsometricDrawing {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run not found: ${runId}`);
    const spec = this.specs.get(run.specId)!;

    const segments: ISOSegment[] = [];
    const welds: WeldSymbol[] = [];
    let weldNum = 1;

    for (let i = 1; i < run.waypoints.length; i++) {
      const prev = run.waypoints[i - 1];
      const curr = run.waypoints[i];
      const dx = curr[0] - prev[0];
      const dy = curr[1] - prev[1];
      const dz = curr[2] - prev[2];
      const length = dist3D(prev, curr);

      // Determine direction for ISO
      const direction = this.isoDirection(dx, dy, dz);

      // Check if there's a fitting at this point
      let fittingLabel: string | undefined;
      const fittingAtPoint = [...this.fittings.values()].find(
        (f) => f.runId === runId && f.position[0] === curr[0] && f.position[1] === curr[1] && f.position[2] === curr[2],
      );
      if (fittingAtPoint) {
        fittingLabel = fittingAtPoint.type.replace('_', ' ').toUpperCase();
      }

      segments.push({ direction, length: Math.round(length * 10) / 10, fitting: fittingLabel });

      // Add weld at connection points (butt weld connections)
      if (spec.connectionType === 'butt_weld' && i < run.waypoints.length - 1) {
        welds.push({
          position: [...curr] as Point3D,
          type: 'butt',
          weldNumber: `W${weldNum++}`,
        });
      }
    }

    // Generate text-based ISO representation
    const isoText = this.renderISOText(run, spec, segments, welds);

    return {
      runId,
      runName: run.name,
      spec: `${spec.nominalSize}" ${spec.schedule} ${spec.material}`,
      segments,
      welds,
      totalLength: run.totalLength,
      fittingCount: run.fittingIds.length,
      isoText,
    };
  }

  // ── BOM ───────────────────────────────────────────────────

  /**
   * Generate piping BOM for a run (or all runs).
   */
  generateBOM(runId?: string): PipingBOMItem[] {
    const runs = runId ? [this.runs.get(runId)!] : [...this.runs.values()];
    if (runId && !this.runs.has(runId)) throw new Error(`Run not found: ${runId}`);

    const items: PipingBOMItem[] = [];
    const fittingGroups = new Map<string, PipingBOMItem>();

    for (const run of runs) {
      const spec = this.specs.get(run.specId)!;

      // Pipe length
      const pipeWeight = this.pipeWeightPerMeter(spec) * (run.totalLength / 1000);
      items.push({
        type: 'pipe',
        description: `${spec.nominalSize}" ${spec.schedule} ${spec.material.replace('_', ' ')} pipe`,
        nominalSize: spec.nominalSize,
        material: spec.material,
        quantity: Math.round(run.totalLength),
        unitOfMeasure: 'mm',
        catalogPN: `PIPE-${spec.material.toUpperCase()}-${spec.nominalSize}-${spec.schedule}`,
        weight: Math.round(pipeWeight * 100) / 100,
      });

      // Fittings
      for (const fid of run.fittingIds) {
        const f = this.fittings.get(fid)!;
        const key = f.catalogPN;
        const existing = fittingGroups.get(key);
        if (existing) {
          existing.quantity++;
          existing.weight = Math.round((existing.weight + f.weight) * 100) / 100;
        } else {
          fittingGroups.set(key, {
            type: 'fitting',
            description: `${spec.nominalSize}" ${f.type.replace('_', ' ')}`,
            nominalSize: spec.nominalSize,
            material: spec.material,
            quantity: 1,
            unitOfMeasure: 'EA',
            catalogPN: f.catalogPN,
            weight: f.weight,
          });
        }
      }
    }

    items.push(...fittingGroups.values());
    return items;
  }

  // ── Internal ──────────────────────────────────────────────

  private insertFitting(
    runId: string,
    type: FittingType,
    position: Point3D,
    nps: number,
    material: PipeMaterial,
    angle?: number,
    secondarySize?: number,
  ): PipeFitting {
    const id = uid('fitting');
    const fitting: PipeFitting = {
      id,
      type,
      runId,
      position: [...position] as Point3D,
      nominalSize: nps,
      secondarySize,
      angle,
      weight: fittingWeight(type, nps),
      catalogPN: catalogPN(type, nps, material),
    };
    this.fittings.set(id, fitting);
    return fitting;
  }

  private isoDirection(dx: number, dy: number, dz: number): string {
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    const adz = Math.abs(dz);

    // Primarily vertical
    if (adz > adx && adz > ady) {
      return dz > 0 ? 'UP' : 'DOWN';
    }
    // Horizontal
    if (adx >= ady) {
      if (ady > adx * 0.3) {
        return dx > 0 ? (dy > 0 ? 'NE' : 'SE') : (dy > 0 ? 'NW' : 'SW');
      }
      return dx > 0 ? 'E' : 'W';
    }
    return dy > 0 ? 'N' : 'S';
  }

  private renderISOText(run: PipeRun, spec: PipeSpec, segments: ISOSegment[], welds: WeldSymbol[]): string {
    const lines: string[] = [
      `ISOMETRIC DRAWING — ${run.name}`,
      `Spec: ${spec.nominalSize}" NPS, Sch ${spec.schedule}, ${spec.material.replace('_', ' ')}`,
      `Connection: ${spec.connectionType.replace('_', ' ')}`,
      `Total Length: ${run.totalLength} mm`,
      `Fittings: ${run.fittingIds.length}`,
      `Welds: ${welds.length}`,
      '',
      'ROUTE:',
    ];

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      let line = `  ${i + 1}. ${seg.direction} → ${seg.length} mm`;
      if (seg.fitting) line += ` [${seg.fitting}]`;
      lines.push(line);
    }

    if (welds.length > 0) {
      lines.push('', 'WELDS:');
      for (const w of welds) {
        lines.push(`  ${w.weldNumber}: ${w.type} weld at (${w.position.join(', ')})`);
      }
    }

    return lines.join('\n');
  }

  private pipeWeightPerMeter(spec: PipeSpec): number {
    // Steel density ~7850 kg/m³
    const density = spec.material.startsWith('stainless') ? 8000 : spec.material === 'copper' ? 8940 : spec.material === 'pvc' || spec.material === 'cpvc' ? 1400 : 7850;
    const ro = spec.outerDiameter / 2000; // m
    const ri = spec.innerDiameter / 2000; // m
    return Math.PI * (ro ** 2 - ri ** 2) * density; // kg/m
  }
}
