/**
 * ERP Integration Tool Registration — Doc 08 §Phase 4, M4.2.5
 *
 * MCP tools for ERP: configure connectors, export BOM, sync part numbers,
 * configure webhooks.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { ERPService } from '@mcp-cad/erp-integration';
import type { ERPSystem, ExportFormat, ERPBOMItem, WebhookEventType } from '@mcp-cad/erp-integration';

const erp = new ERPService();
erp.initialize({});

export function createERPTools(): MCPToolDefinition[] {
  return [
    {
      name: 'erp.configure',
      description: 'Configure an ERP connector (SAP, Oracle, NetSuite, or generic)',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Connector name' },
          system: { type: 'string', enum: ['sap', 'oracle', 'netsuite', 'generic'], description: 'ERP system type' },
          baseUrl: { type: 'string', description: 'ERP API base URL' },
          apiKey: { type: 'string', description: 'API key or auth token' },
          fieldMapping: { type: 'object', description: 'Custom field mapping (optional)' },
        },
        required: ['name', 'system', 'baseUrl', 'apiKey'],
      },
      requiresDKD: false,
      requiredRole: ['Admin'],
      moduleId: 'erp-integration',
      version: '0.1.0',
      handler: async (input) => {
        return erp.configureConnector(
          input.name as string,
          input.system as ERPSystem,
          input.baseUrl as string,
          input.apiKey as string,
          input.fieldMapping as Record<string, string> | undefined,
        );
      },
    },
    {
      name: 'erp.export_bom',
      description: 'Export a BOM to ERP-compatible format (CSV, XML, or JSON)',
      inputSchema: {
        type: 'object',
        properties: {
          connectorId: { type: 'string', description: 'ERP connector ID' },
          items: { type: 'array', items: { type: 'object' }, description: 'BOM items to export' },
          format: { type: 'string', enum: ['csv', 'xml', 'json'], description: 'Export format' },
        },
        required: ['connectorId', 'items', 'format'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'erp-integration',
      version: '0.1.0',
      handler: async (input) => {
        return erp.exportBOM(
          input.connectorId as string,
          input.items as ERPBOMItem[],
          input.format as ExportFormat,
        );
      },
    },
    {
      name: 'erp.sync_parts',
      description: 'Sync part number mappings between platform and ERP',
      inputSchema: {
        type: 'object',
        properties: {
          connectorId: { type: 'string', description: 'ERP connector ID' },
          pairs: { type: 'array', items: { type: 'object', properties: { platformPN: { type: 'string' }, erpPN: { type: 'string' } }, required: ['platformPN', 'erpPN'] }, description: 'Part number pairs to sync' },
        },
        required: ['connectorId', 'pairs'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'erp-integration',
      version: '0.1.0',
      handler: async (input) => {
        return erp.syncPartNumbers(
          input.connectorId as string,
          input.pairs as { platformPN: string; erpPN: string }[],
        );
      },
    },
    {
      name: 'erp.configure_webhook',
      description: 'Configure a webhook for ERP change notifications',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Webhook name' },
          url: { type: 'string', description: 'Target URL for POST' },
          events: { type: 'array', items: { type: 'string', enum: ['bom.changed', 'eco.approved', 'eco.released', 'part.created', 'part.updated'] }, description: 'Events to trigger' },
          secret: { type: 'string', description: 'HMAC secret (optional)' },
          connectorId: { type: 'string', description: 'Associated connector (optional)' },
        },
        required: ['name', 'url', 'events'],
      },
      requiresDKD: false,
      requiredRole: ['Admin'],
      moduleId: 'erp-integration',
      version: '0.1.0',
      handler: async (input) => {
        return erp.configureWebhook(
          input.name as string,
          input.url as string,
          input.events as WebhookEventType[],
          {
            secret: input.secret as string | undefined,
            connectorId: input.connectorId as string | undefined,
          },
        );
      },
    },
    {
      name: 'erp.status',
      description: 'Get ERP integration status — connectors, mappings, webhooks',
      inputSchema: {
        type: 'object',
        properties: {},
        required: [],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'erp-integration',
      version: '0.1.0',
      handler: async () => {
        return {
          connectors: erp.listConnectors().map((c) => ({
            id: c.id,
            name: c.name,
            system: c.system,
            status: c.status,
            lastSyncAt: c.lastSyncAt,
          })),
          mappingCount: erp.listMappings().length,
          conflictCount: erp.getConflicts().length,
          webhookCount: erp.listWebhooks().length,
        };
      },
    },
  ];
}
