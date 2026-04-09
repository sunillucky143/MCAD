/**
 * Import/Export Tool Registration — Doc 02 §2.2, Doc 03 §2.4
 *
 * MCP tools for STEP/IGES import and STEP/STL/DXF export.
 * Each tool proxies to the Python Geometry Kernel API server.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';

const GEOMETRY_API = 'http://127.0.0.1:9876';

async function geometryGet(path: string): Promise<unknown> {
  const res = await fetch(`${GEOMETRY_API}${path}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`Geometry API error: ${(err as { detail?: string }).detail || res.statusText}`);
  }
  return res.json();
}

export function createImportExportTools(): MCPToolDefinition[] {
  return [
    {
      name: 'import.step',
      description: 'Import a STEP file into the geometry kernel',
      inputSchema: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Path to STEP file on server' },
        },
        required: ['filePath'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        const filePath = input.filePath as string;
        // Use multipart upload to Python API
        const formData = new FormData();
        const fs = await import('fs');
        const fileBuffer = fs.readFileSync(filePath);
        const blob = new Blob([fileBuffer]);
        formData.append('file', blob, 'import.step');

        const res = await fetch(`${GEOMETRY_API}/geometry/import-step`, {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: res.statusText }));
          throw new Error(`Import failed: ${(err as { detail?: string }).detail}`);
        }
        return res.json();
      },
    },
    {
      name: 'import.iges',
      description: 'Import an IGES file into the geometry kernel',
      inputSchema: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: 'Path to IGES file on server' },
        },
        required: ['filePath'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        const filePath = input.filePath as string;
        const formData = new FormData();
        const fs = await import('fs');
        const fileBuffer = fs.readFileSync(filePath);
        const blob = new Blob([fileBuffer]);
        formData.append('file', blob, 'import.iges');

        const res = await fetch(`${GEOMETRY_API}/geometry/import-iges`, {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: res.statusText }));
          throw new Error(`Import failed: ${(err as { detail?: string }).detail}`);
        }
        return res.json();
      },
    },
    {
      name: 'export.step',
      description: 'Export a shape as a STEP file',
      inputSchema: {
        type: 'object',
        properties: {
          shapeHandle: { type: 'string' },
          version: { type: 'string', enum: ['AP214', 'AP242'], description: 'STEP version' },
        },
        required: ['shapeHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'geometry-kernel',
      version: '0.1.0',
      handler: async (input) => {
        const handle = input.shapeHandle as string;
        const version = (input.version as string) ?? 'AP214';
        return { downloadUrl: `${GEOMETRY_API}/geometry/${handle}/export-step?version=${version}` };
      },
    },
    {
      name: 'export.stl',
      description: 'Export a shape as an STL file',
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
        return { downloadUrl: `${GEOMETRY_API}/geometry/${handle}/export-stl` };
      },
    },
    {
      name: 'export.dxf',
      description: 'Export shape edges as a DXF file',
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
        return { downloadUrl: `${GEOMETRY_API}/geometry/${handle}/export-dxf` };
      },
    },
  ];
}
