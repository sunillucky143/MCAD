/**
 * Sketch Tool Registration — Doc 03 §2.1, Doc 03 §2.2
 *
 * Registers MCP tools for sketch operations and feature.add_extrude.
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
    throw new Error(`API error: ${(err as { detail?: string }).detail || res.statusText}`);
  }
  return res.json();
}

async function apiGet(path: string): Promise<unknown> {
  const res = await fetch(`${GEOMETRY_API}${path}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`API error: ${(err as { detail?: string }).detail || res.statusText}`);
  }
  return res.json();
}

export function createSketchTools(): MCPToolDefinition[] {
  return [
    {
      name: 'sketch.create',
      description: 'Create a new 2D sketch on a plane',
      inputSchema: {
        type: 'object',
        properties: {
          planeId: { type: 'string', description: 'Plane to sketch on (XY, XZ, YZ)', default: 'XY' },
        },
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'constraint-solver',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/create', input);
      },
    },
    {
      name: 'sketch.add_line',
      description: 'Add a line segment to a sketch',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string' },
          x1: { type: 'number' }, y1: { type: 'number' },
          x2: { type: 'number' }, y2: { type: 'number' },
        },
        required: ['sketchId', 'x1', 'y1', 'x2', 'y2'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'constraint-solver',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/add-line', input);
      },
    },
    {
      name: 'sketch.add_rectangle',
      description: 'Add a rectangle to a sketch (returns 4 line entity IDs)',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string' },
          x: { type: 'number', description: 'Bottom-left X' },
          y: { type: 'number', description: 'Bottom-left Y' },
          width: { type: 'number' },
          height: { type: 'number' },
        },
        required: ['sketchId', 'x', 'y', 'width', 'height'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'constraint-solver',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/add-rectangle', input);
      },
    },
    {
      name: 'sketch.add_circle',
      description: 'Add a circle to a sketch',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string' },
          cx: { type: 'number' }, cy: { type: 'number' },
          r: { type: 'number' },
        },
        required: ['sketchId', 'cx', 'cy', 'r'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'constraint-solver',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/add-circle', input);
      },
    },
    {
      name: 'sketch.get_dof',
      description: 'Get remaining degrees of freedom for a sketch',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string' },
        },
        required: ['sketchId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'constraint-solver',
      version: '0.1.0',
      handler: async (input) => {
        const sketchId = input.sketchId as string;
        return apiGet(`/sketch/${sketchId}/dof`);
      },
    },
    {
      name: 'sketch.close',
      description: 'Finalize a sketch for feature operations',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string' },
        },
        required: ['sketchId'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'constraint-solver',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/close', input);
      },
    },
    {
      name: 'feature.add_extrude',
      description: 'Extrude a closed sketch into a 3D solid (Doc 03 §2.2)',
      inputSchema: {
        type: 'object',
        properties: {
          sketchId: { type: 'string', description: 'Closed sketch to extrude' },
          depth: { type: 'number', description: 'Extrusion depth in mm' },
        },
        required: ['sketchId', 'depth'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        return apiFetch('/sketch/extrude', input);
      },
    },
  ];
}
