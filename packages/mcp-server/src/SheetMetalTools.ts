/**
 * Sheet Metal Tool Registration — Doc 02 §8.1, M2.1.8
 *
 * MCP tools for sheet metal operations: base flange, bend, edge flange,
 * hem, unfold (flat pattern), and cut.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';

const GEOMETRY_API = process.env.GEOMETRY_API_URL || 'http://127.0.0.1:9876';

async function callApi(path: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${GEOMETRY_API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`Sheet metal API error: ${(err as { detail?: string }).detail}`);
  }
  return res.json();
}

export function createSheetMetalTools(): MCPToolDefinition[] {
  return [
    {
      name: 'sheetmetal.base_flange',
      description: 'Create a flat sheet (base flange) with specified width, length, and thickness',
      inputSchema: {
        type: 'object',
        properties: {
          width: { type: 'number', description: 'Sheet width in mm' },
          length: { type: 'number', description: 'Sheet length in mm' },
          thickness: { type: 'number', description: 'Sheet thickness in mm' },
        },
        required: ['width', 'length', 'thickness'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-sheet-metal',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/sheetmetal/base-flange', {
          width: input.width as number,
          length: input.length as number,
          thickness: input.thickness as number,
        });
      },
    },
    {
      name: 'sheetmetal.bend',
      description: 'Bend a sheet metal part along a line at a given position and angle',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Handle of the sheet metal shape' },
          position: { type: 'number', description: 'Bend line position along X (mm)' },
          angle: { type: 'number', description: 'Bend angle in degrees (1-180)' },
          radius: { type: 'number', description: 'Inside bend radius in mm' },
          kFactor: { type: 'number', description: 'K-factor for bend allowance (0-1)' },
          direction: { type: 'string', enum: ['up', 'down'], description: 'Bend direction' },
        },
        required: ['shapeHandle', 'position', 'angle', 'radius', 'kFactor'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-sheet-metal',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/sheetmetal/bend', {
          shapeHandle: input.shapeHandle as string,
          position: input.position as number,
          angle: input.angle as number,
          radius: input.radius as number,
          kFactor: input.kFactor as number,
          direction: (input.direction as string) || 'up',
        });
      },
    },
    {
      name: 'sheetmetal.edge_flange',
      description: 'Add an edge flange to a sheet metal part at a specified edge',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Handle of the sheet metal shape' },
          edgeIndex: { type: 'number', description: 'Index of the edge to add flange to' },
          length: { type: 'number', description: 'Flange length in mm' },
          angle: { type: 'number', description: 'Flange angle in degrees (default 90)' },
          bendRadius: { type: 'number', description: 'Bend radius in mm (default 1.0)' },
          thickness: { type: 'number', description: 'Sheet thickness in mm (default 1.0)' },
        },
        required: ['shapeHandle', 'edgeIndex', 'length'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-sheet-metal',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/sheetmetal/edge-flange', {
          shapeHandle: input.shapeHandle as string,
          edgeIndex: input.edgeIndex as number,
          length: input.length as number,
          angle: (input.angle as number) || 90,
          bendRadius: (input.bendRadius as number) || 1.0,
          thickness: (input.thickness as number) || 1.0,
        });
      },
    },
    {
      name: 'sheetmetal.hem',
      description: 'Add a hem (folded edge) to a sheet metal part — closed, open, or teardrop',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Handle of the sheet metal shape' },
          edgeIndex: { type: 'number', description: 'Index of the edge to hem' },
          hemType: { type: 'string', enum: ['closed', 'open', 'teardrop'], description: 'Hem type' },
          length: { type: 'number', description: 'Hem fold length in mm' },
          gap: { type: 'number', description: 'Gap for open hem in mm' },
          thickness: { type: 'number', description: 'Sheet thickness in mm' },
        },
        required: ['shapeHandle', 'edgeIndex'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-sheet-metal',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/sheetmetal/hem', {
          shapeHandle: input.shapeHandle as string,
          edgeIndex: input.edgeIndex as number,
          hemType: (input.hemType as string) || 'closed',
          length: (input.length as number) || 4.0,
          gap: (input.gap as number) || 0,
          thickness: (input.thickness as number) || 1.0,
        });
      },
    },
    {
      name: 'sheetmetal.unfold',
      description: 'Unfold a sheet metal part into a flat pattern with bend lines',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Handle of the sheet metal shape' },
          bends: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                angle: { type: 'number' },
                radius: { type: 'number' },
                kFactor: { type: 'number' },
                position: { type: 'number' },
                direction: { type: 'string', enum: ['up', 'down'] },
              },
            },
            description: 'List of bend definitions',
          },
          thickness: { type: 'number', description: 'Sheet thickness in mm' },
          kFactor: { type: 'number', description: 'Default K-factor' },
        },
        required: ['shapeHandle', 'bends', 'thickness', 'kFactor'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-sheet-metal',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/sheetmetal/unfold', {
          shapeHandle: input.shapeHandle as string,
          bends: input.bends as Record<string, unknown>[],
          thickness: input.thickness as number,
          kFactor: input.kFactor as number,
        });
      },
    },
    {
      name: 'sheetmetal.cut',
      description: 'Cut through a sheet metal part using another shape (punch/notch)',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Handle of the sheet metal shape' },
          cutHandle: { type: 'string', description: 'Handle of the cutter shape' },
        },
        required: ['shapeHandle', 'cutHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-sheet-metal',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/sheetmetal/cut', {
          shapeHandle: input.shapeHandle as string,
          cutHandle: input.cutHandle as string,
        });
      },
    },
  ];
}
