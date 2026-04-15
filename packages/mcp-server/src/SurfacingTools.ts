/**
 * Surfacing Tool Registration — Doc 02 §8.1, M2.3.7
 *
 * MCP tools for surfacing: boundary, freeform NURBS, thicken, trim, flatten.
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
    throw new Error(`Surfacing API error: ${(err as { detail?: string }).detail}`);
  }
  return res.json();
}

export function createSurfacingTools(): MCPToolDefinition[] {
  return [
    {
      name: 'surface.boundary',
      description: 'Create a boundary surface from 3-4 edge curve handles',
      inputSchema: {
        type: 'object',
        properties: {
          edgeHandles: {
            type: 'array',
            items: { type: 'string' },
            description: 'Shape handles of 3-4 edge curves',
          },
        },
        required: ['edgeHandles'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-surfacing',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/surface/boundary', { edgeHandles: input.edgeHandles });
      },
    },
    {
      name: 'surface.freeform',
      description: 'Create a freeform NURBS surface from a grid of control points',
      inputSchema: {
        type: 'object',
        properties: {
          controlPoints: {
            type: 'array',
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  x: { type: 'number' },
                  y: { type: 'number' },
                  z: { type: 'number' },
                },
                required: ['x', 'y', 'z'],
              },
            },
            description: 'Grid of control points [rows][cols]',
          },
          degreeU: { type: 'number', description: 'Degree in U direction (default 3)' },
          degreeV: { type: 'number', description: 'Degree in V direction (default 3)' },
          knotsU: { type: 'array', items: { type: 'number' } },
          knotsV: { type: 'array', items: { type: 'number' } },
        },
        required: ['controlPoints', 'knotsU', 'knotsV'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-surfacing',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/surface/nurbs', input as Record<string, unknown>);
      },
    },
    {
      name: 'surface.thicken',
      description: 'Thicken a surface into a solid body with uniform thickness',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Surface shape handle' },
          thickness: { type: 'number', description: 'Thickness in mm' },
          direction: {
            type: 'string',
            enum: ['both', 'normal', 'reverse'],
            description: 'Thicken direction (default both)',
          },
        },
        required: ['shapeHandle', 'thickness'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-surfacing',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/surface/thicken', {
          shapeHandle: input.shapeHandle,
          thickness: input.thickness,
          direction: (input.direction as string) || 'both',
        });
      },
    },
    {
      name: 'surface.trim',
      description: 'Trim a surface using another shape (boolean common)',
      inputSchema: {
        type: 'object',
        properties: {
          surfaceHandle: { type: 'string', description: 'Surface to trim' },
          toolHandle: { type: 'string', description: 'Trimming tool shape' },
        },
        required: ['surfaceHandle', 'toolHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-surfacing',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/surface/trim', input as Record<string, unknown>);
      },
    },
    {
      name: 'surface.flatten',
      description: 'Flatten a surface to an approximate 2D pattern',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Surface to flatten' },
        },
        required: ['shapeHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-surfacing',
      version: '0.1.0',
      handler: async (input) => {
        return callApi('/surface/flatten', { shapeHandle: input.shapeHandle });
      },
    },
  ];
}
