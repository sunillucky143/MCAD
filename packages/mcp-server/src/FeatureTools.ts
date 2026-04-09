/**
 * Feature Tool Registration — Doc 02 §2.2, Doc 03 §MCP Tools
 *
 * M1.1 feature set: revolve, sweep, loft, chamfer, offset,
 * pattern_linear, pattern_circular, mirror, hole_wizard.
 * Each tool proxies to the Python Geometry Kernel API server.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';

const GEOMETRY_API = 'http://127.0.0.1:9876';

async function apiFetch(path: string, body: Record<string, unknown>): Promise<unknown> {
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

export function createFeatureTools(): MCPToolDefinition[] {
  return [
    // --- Revolve ---
    {
      name: 'feature.add_revolve',
      description: 'Revolve a closed sketch around an axis by a given angle (degrees)',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string', description: 'Closed sketch to revolve' },
          axis: { type: 'string', enum: ['X', 'Y', 'Z'], description: 'Rotation axis' },
          angle: { type: 'number', description: 'Angle in degrees (default 360)' },
        },
        required: ['sketchId'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/revolve', input);
      },
    },

    // --- Sweep ---
    {
      name: 'feature.add_sweep',
      description: 'Sweep a circle profile along a straight line path to create a pipe',
      inputSchema: {
        type: 'object',
        properties: {
          radius: { type: 'number', description: 'Circle profile radius in mm' },
          startX: { type: 'number' }, startY: { type: 'number' }, startZ: { type: 'number' },
          endX: { type: 'number' }, endY: { type: 'number' }, endZ: { type: 'number' },
        },
        required: ['radius'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/sweep', input);
      },
    },

    // --- Loft ---
    {
      name: 'feature.add_loft',
      description: 'Loft through multiple circle profiles to create a smooth solid',
      inputSchema: {
        type: 'object',
        properties: {
          profiles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                cx: { type: 'number' }, cy: { type: 'number' }, cz: { type: 'number' },
                radius: { type: 'number' },
                normalX: { type: 'number' }, normalY: { type: 'number' }, normalZ: { type: 'number' },
              },
              required: ['radius'],
            },
            description: 'Array of circle profile definitions',
          },
        },
        required: ['profiles'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/loft', input);
      },
    },

    // --- Chamfer ---
    {
      name: 'geometry.chamfer',
      description: 'Apply chamfer to specified edges of a shape',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          edgeIndices: { type: 'array', items: { type: 'number' } },
          distance: { type: 'number', description: 'Chamfer distance in mm' },
        },
        required: ['shapeHandle', 'edgeIndices', 'distance'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/chamfer', input);
      },
    },

    // --- Offset ---
    {
      name: 'geometry.offset',
      description: 'Offset all faces of a solid by a distance (positive=expand, negative=shrink)',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          distance: { type: 'number', description: 'Offset distance in mm' },
        },
        required: ['shapeHandle', 'distance'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/offset', input);
      },
    },

    // --- Pattern Linear ---
    {
      name: 'feature.add_pattern_linear',
      description: 'Create a linear pattern by copying a shape along a direction',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          directionX: { type: 'number' }, directionY: { type: 'number' }, directionZ: { type: 'number' },
          count: { type: 'number', description: 'Total number of copies including original' },
          spacing: { type: 'number', description: 'Distance between copies in mm' },
        },
        required: ['shapeHandle', 'count', 'spacing'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/pattern-linear', input);
      },
    },

    // --- Pattern Circular ---
    {
      name: 'feature.add_pattern_circular',
      description: 'Create a circular pattern by rotating a shape around an axis',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          axis: { type: 'string', enum: ['X', 'Y', 'Z'] },
          count: { type: 'number', description: 'Number of evenly-spaced copies around 360 degrees' },
        },
        required: ['shapeHandle', 'count'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/pattern-circular', input);
      },
    },

    // --- Mirror ---
    {
      name: 'feature.add_mirror',
      description: 'Mirror a shape across a coordinate plane and fuse with original',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          plane: { type: 'string', enum: ['XY', 'YZ', 'XZ'], description: 'Mirror plane' },
        },
        required: ['shapeHandle', 'plane'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/mirror', input);
      },
    },

    // --- Hole Wizard ---
    {
      name: 'feature.add_hole',
      description: 'Create a hole on a face of a shape (through or blind)',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          faceIndex: { type: 'number', description: 'Index of face to place hole on' },
          x: { type: 'number', description: 'X offset on face (default 0)' },
          y: { type: 'number', description: 'Y offset on face (default 0)' },
          holeType: { type: 'string', enum: ['through', 'blind'] },
          diameter: { type: 'number', description: 'Hole diameter in mm' },
          depth: { type: 'number', description: 'Depth in mm (blind holes only)' },
        },
        required: ['shapeHandle', 'faceIndex', 'diameter'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/geometry/hole-wizard', input);
      },
    },
  ];
}
