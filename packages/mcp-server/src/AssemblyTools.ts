/**
 * Assembly Tool Registration — Doc 02 §5, Doc 03 §2.3
 *
 * MCP tools for assembly operations: add/remove components, mates,
 * interference check, BOM, tree.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { AssemblyEngine } from '@mcp-cad/assembly-engine';

const engine = new AssemblyEngine();
engine.initialize({});

export function createAssemblyTools(): MCPToolDefinition[] {
  return [
    {
      name: 'assembly.add_component',
      description: 'Insert a part into the assembly',
      inputSchema: {
        type: 'object',
        properties: {
          partDocId: { type: 'string', description: 'Part document ID' },
          name: { type: 'string', description: 'Display name' },
          positionX: { type: 'number' }, positionY: { type: 'number' }, positionZ: { type: 'number' },
          rotationX: { type: 'number' }, rotationY: { type: 'number' }, rotationZ: { type: 'number' },
          shapeHandle: { type: 'string', description: 'Geometry kernel shape handle' },
        },
        required: ['partDocId', 'name'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'assembly-engine',
      version: '0.1.0',
      handler: async (input) => {
        const id = engine.addComponent(
          input.partDocId as string,
          input.name as string,
          {
            x: (input.positionX as number) ?? 0,
            y: (input.positionY as number) ?? 0,
            z: (input.positionZ as number) ?? 0,
          },
          {
            x: (input.rotationX as number) ?? 0,
            y: (input.rotationY as number) ?? 0,
            z: (input.rotationZ as number) ?? 0,
          },
          input.shapeHandle as string | undefined,
        );
        return { componentId: id };
      },
    },
    {
      name: 'assembly.remove_component',
      description: 'Remove a component from the assembly (also removes dependent mates)',
      inputSchema: {
        type: 'object',
        properties: {
          componentId: { type: 'string' },
        },
        required: ['componentId'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'assembly-engine',
      version: '0.1.0',
      handler: async (input) => {
        engine.removeComponent(input.componentId as string);
        return { removed: input.componentId };
      },
    },
    {
      name: 'assembly.add_mate',
      description: 'Add a mate constraint between two components',
      inputSchema: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['coincident', 'parallel', 'distance', 'concentric', 'perpendicular'] },
          comp1Id: { type: 'string' },
          entity1Id: { type: 'string', description: 'Face/edge ID on component 1' },
          comp2Id: { type: 'string' },
          entity2Id: { type: 'string', description: 'Face/edge ID on component 2' },
          offset: { type: 'number', description: 'Offset distance (optional)' },
        },
        required: ['type', 'comp1Id', 'entity1Id', 'comp2Id', 'entity2Id'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'assembly-engine',
      version: '0.1.0',
      handler: async (input) => {
        const mateId = engine.addMate(
          input.type as 'coincident' | 'parallel' | 'distance' | 'concentric' | 'perpendicular',
          input.comp1Id as string,
          input.entity1Id as string,
          input.comp2Id as string,
          input.entity2Id as string,
          input.offset as number | undefined,
        );
        return { mateId };
      },
    },
    {
      name: 'assembly.check_interference',
      description: 'Run interference / collision check on the assembly',
      inputSchema: {
        type: 'object',
        properties: {
          tolerance: { type: 'number', description: 'Tolerance in mm (default 0.01)' },
        },
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'assembly-engine',
      version: '0.1.0',
      handler: async (input) => {
        return engine.checkInterference((input.tolerance as number) ?? 0.01);
      },
    },
    {
      name: 'assembly.get_bom',
      description: 'Return bill of materials as structured JSON',
      inputSchema: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['flat', 'multilevel'], description: 'BOM type (default flat)' },
        },
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'assembly-engine',
      version: '0.1.0',
      handler: async (input) => {
        return engine.getBOM((input.type as 'flat' | 'multilevel') ?? 'flat');
      },
    },
    {
      name: 'assembly.get_tree',
      description: 'Return full assembly hierarchy (components + mates)',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'assembly-engine',
      version: '0.1.0',
      handler: async () => {
        return engine.getTree();
      },
    },
  ];
}
