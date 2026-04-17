/**
 * Piping Workbench Tool Registration — Doc 02 §8, M4.3.5
 *
 * MCP tools for piping: specs, runs, fittings, ISO drawings, BOM.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { PipingEngine } from '@mcp-cad/workbench-piping';
import type { PipeSchedule, PipeMaterial, FittingType, ConnectionType, Point3D } from '@mcp-cad/workbench-piping';

const piping = new PipingEngine();
piping.initialize({});

export function createPipingTools(): MCPToolDefinition[] {
  return [
    {
      name: 'piping.create_spec',
      description: 'Create a pipe specification (NPS, schedule, material)',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Spec name (e.g. "2\\" CS Sch40")' },
          nominalSize: { type: 'number', description: 'NPS in inches (0.5, 1, 2, 3, 4, 6, 8, 10, 12)' },
          schedule: { type: 'string', enum: ['5', '10', '40', '80', '160', 'XXS'], description: 'Pipe schedule' },
          material: { type: 'string', enum: ['carbon_steel', 'stainless_304', 'stainless_316', 'copper', 'pvc', 'cpvc'], description: 'Pipe material' },
          connectionType: { type: 'string', enum: ['butt_weld', 'socket_weld', 'threaded', 'flanged'], description: 'Connection type' },
        },
        required: ['name', 'nominalSize', 'schedule', 'material'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-piping',
      version: '0.1.0',
      handler: async (input) => {
        return piping.createSpec(
          input.name as string,
          input.nominalSize as number,
          input.schedule as PipeSchedule,
          input.material as PipeMaterial,
          input.connectionType as ConnectionType | undefined,
        );
      },
    },
    {
      name: 'piping.add_run',
      description: 'Create a pipe run with waypoints (auto-inserts fittings at bends)',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Run name' },
          specId: { type: 'string', description: 'Pipe spec ID' },
          waypoints: { type: 'array', items: { type: 'array', items: { type: 'number' } }, description: 'Route waypoints [[x,y,z], ...] in mm' },
        },
        required: ['name', 'specId', 'waypoints'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-piping',
      version: '0.1.0',
      handler: async (input) => {
        return piping.createRun(
          input.name as string,
          input.specId as string,
          input.waypoints as Point3D[],
        );
      },
    },
    {
      name: 'piping.add_fitting',
      description: 'Add a fitting (tee, valve, reducer, flange) to a pipe run',
      inputSchema: {
        type: 'object',
        properties: {
          runId: { type: 'string', description: 'Pipe run ID' },
          type: { type: 'string', enum: ['elbow_90', 'elbow_45', 'tee', 'reducer', 'cap', 'flange', 'coupling', 'valve_gate', 'valve_ball', 'valve_check'], description: 'Fitting type' },
          position: { type: 'array', items: { type: 'number' }, description: 'Position [x,y,z] in mm' },
          secondarySize: { type: 'number', description: 'Secondary NPS for reducers' },
        },
        required: ['runId', 'type', 'position'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-piping',
      version: '0.1.0',
      handler: async (input) => {
        return piping.addFitting(
          input.runId as string,
          input.type as FittingType,
          input.position as Point3D,
          { secondarySize: input.secondarySize as number | undefined },
        );
      },
    },
    {
      name: 'piping.iso_drawing',
      description: 'Generate an isometric drawing for a pipe run',
      inputSchema: {
        type: 'object',
        properties: {
          runId: { type: 'string', description: 'Pipe run ID' },
        },
        required: ['runId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-piping',
      version: '0.1.0',
      handler: async (input) => {
        return piping.generateISO(input.runId as string);
      },
    },
    {
      name: 'piping.bom',
      description: 'Generate piping BOM (pipe lengths + fittings)',
      inputSchema: {
        type: 'object',
        properties: {
          runId: { type: 'string', description: 'Pipe run ID (omit for all runs)' },
        },
        required: [],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-piping',
      version: '0.1.0',
      handler: async (input) => {
        return piping.generateBOM(input.runId as string | undefined);
      },
    },
  ];
}
