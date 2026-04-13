/**
 * Drawing Tool Registration — Doc 01 §4, M1.7.5
 *
 * MCP tools for 2D technical drawings: create views, add dimensions,
 * manage sheets, and retrieve drawing data.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { DrawingEngine, createHttpViewProjector } from '@mcp-cad/drawing-engine';
import type { DimensionType, ViewDirection, SheetSize, TitleBlock, Point2D } from '@mcp-cad/drawing-engine';

const engine = new DrawingEngine(createHttpViewProjector());
engine.initialize({});

export function createDrawingTools(): MCPToolDefinition[] {
  return [
    {
      name: 'drawing.create_sheet',
      description: 'Create a new drawing sheet with a title block',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string', description: 'Document this sheet belongs to' },
          size: {
            type: 'string',
            enum: ['A4', 'A3', 'A2', 'A1', 'A0', 'Letter', 'Tabloid'],
            description: 'Sheet size (default A3)',
          },
          title: { type: 'string', description: 'Drawing title' },
          partNumber: { type: 'string' },
          revision: { type: 'string' },
          drawnBy: { type: 'string' },
          material: { type: 'string' },
          company: { type: 'string' },
        },
        required: ['documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'drawing-engine',
      version: '0.1.0',
      handler: async (input) => {
        const titleBlock: TitleBlock = {
          title: (input.title as string) || 'Untitled',
          partNumber: input.partNumber as string | undefined,
          revision: input.revision as string | undefined,
          drawnBy: input.drawnBy as string | undefined,
          material: input.material as string | undefined,
          company: input.company as string | undefined,
        };
        const sheet = engine.createSheet(
          input.documentId as string,
          (input.size as SheetSize) || 'A3',
          titleBlock,
        );
        return sheet;
      },
    },
    {
      name: 'drawing.create_view',
      description: 'Create an orthographic drawing view by projecting a 3D shape to 2D lines',
      inputSchema: {
        type: 'object',
        properties: {
          sheetId: { type: 'string', description: 'Sheet to add the view to' },
          shapeHandle: { type: 'string', description: 'Handle of the 3D shape to project' },
          direction: {
            type: 'string',
            enum: ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'],
            description: 'View direction (default front)',
          },
          positionX: { type: 'number', description: 'View center X on sheet (mm)' },
          positionY: { type: 'number', description: 'View center Y on sheet (mm)' },
          scale: { type: 'number', description: 'Scale factor (1.0 = 1:1)' },
        },
        required: ['sheetId', 'shapeHandle'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'drawing-engine',
      version: '0.1.0',
      handler: async (input) => {
        const position: Point2D = {
          x: (input.positionX as number) || 100,
          y: (input.positionY as number) || 100,
        };
        const view = await engine.addView(
          input.sheetId as string,
          input.shapeHandle as string,
          (input.direction as ViewDirection) || 'front',
          position,
          (input.scale as number) || 1.0,
        );
        return view;
      },
    },
    {
      name: 'drawing.add_dimension',
      description: 'Add a dimension annotation to a drawing view',
      inputSchema: {
        type: 'object',
        properties: {
          sheetId: { type: 'string', description: 'Sheet containing the view' },
          viewId: { type: 'string', description: 'View to annotate' },
          type: {
            type: 'string',
            enum: ['linear', 'angular', 'radius', 'diameter'],
            description: 'Dimension type',
          },
          value: { type: 'number', description: 'Measured value' },
          points: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                x: { type: 'number' },
                y: { type: 'number' },
              },
              required: ['x', 'y'],
            },
            description: 'Reference points in sheet space',
          },
          offset: { type: 'number', description: 'Dimension line offset from geometry (mm)' },
        },
        required: ['sheetId', 'viewId', 'type', 'value', 'points'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'drawing-engine',
      version: '0.1.0',
      handler: async (input) => {
        return engine.addDimension(
          input.sheetId as string,
          input.viewId as string,
          input.type as DimensionType,
          input.value as number,
          input.points as Point2D[],
          (input.offset as number) || 10,
        );
      },
    },
    {
      name: 'drawing.get_sheet',
      description: 'Retrieve a drawing sheet with all views and dimensions',
      inputSchema: {
        type: 'object',
        properties: {
          sheetId: { type: 'string' },
        },
        required: ['sheetId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'drawing-engine',
      version: '0.1.0',
      handler: async (input) => {
        const sheet = engine.getSheet(input.sheetId as string);
        if (!sheet) {
          throw new Error(`No sheet with id ${input.sheetId}`);
        }
        return sheet;
      },
    },
    {
      name: 'drawing.list_sheets',
      description: 'List all drawing sheets, optionally filtered by document',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string', description: 'Filter by document ID' },
        },
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'drawing-engine',
      version: '0.1.0',
      handler: async (input) => {
        return engine.listSheets(input.documentId as string | undefined);
      },
    },
  ];
}
