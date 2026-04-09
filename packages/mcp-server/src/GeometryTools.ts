/**
 * Geometry Tool Registration — Doc 02 §2.2, Doc 03 §2.2
 *
 * Registers MCP tools for geometry operations.
 * Each tool proxies to the Python Geometry Kernel API server.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';

const GEOMETRY_API = 'http://127.0.0.1:9876';

async function geometryFetch(path: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${GEOMETRY_API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`Geometry API error: ${(err as { detail?: string }).detail || res.statusText}`);
  }
  return res.json();
}

async function geometryGet(path: string): Promise<unknown> {
  const res = await fetch(`${GEOMETRY_API}${path}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`Geometry API error: ${(err as { detail?: string }).detail || res.statusText}`);
  }
  return res.json();
}

export function createGeometryTools(): MCPToolDefinition[] {
  return [
    // --- Primitives ---
    {
      name: 'geometry.create_box',
      description: 'Create a box primitive with given width, height, and depth (mm)',
      inputSchema: {
        type: 'object',
        properties: {
          width: { type: 'number', description: 'Width in mm' },
          height: { type: 'number', description: 'Height in mm' },
          depth: { type: 'number', description: 'Depth in mm' },
        },
        required: ['width', 'height', 'depth'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        const result = await geometryFetch('/geometry/create-box', input);
        return result;
      },
    },
    {
      name: 'geometry.create_cylinder',
      description: 'Create a cylinder primitive with given radius and height (mm)',
      inputSchema: {
        type: 'object',
        properties: {
          radius: { type: 'number', description: 'Radius in mm' },
          height: { type: 'number', description: 'Height in mm' },
        },
        required: ['radius', 'height'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return geometryFetch('/geometry/create-cylinder', input);
      },
    },
    {
      name: 'geometry.create_sphere',
      description: 'Create a sphere primitive with given radius (mm)',
      inputSchema: {
        type: 'object',
        properties: {
          radius: { type: 'number', description: 'Radius in mm' },
        },
        required: ['radius'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return geometryFetch('/geometry/create-sphere', input);
      },
    },

    // --- Boolean ---
    {
      name: 'geometry.boolean',
      description: 'Perform boolean operation (union/subtract/intersect) on two shapes',
      inputSchema: {
        type: 'object',
        properties: {
          shapeA: { type: 'string', description: 'Handle of first shape' },
          shapeB: { type: 'string', description: 'Handle of second shape' },
          operation: { type: 'string', enum: ['union', 'subtract', 'intersect'] },
        },
        required: ['shapeA', 'shapeB', 'operation'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return geometryFetch('/geometry/boolean', input);
      },
    },

    // --- Modifications ---
    {
      name: 'geometry.fillet',
      description: 'Apply fillet to specified edges of a shape',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          edgeIndices: { type: 'array', items: { type: 'number' } },
          radius: { type: 'number', description: 'Fillet radius in mm' },
        },
        required: ['shapeHandle', 'edgeIndices', 'radius'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return geometryFetch('/geometry/fillet', input);
      },
    },

    // --- Tessellation ---
    {
      name: 'geometry.tessellate',
      description: 'Tessellate a shape into triangle mesh for rendering (vertices, normals, indices)',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string', description: 'Shape handle to tessellate' },
          lod: { type: 'string', enum: ['high', 'medium', 'low'], description: 'Level of detail' },
        },
        required: ['shapeHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'tessellation-svc',
      version: '0.1.0',
      handler: async (input) => {
        return geometryFetch('/geometry/tessellate', input);
      },
    },

    // --- Query ---
    {
      name: 'geometry.get_mass_properties',
      description: 'Get mass properties (volume, surface area, center of gravity) of a shape',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
        },
        required: ['shapeHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        const handle = input.shapeHandle as string;
        return geometryGet(`/geometry/${handle}/mass-properties`);
      },
    },
    {
      name: 'geometry.get_bounding_box',
      description: 'Get bounding box (min/max coordinates) of a shape',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
        },
        required: ['shapeHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        const handle = input.shapeHandle as string;
        return geometryGet(`/geometry/${handle}/bounding-box`);
      },
    },
  ];
}
