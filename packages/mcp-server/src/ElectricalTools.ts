/**
 * Electrical Workbench Tool Registration — Doc 02 §8, M3.7
 *
 * MCP tools for electrical design: components, nets, connectors,
 * harness routing, DRC, BOM, and netlist export.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { ElectricalEngine } from '@mcp-cad/workbench-electrical';
import type { ComponentCategory, PinType, NetlistFormat } from '@mcp-cad/workbench-electrical';

const elec = new ElectricalEngine();
elec.initialize({});

export function createElectricalTools(): MCPToolDefinition[] {
  return [
    {
      name: 'electrical.add_component',
      description: 'Add a schematic component (resistor, IC, connector, etc.) with pins',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['resistor', 'capacitor', 'inductor', 'connector', 'ic', 'switch', 'relay', 'diode', 'transistor', 'fuse', 'sensor', 'motor', 'terminal_block', 'other'], description: 'Component category' },
          value: { type: 'string', description: 'Component value (e.g. "10kΩ", "STM32F4")' },
          pins: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, type: { type: 'string', enum: ['input', 'output', 'power', 'ground', 'bidirectional', 'passive'] } }, required: ['name', 'type'] }, description: 'Pin definitions' },
          refDes: { type: 'string', description: 'Reference designator (auto-assigned if omitted)' },
          partNumber: { type: 'string', description: 'Manufacturer part number' },
          footprint: { type: 'string', description: 'PCB footprint name' },
        },
        required: ['category', 'value', 'pins'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async (input) => {
        return elec.addComponent(
          input.category as ComponentCategory,
          input.value as string,
          (input.pins as { name: string; type: PinType }[]),
          {
            refDes: input.refDes as string | undefined,
            partNumber: input.partNumber as string | undefined,
            footprint: input.footprint as string | undefined,
          },
        );
      },
    },
    {
      name: 'electrical.create_net',
      description: 'Create an electrical net connecting component pins',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Net name (e.g. "VCC", "GND", "SPI_CLK")' },
          pinRefs: { type: 'array', items: { type: 'string' }, description: 'Pin references as "componentId:pinId"' },
        },
        required: ['name', 'pinRefs'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async (input) => {
        return elec.createNet(input.name as string, input.pinRefs as string[]);
      },
    },
    {
      name: 'electrical.add_connector',
      description: 'Register a connector with a 3D position for harness routing',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Connector name' },
          componentId: { type: 'string', description: 'Associated schematic component ID' },
          pinCount: { type: 'number', description: 'Number of pins' },
          position3D: { type: 'array', items: { type: 'number' }, description: '3D position [x,y,z] in mm' },
        },
        required: ['name', 'componentId', 'pinCount', 'position3D'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async (input) => {
        return elec.addConnector(
          input.name as string,
          input.componentId as string,
          input.pinCount as number,
          input.position3D as [number, number, number],
        );
      },
    },
    {
      name: 'electrical.route_wire',
      description: 'Route a wire between two connectors for 3D harness',
      inputSchema: {
        type: 'object',
        properties: {
          netId: { type: 'string', description: 'Net ID' },
          fromConnectorId: { type: 'string', description: 'Source connector ID' },
          toConnectorId: { type: 'string', description: 'Destination connector ID' },
          gauge: { type: 'number', description: 'Wire gauge (AWG), default 22' },
          color: { type: 'string', description: 'Wire color' },
          waypoints: { type: 'array', items: { type: 'array', items: { type: 'number' } }, description: 'Route waypoints [[x,y,z], ...]' },
        },
        required: ['netId', 'fromConnectorId', 'toConnectorId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async (input) => {
        return elec.routeWire(
          input.netId as string,
          input.fromConnectorId as string,
          input.toConnectorId as string,
          {
            gauge: input.gauge as number | undefined,
            color: input.color as string | undefined,
            waypoints: input.waypoints as [number, number, number][] | undefined,
          },
        );
      },
    },
    {
      name: 'electrical.harness_flatten',
      description: 'Flatten a harness bundle into a 2D wiring diagram with lengths',
      inputSchema: {
        type: 'object',
        properties: {
          bundleId: { type: 'string', description: 'Harness bundle ID' },
        },
        required: ['bundleId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async (input) => {
        return elec.flattenHarness(input.bundleId as string);
      },
    },
    {
      name: 'electrical.run_drc',
      description: 'Run Design Rule Check on the electrical schematic',
      inputSchema: {
        type: 'object',
        properties: {},
        required: [],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async () => {
        return elec.runDRC();
      },
    },
    {
      name: 'electrical.bom',
      description: 'Generate BOM from electrical schematic components',
      inputSchema: {
        type: 'object',
        properties: {},
        required: [],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async () => {
        return elec.generateBOM();
      },
    },
    {
      name: 'electrical.export',
      description: 'Export netlist in KiCad, SPICE, or JSON format',
      inputSchema: {
        type: 'object',
        properties: {
          format: { type: 'string', enum: ['kicad', 'spice', 'json'], description: 'Export format' },
        },
        required: ['format'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-electrical',
      version: '0.1.0',
      handler: async (input) => {
        const netlist = elec.exportNetlist(input.format as NetlistFormat);
        return { format: input.format, content: netlist, lines: netlist.split('\n').length };
      },
    },
  ];
}
