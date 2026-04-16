/**
 * Electrical Workbench Types — Doc 02 §8
 *
 * Schematic components, nets, connectors, harness routing,
 * and BOM integration for electrical design.
 */

/** Component category. */
export type ComponentCategory =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'connector'
  | 'ic'
  | 'switch'
  | 'relay'
  | 'diode'
  | 'transistor'
  | 'fuse'
  | 'sensor'
  | 'motor'
  | 'terminal_block'
  | 'wire'
  | 'cable'
  | 'other';

/** Pin type. */
export type PinType = 'input' | 'output' | 'power' | 'ground' | 'bidirectional' | 'passive';

/** A component pin. */
export interface Pin {
  id: string;
  name: string;
  type: PinType;
  /** Net this pin is connected to (undefined if unconnected). */
  netId?: string;
}

/** A schematic component. */
export interface SchematicComponent {
  id: string;
  /** Reference designator (e.g., R1, C3, U2). */
  refDes: string;
  /** Component name/value (e.g., "10kΩ", "100nF", "STM32F4"). */
  value: string;
  category: ComponentCategory;
  /** Manufacturer part number. */
  partNumber?: string;
  /** Footprint name (e.g., "0805", "DIP-8", "LQFP-64"). */
  footprint?: string;
  /** Pin definitions. */
  pins: Pin[];
  /** Position on schematic [x, y]. */
  position: [number, number];
}

/** A net (electrical connection). */
export interface Net {
  id: string;
  name: string;
  /** Pin references [componentId:pinId]. */
  pinRefs: string[];
  /** Net class (for DRC rules). */
  netClass?: string;
}

/** Connector definition for harness. */
export interface Connector {
  id: string;
  name: string;
  /** Associated component ID. */
  componentId: string;
  /** Number of pins. */
  pinCount: number;
  /** 3D position for harness routing [x, y, z] in mm. */
  position3D: [number, number, number];
}

/** Wire segment in a harness. */
export interface WireSegment {
  id: string;
  netId: string;
  /** Wire gauge (AWG). */
  gauge: number;
  /** Color code. */
  color: string;
  /** Length in mm. */
  length: number;
  /** Route waypoints [[x,y,z], ...] in mm. */
  waypoints: [number, number, number][];
}

/** 3D harness bundle. */
export interface HarnessBundle {
  id: string;
  name: string;
  /** Wire segment IDs in this bundle. */
  wireIds: string[];
  /** Minimum bend radius in mm. */
  minBendRadius: number;
  /** Total bundle diameter in mm. */
  bundleDiameter: number;
  /** Route waypoints [[x,y,z], ...] in mm. */
  route: [number, number, number][];
}

/** BOM entry for electrical component. */
export interface ElectricalBOMItem {
  refDes: string;
  value: string;
  category: ComponentCategory;
  partNumber: string;
  footprint: string;
  quantity: number;
}

/** Design Rule Check result. */
export interface DRCResult {
  passed: boolean;
  errors: DRCError[];
  warnings: DRCWarning[];
}

export interface DRCError {
  type: 'unconnected_pin' | 'short_circuit' | 'missing_footprint' | 'duplicate_refdes';
  message: string;
  componentIds: string[];
}

export interface DRCWarning {
  type: 'unused_net' | 'single_pin_net' | 'missing_part_number';
  message: string;
  ids: string[];
}

/** Netlist export format. */
export type NetlistFormat = 'kicad' | 'spice' | 'json';
