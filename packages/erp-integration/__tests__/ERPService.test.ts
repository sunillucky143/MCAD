import { ERPService } from '../src/ERPService';
import type { ERPBOMItem } from '../src/types';

const sampleItems: ERPBOMItem[] = [
  { partNumber: 'MCA-001', erpPartNumber: '', description: 'Main Housing', quantity: 1, unitOfMeasure: 'EA', unitCost: 45.00, category: 'machined', level: 0 },
  { partNumber: 'MCA-002', erpPartNumber: '', description: 'Bearing Cap', quantity: 2, unitOfMeasure: 'EA', unitCost: 12.50, category: 'machined', level: 1 },
  { partNumber: 'STD-M8X20', erpPartNumber: '', description: 'M8x20 Hex Bolt', quantity: 8, unitOfMeasure: 'EA', unitCost: 0.35, category: 'fastener', level: 1 },
];

describe('ERPService — M4.2', () => {
  let erp: ERPService;

  beforeEach(async () => {
    erp = new ERPService();
    await erp.initialize({});
  });

  afterEach(async () => {
    await erp.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(erp.id).toBe('erp-integration');
    expect(erp.version).toBe('0.1.0');
    expect(erp.dependencies).toContain('bom-service');
  });

  it('reports healthy', async () => {
    const h = await erp.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 connected');
  });

  // --- Connector Management ---

  it('configures a SAP connector', () => {
    const conn = erp.configureConnector('SAP Prod', 'sap', 'https://sap.example.com/api', 'key-123');
    expect(conn.id).toBeDefined();
    expect(conn.system).toBe('sap');
    expect(conn.status).toBe('connected');
    expect(conn.fieldMapping.partNumber).toBe('MATNR');
  });

  it('configures an Oracle connector', () => {
    const conn = erp.configureConnector('Oracle EBS', 'oracle', 'https://oracle.example.com', 'key-456');
    expect(conn.fieldMapping.partNumber).toBe('ITEM_NUMBER');
  });

  it('configures a NetSuite connector', () => {
    const conn = erp.configureConnector('NetSuite', 'netsuite', 'https://ns.example.com', 'key-789');
    expect(conn.fieldMapping.partNumber).toBe('itemId');
  });

  it('accepts custom field mapping', () => {
    const conn = erp.configureConnector('Custom', 'generic', 'https://x.com', 'k', { partNumber: 'sku', description: 'name' });
    expect(conn.fieldMapping.partNumber).toBe('sku');
  });

  it('rejects connector without name', () => {
    expect(() => erp.configureConnector('', 'sap', 'https://x.com', 'k')).toThrow(/name/);
  });

  it('rejects connector without URL', () => {
    expect(() => erp.configureConnector('X', 'sap', '', 'k')).toThrow(/URL/);
  });

  it('tests connection', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    const result = erp.testConnection(conn.id);
    expect(result.connected).toBe(true);
    expect(result.latencyMs).toBeGreaterThan(0);
  });

  it('lists connectors', () => {
    erp.configureConnector('C1', 'sap', 'https://x.com', 'k');
    erp.configureConnector('C2', 'oracle', 'https://y.com', 'k');
    expect(erp.listConnectors()).toHaveLength(2);
  });

  it('removes connector and its mappings', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.mapPartNumber(conn.id, 'MCA-001', 'SAP-001');
    erp.removeConnector(conn.id);
    expect(erp.getConnector(conn.id)).toBeUndefined();
    expect(erp.listMappings(conn.id)).toHaveLength(0);
  });

  // --- BOM Export ---

  it('exports BOM as CSV', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    const result = erp.exportBOM(conn.id, sampleItems, 'csv');
    expect(result.format).toBe('csv');
    expect(result.itemCount).toBe(3);
    expect(result.content).toContain('MATNR');
    expect(result.content).toContain('Main Housing');
    expect(result.content).toContain('SAP BOM Export');
  });

  it('exports BOM as XML', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    const result = erp.exportBOM(conn.id, sampleItems, 'xml');
    expect(result.content).toContain('<?xml');
    expect(result.content).toContain('<IDOC>');
    expect(result.content).toContain('<E1STPOM>');
    expect(result.content).toContain('Main Housing');
  });

  it('exports BOM as JSON', () => {
    const conn = erp.configureConnector('Oracle', 'oracle', 'https://x.com', 'k');
    const result = erp.exportBOM(conn.id, sampleItems, 'json');
    const parsed = JSON.parse(result.content);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].ITEM_NUMBER).toBeDefined();
  });

  it('rejects empty BOM export', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    expect(() => erp.exportBOM(conn.id, [], 'csv')).toThrow(/empty/);
  });

  it('uses ERP part numbers when available', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    const items: ERPBOMItem[] = [
      { partNumber: 'MCA-001', erpPartNumber: 'SAP-12345', description: 'Housing', quantity: 1, unitOfMeasure: 'EA', category: 'part', level: 0 },
    ];
    const result = erp.exportBOM(conn.id, items, 'json');
    const parsed = JSON.parse(result.content);
    expect(parsed[0].MATNR).toBe('SAP-12345');
  });

  // --- Part Number Sync ---

  it('creates a part number mapping', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    const m = erp.mapPartNumber(conn.id, 'MCA-001', 'SAP-12345');
    expect(m.platformPN).toBe('MCA-001');
    expect(m.erpPN).toBe('SAP-12345');
    expect(m.conflict).toBe(false);
  });

  it('detects conflicting mappings', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.mapPartNumber(conn.id, 'MCA-001', 'SAP-111');
    const m2 = erp.mapPartNumber(conn.id, 'MCA-001', 'SAP-222');
    expect(m2.conflict).toBe(true);
    expect(m2.conflictDetails).toContain('SAP-111');
  });

  it('resolves platform PN to ERP PN', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.mapPartNumber(conn.id, 'MCA-001', 'SAP-12345');
    expect(erp.resolveToERP(conn.id, 'MCA-001')).toBe('SAP-12345');
    expect(erp.resolveToERP(conn.id, 'NONEXIST')).toBeUndefined();
  });

  it('resolves ERP PN to platform PN', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.mapPartNumber(conn.id, 'MCA-001', 'SAP-12345');
    expect(erp.resolveToPlatform(conn.id, 'SAP-12345')).toBe('MCA-001');
  });

  it('syncs part numbers in bulk', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    const result = erp.syncPartNumbers(conn.id, [
      { platformPN: 'A', erpPN: '1' },
      { platformPN: 'B', erpPN: '2' },
      { platformPN: 'C', erpPN: '3' },
    ]);
    expect(result.created).toBe(3);
    expect(result.conflicts).toBe(0);
    expect(erp.listMappings(conn.id)).toHaveLength(3);
  });

  it('detects sync conflicts', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.mapPartNumber(conn.id, 'A', '1');
    const result = erp.syncPartNumbers(conn.id, [
      { platformPN: 'A', erpPN: '999' }, // conflict: A was mapped to 1
    ]);
    expect(result.conflicts).toBe(1);
    expect(result.conflictDetails).toHaveLength(1);
  });

  it('lists conflicts', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.mapPartNumber(conn.id, 'A', '1');
    erp.mapPartNumber(conn.id, 'A', '2'); // conflict
    expect(erp.getConflicts(conn.id)).toHaveLength(1);
  });

  // --- Webhooks ---

  it('configures a webhook', () => {
    const wh = erp.configureWebhook('BOM Changes', 'https://erp.example.com/webhook', ['bom.changed', 'eco.approved']);
    expect(wh.id).toBeDefined();
    expect(wh.events).toContain('bom.changed');
    expect(wh.active).toBe(true);
  });

  it('fires webhooks for matching events', () => {
    erp.configureWebhook('WH1', 'https://x.com/wh', ['bom.changed']);
    erp.configureWebhook('WH2', 'https://y.com/wh', ['eco.approved']);

    const deliveries = erp.fireWebhook('bom.changed', { test: true });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].event).toBe('bom.changed');
    expect(deliveries[0].success).toBe(true);
  });

  it('skips inactive webhooks', () => {
    const wh = erp.configureWebhook('WH', 'https://x.com/wh', ['bom.changed']);
    erp.setWebhookActive(wh.id, false);
    const deliveries = erp.fireWebhook('bom.changed', {});
    expect(deliveries).toHaveLength(0);
  });

  it('BOM export triggers webhook', () => {
    const conn = erp.configureConnector('SAP', 'sap', 'https://x.com', 'k');
    erp.configureWebhook('BOM WH', 'https://x.com/wh', ['bom.changed']);

    erp.exportBOM(conn.id, sampleItems, 'csv');
    const deliveries = erp.getDeliveries();
    expect(deliveries.some((d) => d.event === 'bom.changed')).toBe(true);
  });

  it('lists webhooks', () => {
    erp.configureWebhook('A', 'https://a.com', ['bom.changed']);
    erp.configureWebhook('B', 'https://b.com', ['eco.released']);
    expect(erp.listWebhooks()).toHaveLength(2);
  });

  it('removes webhook', () => {
    const wh = erp.configureWebhook('WH', 'https://x.com', ['bom.changed']);
    erp.removeWebhook(wh.id);
    expect(erp.listWebhooks()).toHaveLength(0);
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    erp.configureConnector('X', 'sap', 'https://x.com', 'k');
    await erp.shutdown();
    expect(erp.listConnectors()).toHaveLength(0);
  });
});
