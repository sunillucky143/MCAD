/**
 * Electrical Workbench Engine — Doc 02 §8, M3.7
 *
 * Schematic editor, harness routing, DRC, netlist export,
 * and BOM integration for electrical design.
 */

import type { IModule, HealthStatus } from '@mcp-cad/shared-types';
import type {
  ComponentCategory,
  PinType,
  SchematicComponent,
  Net,
  Connector,
  WireSegment,
  HarnessBundle,
  ElectricalBOMItem,
  DRCResult,
  DRCError,
  DRCWarning,
  NetlistFormat,
} from './types';

let nextId = 1;
function uid(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

/** Standard wire gauge diameters in mm (AWG). */
const AWG_DIAMETERS: Record<number, number> = {
  10: 2.588,
  12: 2.053,
  14: 1.628,
  16: 1.291,
  18: 1.024,
  20: 0.812,
  22: 0.644,
  24: 0.511,
  26: 0.405,
};

/** Default wire colors by index. */
const WIRE_COLORS = ['red', 'black', 'blue', 'green', 'yellow', 'white', 'orange', 'brown'];

export class ElectricalEngine implements IModule {
  readonly id = 'workbench-electrical';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private components = new Map<string, SchematicComponent>();
  private nets = new Map<string, Net>();
  private connectors = new Map<string, Connector>();
  private wires = new Map<string, WireSegment>();
  private bundles = new Map<string, HarnessBundle>();
  private nextRefDesCounters = new Map<string, number>();
  private wireColorIdx = 0;

  async initialize(_config: Record<string, unknown>): Promise<void> {
    nextId = 1;
    this.components.clear();
    this.nets.clear();
    this.connectors.clear();
    this.wires.clear();
    this.bundles.clear();
    this.nextRefDesCounters.clear();
    this.wireColorIdx = 0;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.components.size} components, ${this.nets.size} nets, ${this.bundles.size} bundles`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.components.clear();
    this.nets.clear();
    this.connectors.clear();
    this.wires.clear();
    this.bundles.clear();
    this.nextRefDesCounters.clear();
  }

  // ── Schematic Components ──────────────────────────────────

  /**
   * Add a component to the schematic.
   */
  addComponent(
    category: ComponentCategory,
    value: string,
    pins: { name: string; type: PinType }[],
    opts?: { refDes?: string; partNumber?: string; footprint?: string; position?: [number, number] },
  ): SchematicComponent {
    if (!value) throw new Error('Component value is required');
    if (pins.length === 0) throw new Error('Component must have at least one pin');

    const refDes = opts?.refDes ?? this.autoRefDes(category);
    // Check duplicate refDes
    for (const c of this.components.values()) {
      if (c.refDes === refDes) throw new Error(`Duplicate refDes: ${refDes}`);
    }

    const id = uid('comp');
    const component: SchematicComponent = {
      id,
      refDes,
      value,
      category,
      partNumber: opts?.partNumber,
      footprint: opts?.footprint,
      pins: pins.map((p) => ({
        id: uid('pin'),
        name: p.name,
        type: p.type,
        netId: undefined,
      })),
      position: opts?.position ?? [0, 0],
    };
    this.components.set(id, component);
    return component;
  }

  getComponent(id: string): SchematicComponent | undefined {
    return this.components.get(id);
  }

  listComponents(): SchematicComponent[] {
    return [...this.components.values()];
  }

  // ── Nets ──────────────────────────────────────────────────

  /**
   * Create a net and connect pins.
   * pinRefs format: "componentId:pinId"
   */
  createNet(name: string, pinRefs: string[]): Net {
    if (!name) throw new Error('Net name is required');
    // Check for duplicate net name
    for (const n of this.nets.values()) {
      if (n.name === name) throw new Error(`Duplicate net name: ${name}`);
    }

    // Validate pin refs
    for (const ref of pinRefs) {
      const [compId, pinId] = ref.split(':');
      const comp = this.components.get(compId);
      if (!comp) throw new Error(`Component not found: ${compId}`);
      const pin = comp.pins.find((p) => p.id === pinId);
      if (!pin) throw new Error(`Pin not found: ${pinId} on component ${compId}`);
      if (pin.netId) throw new Error(`Pin ${pin.name} on ${comp.refDes} is already connected to a net`);
    }

    const id = uid('net');
    const net: Net = { id, name, pinRefs: [...pinRefs] };
    this.nets.set(id, net);

    // Update pin netId references
    for (const ref of pinRefs) {
      const [compId, pinId] = ref.split(':');
      const comp = this.components.get(compId)!;
      const pin = comp.pins.find((p) => p.id === pinId)!;
      pin.netId = id;
    }

    return net;
  }

  /**
   * Add a pin to an existing net.
   */
  connectPin(netId: string, pinRef: string): Net {
    const net = this.nets.get(netId);
    if (!net) throw new Error(`Net not found: ${netId}`);

    const [compId, pinId] = pinRef.split(':');
    const comp = this.components.get(compId);
    if (!comp) throw new Error(`Component not found: ${compId}`);
    const pin = comp.pins.find((p) => p.id === pinId);
    if (!pin) throw new Error(`Pin not found: ${pinId}`);
    if (pin.netId) throw new Error(`Pin ${pin.name} is already connected to a net`);

    net.pinRefs.push(pinRef);
    pin.netId = netId;
    return net;
  }

  getNet(id: string): Net | undefined {
    return this.nets.get(id);
  }

  listNets(): Net[] {
    return [...this.nets.values()];
  }

  // ── Connectors (3D) ──────────────────────────────────────

  /**
   * Register a connector with a 3D position for harness routing.
   */
  addConnector(name: string, componentId: string, pinCount: number, position3D: [number, number, number]): Connector {
    const comp = this.components.get(componentId);
    if (!comp) throw new Error(`Component not found: ${componentId}`);
    if (pinCount <= 0) throw new Error('pinCount must be positive');

    const id = uid('conn');
    const connector: Connector = { id, name, componentId, pinCount, position3D };
    this.connectors.set(id, connector);
    return connector;
  }

  listConnectors(): Connector[] {
    return [...this.connectors.values()];
  }

  // ── Harness Routing ───────────────────────────────────────

  /**
   * Route a wire between two connectors through optional waypoints.
   */
  routeWire(
    netId: string,
    fromConnectorId: string,
    toConnectorId: string,
    opts?: { gauge?: number; color?: string; waypoints?: [number, number, number][] },
  ): WireSegment {
    const net = this.nets.get(netId);
    if (!net) throw new Error(`Net not found: ${netId}`);
    const fromConn = this.connectors.get(fromConnectorId);
    if (!fromConn) throw new Error(`Connector not found: ${fromConnectorId}`);
    const toConn = this.connectors.get(toConnectorId);
    if (!toConn) throw new Error(`Connector not found: ${toConnectorId}`);

    const gauge = opts?.gauge ?? 22;
    const color = opts?.color ?? WIRE_COLORS[this.wireColorIdx++ % WIRE_COLORS.length];

    // Build route: from → waypoints → to
    const waypoints: [number, number, number][] = [
      fromConn.position3D,
      ...(opts?.waypoints ?? []),
      toConn.position3D,
    ];

    // Calculate total length
    let length = 0;
    for (let i = 1; i < waypoints.length; i++) {
      const dx = waypoints[i][0] - waypoints[i - 1][0];
      const dy = waypoints[i][1] - waypoints[i - 1][1];
      const dz = waypoints[i][2] - waypoints[i - 1][2];
      length += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    const id = uid('wire');
    const wire: WireSegment = { id, netId, gauge, color, length, waypoints };
    this.wires.set(id, wire);
    return wire;
  }

  listWires(): WireSegment[] {
    return [...this.wires.values()];
  }

  /**
   * Create a harness bundle from multiple wires sharing a route.
   */
  createBundle(name: string, wireIds: string[], minBendRadius?: number): HarnessBundle {
    if (wireIds.length === 0) throw new Error('Bundle must contain at least one wire');

    const wires: WireSegment[] = [];
    for (const wid of wireIds) {
      const w = this.wires.get(wid);
      if (!w) throw new Error(`Wire not found: ${wid}`);
      wires.push(w);
    }

    // Bundle diameter = sum of individual wire diameters (simplified circle packing)
    let totalArea = 0;
    for (const w of wires) {
      const d = AWG_DIAMETERS[w.gauge] ?? 0.644; // default 22 AWG
      totalArea += Math.PI * (d / 2) ** 2;
    }
    const bundleDiameter = 2 * Math.sqrt(totalArea / Math.PI) * 1.3; // 30% packing factor

    // Use the route of the first wire as the bundle route (simplified)
    const route = wires[0].waypoints;

    const id = uid('bundle');
    const bundle: HarnessBundle = {
      id,
      name,
      wireIds: [...wireIds],
      minBendRadius: minBendRadius ?? bundleDiameter * 4, // 4x diameter rule
      bundleDiameter: Math.round(bundleDiameter * 100) / 100,
      route,
    };
    this.bundles.set(id, bundle);
    return bundle;
  }

  listBundles(): HarnessBundle[] {
    return [...this.bundles.values()];
  }

  /**
   * Flatten a harness into a 2D wiring diagram with total lengths.
   */
  flattenHarness(bundleId: string): { bundleName: string; wires: { netName: string; gauge: number; color: string; length: number }[] } {
    const bundle = this.bundles.get(bundleId);
    if (!bundle) throw new Error(`Bundle not found: ${bundleId}`);

    const wireDetails = bundle.wireIds.map((wid) => {
      const w = this.wires.get(wid)!;
      const net = this.nets.get(w.netId);
      return {
        netName: net?.name ?? w.netId,
        gauge: w.gauge,
        color: w.color,
        length: Math.round(w.length * 10) / 10,
      };
    });

    return { bundleName: bundle.name, wires: wireDetails };
  }

  // ── DRC ───────────────────────────────────────────────────

  /**
   * Run Design Rule Check on the schematic.
   */
  runDRC(): DRCResult {
    const errors: DRCError[] = [];
    const warnings: DRCWarning[] = [];

    // Check unconnected pins (power/input pins should be connected)
    for (const comp of this.components.values()) {
      for (const pin of comp.pins) {
        if (!pin.netId && (pin.type === 'power' || pin.type === 'input')) {
          errors.push({
            type: 'unconnected_pin',
            message: `${comp.refDes}.${pin.name} (${pin.type}) is unconnected`,
            componentIds: [comp.id],
          });
        }
      }
    }

    // Check for duplicate refDes
    const refDesMap = new Map<string, string[]>();
    for (const comp of this.components.values()) {
      const existing = refDesMap.get(comp.refDes) ?? [];
      existing.push(comp.id);
      refDesMap.set(comp.refDes, existing);
    }
    for (const [refDes, ids] of refDesMap) {
      if (ids.length > 1) {
        errors.push({
          type: 'duplicate_refdes',
          message: `Duplicate reference designator: ${refDes}`,
          componentIds: ids,
        });
      }
    }

    // Check missing footprints
    for (const comp of this.components.values()) {
      if (!comp.footprint) {
        warnings.push({
          type: 'missing_part_number',
          message: `${comp.refDes} has no footprint assigned`,
          ids: [comp.id],
        });
      }
    }

    // Check single-pin nets
    for (const net of this.nets.values()) {
      if (net.pinRefs.length < 2) {
        warnings.push({
          type: 'single_pin_net',
          message: `Net "${net.name}" has only ${net.pinRefs.length} pin(s)`,
          ids: [net.id],
        });
      }
    }

    // Check unused nets (no pins)
    for (const net of this.nets.values()) {
      if (net.pinRefs.length === 0) {
        warnings.push({
          type: 'unused_net',
          message: `Net "${net.name}" has no connections`,
          ids: [net.id],
        });
      }
    }

    return { passed: errors.length === 0, errors, warnings };
  }

  // ── BOM ───────────────────────────────────────────────────

  /**
   * Generate BOM from schematic components.
   * Groups by value + category + partNumber.
   */
  generateBOM(): ElectricalBOMItem[] {
    const groups = new Map<string, ElectricalBOMItem>();

    for (const comp of this.components.values()) {
      // Skip wires/cables — they're handled by harness
      if (comp.category === 'wire' || comp.category === 'cable') continue;

      const key = `${comp.category}|${comp.value}|${comp.partNumber ?? ''}|${comp.footprint ?? ''}`;
      const existing = groups.get(key);
      if (existing) {
        existing.quantity++;
      } else {
        groups.set(key, {
          refDes: comp.refDes,
          value: comp.value,
          category: comp.category,
          partNumber: comp.partNumber ?? '',
          footprint: comp.footprint ?? '',
          quantity: 1,
        });
      }
    }

    return [...groups.values()].sort((a, b) => a.refDes.localeCompare(b.refDes));
  }

  // ── Netlist Export ────────────────────────────────────────

  /**
   * Export netlist in the specified format.
   */
  exportNetlist(format: NetlistFormat): string {
    if (format === 'json') {
      return JSON.stringify(
        {
          components: this.listComponents().map((c) => ({
            refDes: c.refDes,
            value: c.value,
            footprint: c.footprint,
            pins: c.pins.map((p) => ({ name: p.name, net: this.nets.get(p.netId ?? '')?.name ?? '' })),
          })),
          nets: this.listNets().map((n) => ({
            name: n.name,
            pins: n.pinRefs.map((ref) => {
              const [compId, pinId] = ref.split(':');
              const comp = this.components.get(compId);
              const pin = comp?.pins.find((p) => p.id === pinId);
              return `${comp?.refDes ?? compId}.${pin?.name ?? pinId}`;
            }),
          })),
        },
        null,
        2,
      );
    }

    if (format === 'spice') {
      const lines: string[] = ['* SPICE Netlist', `* Generated ${new Date().toISOString()}`, ''];
      for (const comp of this.components.values()) {
        const pinNets = comp.pins.map((p) => this.nets.get(p.netId ?? '')?.name ?? '0');
        lines.push(`${comp.refDes} ${pinNets.join(' ')} ${comp.value}`);
      }
      lines.push('', '.end');
      return lines.join('\n');
    }

    // KiCad format
    const lines: string[] = [
      '(export (version "E")',
      '  (components',
    ];
    for (const comp of this.components.values()) {
      lines.push(`    (comp (ref "${comp.refDes}")`);
      lines.push(`      (value "${comp.value}")`);
      if (comp.footprint) lines.push(`      (footprint "${comp.footprint}")`);
      lines.push('    )');
    }
    lines.push('  )');
    lines.push('  (nets');
    for (const net of this.nets.values()) {
      lines.push(`    (net (code "${net.id}") (name "${net.name}")`);
      for (const ref of net.pinRefs) {
        const [compId, pinId] = ref.split(':');
        const comp = this.components.get(compId);
        const pin = comp?.pins.find((p) => p.id === pinId);
        lines.push(`      (node (ref "${comp?.refDes}") (pin "${pin?.name}"))`);
      }
      lines.push('    )');
    }
    lines.push('  )');
    lines.push(')');
    return lines.join('\n');
  }

  // ── Helpers ───────────────────────────────────────────────

  private autoRefDes(category: ComponentCategory): string {
    const prefixMap: Record<string, string> = {
      resistor: 'R',
      capacitor: 'C',
      inductor: 'L',
      connector: 'J',
      ic: 'U',
      switch: 'SW',
      relay: 'K',
      diode: 'D',
      transistor: 'Q',
      fuse: 'F',
      sensor: 'SN',
      motor: 'M',
      terminal_block: 'TB',
      wire: 'W',
      cable: 'CBL',
      other: 'X',
    };
    const prefix = prefixMap[category] ?? 'X';
    const count = (this.nextRefDesCounters.get(prefix) ?? 0) + 1;
    this.nextRefDesCounters.set(prefix, count);
    return `${prefix}${count}`;
  }
}
