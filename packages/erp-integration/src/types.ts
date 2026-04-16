/**
 * ERP Integration Types — Doc 08 §Phase 4, M4.2
 *
 * BOM export formats, part number mappings, webhook
 * configuration, and ERP connector definitions.
 */

/** Supported ERP systems. */
export type ERPSystem = 'sap' | 'oracle' | 'netsuite' | 'generic';

/** ERP export format. */
export type ExportFormat = 'csv' | 'xml' | 'json';

/** ERP connector status. */
export type ConnectorStatus = 'connected' | 'disconnected' | 'error';

/** ERP connector configuration. */
export interface ERPConnector {
  id: string;
  name: string;
  system: ERPSystem;
  status: ConnectorStatus;
  /** Base URL for the ERP API. */
  baseUrl: string;
  /** API key or auth token. */
  apiKey: string;
  /** Field mapping: platform field → ERP field. */
  fieldMapping: Record<string, string>;
  createdAt: string;
  lastSyncAt?: string;
}

/** A BOM line item for ERP export. */
export interface ERPBOMItem {
  /** Platform part number. */
  partNumber: string;
  /** ERP-mapped part number (may differ). */
  erpPartNumber: string;
  description: string;
  quantity: number;
  unitOfMeasure: string;
  unitCost?: number;
  category: string;
  level: number;
}

/** BOM export result. */
export interface BOMExportResult {
  connectorId: string;
  format: ExportFormat;
  content: string;
  itemCount: number;
  exportedAt: string;
}

/** Part number mapping entry. */
export interface PartNumberMapping {
  id: string;
  /** Platform part number. */
  platformPN: string;
  /** ERP part number. */
  erpPN: string;
  /** ERP system this mapping belongs to. */
  connectorId: string;
  /** Sync direction: platform→ERP, ERP→platform, or bidirectional. */
  direction: 'platform_to_erp' | 'erp_to_platform' | 'bidirectional';
  /** Whether this mapping has conflicts. */
  conflict: boolean;
  conflictDetails?: string;
  lastSyncAt: string;
}

/** Sync result for part number sync. */
export interface SyncResult {
  connectorId: string;
  created: number;
  updated: number;
  conflicts: number;
  conflictDetails: string[];
  syncedAt: string;
}

/** Webhook event types. */
export type WebhookEventType = 'bom.changed' | 'eco.approved' | 'eco.released' | 'part.created' | 'part.updated';

/** Webhook configuration. */
export interface WebhookConfig {
  id: string;
  name: string;
  /** Target URL to POST to. */
  url: string;
  /** Events that trigger this webhook. */
  events: WebhookEventType[];
  /** Optional secret for HMAC signature. */
  secret?: string;
  /** Whether webhook is active. */
  active: boolean;
  /** Associated ERP connector (optional). */
  connectorId?: string;
  createdAt: string;
}

/** Webhook delivery record. */
export interface WebhookDelivery {
  id: string;
  webhookId: string;
  event: WebhookEventType;
  payload: Record<string, unknown>;
  /** HTTP status code from target (0 if not delivered). */
  statusCode: number;
  /** Whether delivery succeeded. */
  success: boolean;
  deliveredAt: string;
  /** Error message if failed. */
  error?: string;
}
