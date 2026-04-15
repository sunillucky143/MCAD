/**
 * Mesh Tool Registration — Doc 02 §9, M3.2.6
 *
 * MCP tools for mesh generation: generate, refine, quality, export.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { MeshGenerator } from '@mcp-cad/mesh-generator';
import type { MeshParams, ElementType, MeshExportFormat } from '@mcp-cad/mesh-generator';

const meshGen = new MeshGenerator();
meshGen.initialize({});

export function createMeshTools(): MCPToolDefinition[] {
  return [
    {
      name: 'mesh.generate',
      description: 'Generate a mesh from geometry with specified element type and size',
      inputSchema: {
        type: 'object',
        properties: {
          shapeId: { type: 'string', description: 'Source geometry handle' },
          elementType: {
            type: 'string',
            enum: ['tet4', 'tet10', 'hex8', 'hex20', 'tri3', 'tri6', 'quad4', 'quad8'],
            description: 'Element type (default tet4)',
          },
          elementSize: { type: 'number', description: 'Global element size in mm' },
          minElementSize: { type: 'number', description: 'Minimum element size in mm' },
          growthRate: { type: 'number', description: 'Size gradation growth rate (1.0 = uniform)' },
        },
        required: ['shapeId', 'elementSize'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'mesh-generator',
      version: '0.1.0',
      handler: async (input) => {
        const params: MeshParams = {
          shapeId: input.shapeId as string,
          elementType: (input.elementType as ElementType) || 'tet4',
          elementSize: input.elementSize as number,
          minElementSize: input.minElementSize as number | undefined,
          growthRate: input.growthRate as number | undefined,
        };
        const mesh = meshGen.generate(params);
        return {
          meshId: mesh.id,
          dimension: mesh.dimension,
          elementType: mesh.elementType,
          nodeCount: mesh.nodes.length,
          elementCount: mesh.elements.length,
        };
      },
    },
    {
      name: 'mesh.refine',
      description: 'Add a local refinement zone to an existing mesh',
      inputSchema: {
        type: 'object',
        properties: {
          meshId: { type: 'string', description: 'Mesh ID to refine' },
          targetId: { type: 'string', description: 'Face/edge/region to refine around' },
          elementSize: { type: 'number', description: 'Refined element size in mm' },
          influenceRadius: { type: 'number', description: 'Influence radius in mm' },
        },
        required: ['meshId', 'targetId', 'elementSize', 'influenceRadius'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'mesh-generator',
      version: '0.1.0',
      handler: async (input) => {
        const zone = meshGen.addRefinementZone(input.meshId as string, {
          targetId: input.targetId as string,
          elementSize: input.elementSize as number,
          influenceRadius: input.influenceRadius as number,
        });
        const mesh = meshGen.getMesh(input.meshId as string)!;
        return {
          zoneId: zone.id,
          nodeCount: mesh.nodes.length,
          elementCount: mesh.elements.length,
        };
      },
    },
    {
      name: 'mesh.quality',
      description: 'Compute mesh quality metrics (aspect ratio, skewness, Jacobian)',
      inputSchema: {
        type: 'object',
        properties: {
          meshId: { type: 'string', description: 'Mesh ID to analyse' },
        },
        required: ['meshId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'mesh-generator',
      version: '0.1.0',
      handler: async (input) => {
        return meshGen.computeQuality(input.meshId as string);
      },
    },
    {
      name: 'mesh.export',
      description: 'Export a mesh in Gmsh, CalculiX, VTK, or STL format',
      inputSchema: {
        type: 'object',
        properties: {
          meshId: { type: 'string', description: 'Mesh ID to export' },
          format: {
            type: 'string',
            enum: ['gmsh', 'calculix', 'vtk', 'stl'],
            description: 'Export format',
          },
        },
        required: ['meshId', 'format'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'mesh-generator',
      version: '0.1.0',
      handler: async (input) => {
        const content = meshGen.export(
          input.meshId as string,
          input.format as MeshExportFormat,
        );
        return { format: input.format, content };
      },
    },
  ];
}
