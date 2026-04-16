/**
 * CAM Workbench Tool Registration — Doc 02 §8, M3.6
 *
 * MCP tools for CAM: setup, tool table, operations, simulation, G-code export.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { CAMEngine } from '@mcp-cad/workbench-cam';
import type { ToolType, OperationType, Stock, WCS } from '@mcp-cad/workbench-cam';

const cam = new CAMEngine();
cam.initialize({});

export function createCAMTools(): MCPToolDefinition[] {
  return [
    {
      name: 'cam.create_setup',
      description: 'Create a CAM setup with stock definition and work coordinate system',
      inputSchema: {
        type: 'object',
        properties: {
          partId: { type: 'string', description: 'Part geometry handle' },
          stockShape: { type: 'string', enum: ['box', 'cylinder'], description: 'Stock shape' },
          stockDimensions: { type: 'array', items: { type: 'number' }, description: 'Dimensions in mm: [w,h,d] for box, [dia,h] for cylinder' },
          material: { type: 'string', description: 'Material name' },
          wcsOrigin: { type: 'array', items: { type: 'number' }, description: 'WCS origin [x,y,z] in mm' },
          wcsZDirection: { type: 'array', items: { type: 'number' }, description: 'WCS Z-axis direction [x,y,z]' },
        },
        required: ['partId', 'stockShape', 'stockDimensions', 'material'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-cam',
      version: '0.1.0',
      handler: async (input) => {
        const stock: Stock = {
          shape: input.stockShape as 'box' | 'cylinder',
          dimensions: input.stockDimensions as number[],
          material: input.material as string,
        };
        const wcs: Partial<WCS> | undefined =
          input.wcsOrigin
            ? { origin: input.wcsOrigin as [number, number, number], zDirection: input.wcsZDirection as [number, number, number] | undefined }
            : undefined;
        return cam.createSetup(input.partId as string, stock, wcs);
      },
    },
    {
      name: 'cam.add_tool',
      description: 'Add a cutting tool to a CAM setup',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'Setup ID' },
          name: { type: 'string', description: 'Tool name (e.g. "10mm Flat Endmill")' },
          type: { type: 'string', enum: ['flat_endmill', 'ball_endmill', 'drill_bit', 'face_mill', 'chamfer_mill'], description: 'Tool type' },
          diameter: { type: 'number', description: 'Tool diameter in mm' },
        },
        required: ['setupId', 'name', 'type', 'diameter'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-cam',
      version: '0.1.0',
      handler: async (input) => {
        return cam.addTool(
          input.setupId as string,
          input.name as string,
          input.type as ToolType,
          input.diameter as number,
        );
      },
    },
    {
      name: 'cam.add_operation',
      description: 'Add a machining operation (pocket, profile, drill, face) with auto-generated toolpath',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'Setup ID' },
          type: { type: 'string', enum: ['pocket', 'profile', 'drill', 'face', 'contour', 'engrave'], description: 'Operation type' },
          toolId: { type: 'string', description: 'Cutting tool ID' },
          targetIds: { type: 'array', items: { type: 'string' }, description: 'Target geometry IDs (faces, edges, holes)' },
          topZ: { type: 'number', description: 'Top of stock Z in mm' },
          bottomZ: { type: 'number', description: 'Final depth Z in mm' },
          depthOfCut: { type: 'number', description: 'Depth of cut per pass in mm (optional)' },
        },
        required: ['setupId', 'type', 'toolId', 'targetIds', 'topZ', 'bottomZ'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-cam',
      version: '0.1.0',
      handler: async (input) => {
        const params: { topZ: number; bottomZ: number; depthOfCut?: number } = {
          topZ: input.topZ as number,
          bottomZ: input.bottomZ as number,
        };
        if (input.depthOfCut !== undefined) params.depthOfCut = input.depthOfCut as number;
        const op = cam.addOperation(
          input.setupId as string,
          input.type as OperationType,
          input.toolId as string,
          input.targetIds as string[],
          params,
        );
        return {
          id: op.id,
          type: op.type,
          toolId: op.toolId,
          toolpathSegments: op.toolpath.length,
          spindleSpeed: op.params.spindleSpeed,
          feedRate: op.params.feedRate,
        };
      },
    },
    {
      name: 'cam.simulate',
      description: 'Simulate toolpath for a CAM setup — estimate time, tool changes, material removal',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'Setup ID' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-cam',
      version: '0.1.0',
      handler: async (input) => {
        return cam.simulateToolpath(input.setupId as string);
      },
    },
    {
      name: 'cam.export_gcode',
      description: 'Export G-code for a CAM setup (Fanuc-style post-processor)',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'Setup ID' },
          units: { type: 'string', enum: ['mm', 'inch'], description: 'Output units (default: mm)' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-cam',
      version: '0.1.0',
      handler: async (input) => {
        const opts = input.units ? { units: input.units as 'mm' | 'inch' } : undefined;
        const gcode = cam.exportGCode(input.setupId as string, opts);
        return { gcode, lines: gcode.split('\n').length };
      },
    },
    {
      name: 'cam.list_setups',
      description: 'List all CAM setups',
      inputSchema: {
        type: 'object',
        properties: {},
        required: [],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'workbench-cam',
      version: '0.1.0',
      handler: async () => {
        return cam.listSetups().map((s) => ({
          id: s.id,
          partId: s.partId,
          stockShape: s.stock.shape,
          material: s.stock.material,
          toolCount: s.tools.length,
          operationCount: s.operations.length,
        }));
      },
    },
  ];
}
