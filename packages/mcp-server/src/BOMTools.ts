/**
 * BOM Tool Registration — Doc 02 §8.1, M2.4.6
 *
 * MCP tools for Bill of Materials: create BOM, add items, flatten,
 * compare revisions, export, and manage part numbering.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { BOMService } from '@mcp-cad/bom-service';
import type { BOMExportFormat, NumberingScheme } from '@mcp-cad/bom-service';

const bomService = new BOMService();
bomService.initialize({});

export function createBOMTools(): MCPToolDefinition[] {
  return [
    {
      name: 'bom.create',
      description: 'Create a new top-level Bill of Materials',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'BOM name (e.g. assembly name)' },
          sourceId: { type: 'string', description: 'Reference to source document/shape' },
        },
        required: ['name'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        return bomService.createBOM(
          input.name as string,
          input.sourceId as string | undefined,
        );
      },
    },
    {
      name: 'bom.add_item',
      description: 'Add a child item (part or sub-assembly) to a BOM node',
      inputSchema: {
        type: 'object',
        properties: {
          bomId: { type: 'string', description: 'Top-level BOM ID' },
          parentId: { type: 'string', description: 'Parent item ID to attach under' },
          name: { type: 'string', description: 'Item name' },
          quantity: { type: 'number', description: 'Quantity (default 1)' },
          material: { type: 'string', description: 'Material description' },
          unitWeight: { type: 'number', description: 'Unit weight in kg' },
          unit: {
            type: 'string',
            enum: ['each', 'kg', 'm', 'm²'],
            description: 'Unit of measure (default each)',
          },
          sourceId: { type: 'string', description: 'Reference to source shape' },
        },
        required: ['bomId', 'parentId', 'name'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        return bomService.addItem(
          input.bomId as string,
          input.parentId as string,
          input.name as string,
          (input.quantity as number) || 1,
          {
            material: input.material as string | undefined,
            unitWeight: input.unitWeight as number | undefined,
            unit: input.unit as 'each' | 'kg' | 'm' | 'm²' | undefined,
            sourceId: input.sourceId as string | undefined,
          },
        );
      },
    },
    {
      name: 'bom.flatten',
      description: 'Flatten a hierarchical BOM into a flat row list with computed weights',
      inputSchema: {
        type: 'object',
        properties: {
          bomId: { type: 'string', description: 'BOM ID to flatten' },
        },
        required: ['bomId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        return bomService.flatten(input.bomId as string);
      },
    },
    {
      name: 'bom.compare',
      description: 'Compare two BOM revisions and return differences (added/removed/changed)',
      inputSchema: {
        type: 'object',
        properties: {
          bomIdA: { type: 'string', description: 'First BOM ID (old revision)' },
          bomIdB: { type: 'string', description: 'Second BOM ID (new revision)' },
        },
        required: ['bomIdA', 'bomIdB'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        return bomService.compare(
          input.bomIdA as string,
          input.bomIdB as string,
        );
      },
    },
    {
      name: 'bom.export',
      description: 'Export a flattened BOM as CSV, JSON, or TSV',
      inputSchema: {
        type: 'object',
        properties: {
          bomId: { type: 'string', description: 'BOM ID to export' },
          format: {
            type: 'string',
            enum: ['csv', 'json', 'tsv'],
            description: 'Export format (default csv)',
          },
        },
        required: ['bomId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        const exported = bomService.export(
          input.bomId as string,
          (input.format as BOMExportFormat) || 'csv',
        );
        return { format: input.format || 'csv', content: exported };
      },
    },
    {
      name: 'bom.list',
      description: 'List all top-level BOMs',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async () => {
        return bomService.listBOMs();
      },
    },
    {
      name: 'bom.set_part_number',
      description: 'Manually override the part number for an item in a BOM',
      inputSchema: {
        type: 'object',
        properties: {
          bomId: { type: 'string', description: 'Top-level BOM ID' },
          itemId: { type: 'string', description: 'Item ID to update' },
          partNumber: { type: 'string', description: 'New part number' },
        },
        required: ['bomId', 'itemId', 'partNumber'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        bomService.setPartNumber(
          input.bomId as string,
          input.itemId as string,
          input.partNumber as string,
        );
        return { success: true, partNumber: input.partNumber };
      },
    },
    {
      name: 'bom.set_numbering_scheme',
      description: 'Update the part numbering scheme (prefix, digits, separator)',
      inputSchema: {
        type: 'object',
        properties: {
          prefix: { type: 'string', description: 'Part number prefix (e.g. "P", "MCP")' },
          digits: { type: 'number', description: 'Number of digits to pad' },
          separator: { type: 'string', description: 'Separator between prefix and number' },
        },
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'bom-service',
      version: '0.1.0',
      handler: async (input) => {
        const scheme: Partial<NumberingScheme> = {};
        if (input.prefix !== undefined) scheme.prefix = input.prefix as string;
        if (input.digits !== undefined) scheme.digits = input.digits as number;
        if (input.separator !== undefined) scheme.separator = input.separator as string;
        bomService.setNumberingScheme(scheme);
        return bomService.getNumberingScheme();
      },
    },
  ];
}
