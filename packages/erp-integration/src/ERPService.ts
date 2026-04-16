/**
 * ERP Integration Service — Doc 08 §Phase 4, M4.2
 *
 * Manages ERP connectors, BOM export to multiple formats,
 * bidirectional part number sync, and webhook notifications.
 */

import type { IModule, HealthStatus } from '@mcp-cad/shared-types';
import type {
  ERPSystem,
  ExportFormat,
  ERPConnector,
  ERPBOMItem,
  BOMExportResult,
  PartNumberMapping,
  SyncResult,
  WebhookEventType,
  WebhookConfig,
  WebhookDelivery,
} from './types';

let nextId = 1;
function uid(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

/** SAP XML BOM field names. */
const SAP_FIELDS: Record<string, string> = {
  partNumber: 'MATNR',
  description: 'MAKTX',
  quantity: 'MENGE',
  unitOfMeasure: 'MEINS',
  unitCost: 'STPRS',
};

/** Oracle field names. */
const ORACLE_FIELDS: Record<string, string> = {
  partNumber: 'ITEM_NUMBER',
  description: 'DESCRIPTION',
  quantity: 'QUANTITY',
  unitOfMeasure: 'UOM_CODE',
  unitCost: 'UNIT_COST',
};

/** NetSuite field names. */
const NETSUITE_FIELDS: Record<string, string> = {
  partNumber: 'itemId',
  description: 'displayName',
  quantity: 'quantity',
  unitOfMeasure: 'units',
  unitCost: 'rate',
};

const DEFAULT_FIELDS: Record<ERPSystem, Record<string, string>> = {
  sap: SAP_FIELDS,
  oracle: ORACLE_FIELDS,
  netsuite: NETSUITE_FIELDS,
  generic: {
    partNumber: 'part_number',
    description: 'description',
    quantity: 'qty',
    unitOfMeasure: 'uom',
    unitCost: 'unit_cost',
  },
};

export class ERPService implements IModule {
  readonly id = 'erp-integration';
  readonly version = '0.1.0';
  readonly dependencies = ['bom-service'];

  private connectors = new Map<string, ERPConnector>();
  private mappings = new Map<string, PartNumberMapping>();
  private webhooks = new Map<string, WebhookConfig>();
  private deliveries: WebhookDelivery[] = [];

  async initialize(_config: Record<string, unknown>): Promise<void> {
    nextId = 1;
    this.connectors.clear();
    this.mappings.clear();
    this.webhooks.clear();
    this.deliveries = [];
  }

  async health(): Promise<HealthStatus> {
    const active = [...this.connectors.values()].filter((c) => c.status === 'connected').length;
    return {
      status: 'healthy',
      message: `${active} connected, ${this.connectors.size} total connectors, ${this.webhooks.size} webhooks`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.connectors.clear();
    this.mappings.clear();
    this.webhooks.clear();
    this.deliveries = [];
  }

  // ── Connector Management ──────────────────────────────────

  /**
   * Configure an ERP connector.
   */
  configureConnector(
    name: string,
    system: ERPSystem,
    baseUrl: string,
    apiKey: string,
    fieldMapping?: Record<string, string>,
  ): ERPConnector {
    if (!name) throw new Error('Connector name is required');
    if (!baseUrl) throw new Error('Base URL is required');
    if (!apiKey) throw new Error('API key is required');

    const id = uid('erp-conn');
    const connector: ERPConnector = {
      id,
      name,
      system,
      status: 'connected',
      baseUrl,
      apiKey,
      fieldMapping: fieldMapping ?? DEFAULT_FIELDS[system],
      createdAt: new Date().toISOString(),
    };
    this.connectors.set(id, connector);
    return connector;
  }

  getConnector(id: string): ERPConnector | undefined {
    return this.connectors.get(id);
  }

  listConnectors(): ERPConnector[] {
    return [...this.connectors.values()];
  }

  /**
   * Test connector connectivity (simplified: always succeeds if configured).
   */
  testConnection(connectorId: string): { connected: boolean; latencyMs: number } {
    const conn = this.connectors.get(connectorId);
    if (!conn) throw new Error(`Connector not found: ${connectorId}`);
    // Simplified: simulate connection test
    conn.status = 'connected';
    return { connected: true, latencyMs: Math.floor(Math.random() * 100 + 20) };
  }

  removeConnector(id: string): void {
    if (!this.connectors.has(id)) throw new Error(`Connector not found: ${id}`);
    this.connectors.delete(id);
    // Remove associated mappings
    for (const [mid, m] of this.mappings) {
      if (m.connectorId === id) this.mappings.delete(mid);
    }
  }

  // ── BOM Export ────────────────────────────────────────────

  /**
   * Export a BOM to an ERP-compatible format.
   */
  exportBOM(
    connectorId: string,
    items: ERPBOMItem[],
    format: ExportFormat,
  ): BOMExportResult {
    const conn = this.connectors.get(connectorId);
    if (!conn) throw new Error(`Connector not found: ${connectorId}`);
    if (items.length === 0) throw new Error('BOM is empty');

    // Map platform field names to ERP field names
    const mappedItems = items.map((item) => this.mapToERPFields(item, conn));

    let content: string;
    if (format === 'csv') {
      content = this.toCSV(mappedItems, conn);
    } else if (format === 'xml') {
      content = this.toXML(mappedItems, conn);
    } else {
      content = JSON.stringify(mappedItems, null, 2);
    }

    const result: BOMExportResult = {
      connectorId,
      format,
      content,
      itemCount: items.length,
      exportedAt: new Date().toISOString(),
    };

    // Trigger webhook
    this.fireWebhook('bom.changed', { connectorId, format, itemCount: items.length });

    return result;
  }

  // ── Part Number Sync ──────────────────────────────────────

  /**
   * Create or update a part number mapping.
   */
  mapPartNumber(
    connectorId: string,
    platformPN: string,
    erpPN: string,
    direction: 'platform_to_erp' | 'erp_to_platform' | 'bidirectional' = 'bidirectional',
  ): PartNumberMapping {
    const conn = this.connectors.get(connectorId);
    if (!conn) throw new Error(`Connector not found: ${connectorId}`);
    if (!platformPN) throw new Error('Platform part number is required');
    if (!erpPN) throw new Error('ERP part number is required');

    // Check for conflicts: same platform PN mapped to different ERP PNs
    let conflict = false;
    let conflictDetails: string | undefined;
    for (const m of this.mappings.values()) {
      if (m.connectorId === connectorId && m.platformPN === platformPN && m.erpPN !== erpPN) {
        conflict = true;
        conflictDetails = `Platform PN "${platformPN}" already mapped to ERP PN "${m.erpPN}"`;
      }
    }

    const id = uid('pn-map');
    const mapping: PartNumberMapping = {
      id,
      platformPN,
      erpPN,
      connectorId,
      direction,
      conflict,
      conflictDetails,
      lastSyncAt: new Date().toISOString(),
    };
    this.mappings.set(id, mapping);
    return mapping;
  }

  /**
   * Resolve platform PN → ERP PN.
   */
  resolveToERP(connectorId: string, platformPN: string): string | undefined {
    for (const m of this.mappings.values()) {
      if (m.connectorId === connectorId && m.platformPN === platformPN && !m.conflict) {
        return m.erpPN;
      }
    }
    return undefined;
  }

  /**
   * Resolve ERP PN → platform PN.
   */
  resolveToPlatform(connectorId: string, erpPN: string): string | undefined {
    for (const m of this.mappings.values()) {
      if (m.connectorId === connectorId && m.erpPN === erpPN && !m.conflict) {
        return m.platformPN;
      }
    }
    return undefined;
  }

  /**
   * Sync part numbers (bulk operation).
   */
  syncPartNumbers(
    connectorId: string,
    pairs: { platformPN: string; erpPN: string }[],
  ): SyncResult {
    const conn = this.connectors.get(connectorId);
    if (!conn) throw new Error(`Connector not found: ${connectorId}`);

    let created = 0;
    let updated = 0;
    let conflicts = 0;
    const conflictDetails: string[] = [];

    for (const pair of pairs) {
      // Check if mapping already exists
      let existing: PartNumberMapping | undefined;
      for (const m of this.mappings.values()) {
        if (m.connectorId === connectorId && m.platformPN === pair.platformPN) {
          existing = m;
          break;
        }
      }

      if (existing) {
        if (existing.erpPN !== pair.erpPN) {
          existing.conflict = true;
          existing.conflictDetails = `ERP PN changed: "${existing.erpPN}" → "${pair.erpPN}"`;
          conflicts++;
          conflictDetails.push(existing.conflictDetails);
        } else {
          existing.lastSyncAt = new Date().toISOString();
          updated++;
        }
      } else {
        this.mapPartNumber(connectorId, pair.platformPN, pair.erpPN);
        created++;
      }
    }

    conn.lastSyncAt = new Date().toISOString();

    return {
      connectorId,
      created,
      updated,
      conflicts,
      conflictDetails,
      syncedAt: new Date().toISOString(),
    };
  }

  listMappings(connectorId?: string): PartNumberMapping[] {
    const all = [...this.mappings.values()];
    if (connectorId) return all.filter((m) => m.connectorId === connectorId);
    return all;
  }

  getConflicts(connectorId?: string): PartNumberMapping[] {
    return this.listMappings(connectorId).filter((m) => m.conflict);
  }

  // ── Webhooks ──────────────────────────────────────────────

  /**
   * Configure a webhook for ERP change notifications.
   */
  configureWebhook(
    name: string,
    url: string,
    events: WebhookEventType[],
    opts?: { secret?: string; connectorId?: string },
  ): WebhookConfig {
    if (!name) throw new Error('Webhook name is required');
    if (!url) throw new Error('Webhook URL is required');
    if (events.length === 0) throw new Error('At least one event type is required');

    const id = uid('webhook');
    const webhook: WebhookConfig = {
      id,
      name,
      url,
      events: [...events],
      secret: opts?.secret,
      active: true,
      connectorId: opts?.connectorId,
      createdAt: new Date().toISOString(),
    };
    this.webhooks.set(id, webhook);
    return webhook;
  }

  listWebhooks(): WebhookConfig[] {
    return [...this.webhooks.values()];
  }

  setWebhookActive(webhookId: string, active: boolean): WebhookConfig {
    const webhook = this.webhooks.get(webhookId);
    if (!webhook) throw new Error(`Webhook not found: ${webhookId}`);
    webhook.active = active;
    return webhook;
  }

  removeWebhook(id: string): void {
    if (!this.webhooks.has(id)) throw new Error(`Webhook not found: ${id}`);
    this.webhooks.delete(id);
  }

  getDeliveries(webhookId?: string): WebhookDelivery[] {
    if (webhookId) return this.deliveries.filter((d) => d.webhookId === webhookId);
    return [...this.deliveries];
  }

  /**
   * Fire webhook for a given event. In production this would make HTTP POST calls.
   * Simplified: records delivery in memory.
   */
  fireWebhook(event: WebhookEventType, payload: Record<string, unknown>): WebhookDelivery[] {
    const results: WebhookDelivery[] = [];

    for (const webhook of this.webhooks.values()) {
      if (!webhook.active) continue;
      if (!webhook.events.includes(event)) continue;

      const delivery: WebhookDelivery = {
        id: uid('delivery'),
        webhookId: webhook.id,
        event,
        payload,
        statusCode: 200, // Simplified: always succeeds
        success: true,
        deliveredAt: new Date().toISOString(),
      };
      this.deliveries.push(delivery);
      results.push(delivery);
    }

    return results;
  }

  // ── Internal ──────────────────────────────────────────────

  private mapToERPFields(item: ERPBOMItem, conn: ERPConnector): Record<string, unknown> {
    const fm = conn.fieldMapping;
    const mapped: Record<string, unknown> = {};
    mapped[fm.partNumber ?? 'partNumber'] = item.erpPartNumber || item.partNumber;
    mapped[fm.description ?? 'description'] = item.description;
    mapped[fm.quantity ?? 'quantity'] = item.quantity;
    mapped[fm.unitOfMeasure ?? 'uom'] = item.unitOfMeasure;
    if (item.unitCost !== undefined) {
      mapped[fm.unitCost ?? 'unitCost'] = item.unitCost;
    }
    mapped['level'] = item.level;
    mapped['category'] = item.category;
    return mapped;
  }

  private toCSV(items: Record<string, unknown>[], conn: ERPConnector): string {
    if (items.length === 0) return '';
    const headers = Object.keys(items[0]);
    const lines = [headers.join(',')];
    for (const item of items) {
      lines.push(headers.map((h) => `"${String(item[h] ?? '')}"`).join(','));
    }
    // SAP-specific: add header comment
    if (conn.system === 'sap') {
      lines.unshift(`# SAP BOM Export — ${new Date().toISOString()}`);
    }
    return lines.join('\n');
  }

  private toXML(items: Record<string, unknown>[], conn: ERPConnector): string {
    const rootTag = conn.system === 'sap' ? 'IDOC' : conn.system === 'oracle' ? 'BillOfMaterials' : 'BOM';
    const itemTag = conn.system === 'sap' ? 'E1STPOM' : 'Item';

    const lines: string[] = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<${rootTag}>`,
    ];
    for (const item of items) {
      lines.push(`  <${itemTag}>`);
      for (const [key, val] of Object.entries(item)) {
        lines.push(`    <${key}>${String(val ?? '')}</${key}>`);
      }
      lines.push(`  </${itemTag}>`);
    }
    lines.push(`</${rootTag}>`);
    return lines.join('\n');
  }
}
