import { BOMService } from '../src/BOMService';

describe('BOMService — M2.4', () => {
  let svc: BOMService;

  beforeEach(async () => {
    svc = new BOMService();
    await svc.initialize({});
  });

  afterEach(async () => {
    await svc.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(svc.id).toBe('bom-service');
    expect(svc.version).toBe('0.1.0');
    expect(svc.dependencies).toContain('assembly-engine');
  });

  it('reports healthy after init', async () => {
    const h = await svc.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 BOMs');
  });

  // --- Part Numbering ---

  it('generates sequential part numbers', () => {
    expect(svc.generatePartNumber()).toBe('P-0001');
    expect(svc.generatePartNumber()).toBe('P-0002');
    expect(svc.generatePartNumber()).toBe('P-0003');
  });

  it('supports custom numbering scheme', async () => {
    const custom = new BOMService({ prefix: 'MCP', digits: 6, separator: '.' });
    await custom.initialize({});
    expect(custom.generatePartNumber()).toBe('MCP.000001');
    expect(custom.generatePartNumber()).toBe('MCP.000002');
  });

  it('updates numbering scheme', () => {
    svc.setNumberingScheme({ prefix: 'X', digits: 3 });
    expect(svc.generatePartNumber()).toBe('X-001');
  });

  it('returns numbering scheme', () => {
    const s = svc.getNumberingScheme();
    expect(s.prefix).toBe('P');
    expect(s.digits).toBe(4);
  });

  // --- BOM Tree ---

  it('creates a top-level BOM', () => {
    const bom = svc.createBOM('Main Assembly', 'doc-1');
    expect(bom.id).toBeDefined();
    expect(bom.partNumber).toBe('P-0001');
    expect(bom.name).toBe('Main Assembly');
    expect(bom.quantity).toBe(1);
    expect(bom.level).toBe(1);
    expect(bom.children).toHaveLength(0);
    expect(svc.listBOMs()).toHaveLength(1);
  });

  it('adds child items to a BOM', () => {
    const bom = svc.createBOM('Assembly');
    const bracket = svc.addItem(bom.id, bom.id, 'Bracket', 2, {
      material: 'Steel',
      unitWeight: 0.5,
    });
    const bolt = svc.addItem(bom.id, bom.id, 'M8 Bolt', 4, {
      material: 'Steel',
      unitWeight: 0.03,
    });

    expect(bracket.partNumber).toBe('P-0002');
    expect(bracket.quantity).toBe(2);
    expect(bracket.level).toBe(2);
    expect(bracket.material).toBe('Steel');
    expect(bolt.quantity).toBe(4);
    expect(bom.children).toHaveLength(2);
  });

  it('creates multi-level hierarchy', () => {
    const bom = svc.createBOM('Top');
    const sub = svc.addItem(bom.id, bom.id, 'Sub-Assembly', 1);
    const part = svc.addItem(bom.id, sub.id, 'Part A', 3);

    expect(sub.level).toBe(2);
    expect(part.level).toBe(3);
    expect(sub.children).toHaveLength(1);
    expect(sub.children[0]).toBe(part);
  });

  it('rejects invalid quantity', () => {
    const bom = svc.createBOM('Test');
    expect(() => svc.addItem(bom.id, bom.id, 'Bad', 0)).toThrow(/positive/);
    expect(() => svc.addItem(bom.id, bom.id, 'Bad', -1)).toThrow(/positive/);
  });

  it('rejects unknown BOM or parent', () => {
    const bom = svc.createBOM('Test');
    expect(() => svc.addItem('bogus', 'x', 'Y')).toThrow(/No BOM/);
    expect(() => svc.addItem(bom.id, 'bogus', 'Y')).toThrow(/No item/);
  });

  it('sets custom part number', () => {
    const bom = svc.createBOM('Test');
    const item = svc.addItem(bom.id, bom.id, 'Widget', 1);
    svc.setPartNumber(bom.id, item.id, 'CUSTOM-999');
    expect(item.partNumber).toBe('CUSTOM-999');
  });

  // --- Flatten ---

  it('flattens a multi-level BOM', () => {
    const bom = svc.createBOM('Assembly');
    const sub = svc.addItem(bom.id, bom.id, 'Sub', 2, { unitWeight: 1.0 });
    svc.addItem(bom.id, sub.id, 'Screw', 4, { unitWeight: 0.01 });

    const rows = svc.flatten(bom.id);
    expect(rows).toHaveLength(3); // Assembly, Sub, Screw
    expect(rows[0].partNumber).toBe(bom.partNumber);
    expect(rows[0].level).toBe(1);
    expect(rows[1].level).toBe(2);
    expect(rows[2].level).toBe(3);
    // Screw: qty=4, parent effective qty=2 → totalWeight = 0.01 * 4 * 2 = 0.08
    expect(rows[2].totalWeight).toBeCloseTo(0.08, 2);
  });

  // --- Comparison ---

  it('compares two BOMs and detects changes', () => {
    const bomA = svc.createBOM('Rev A');
    svc.addItem(bomA.id, bomA.id, 'Bracket', 2);
    svc.addItem(bomA.id, bomA.id, 'Bolt', 4);

    // Manually assign part numbers for deterministic comparison
    const bomB = svc.createBOM('Rev B');
    const bracketB = svc.addItem(bomB.id, bomB.id, 'Bracket', 3); // qty changed
    // No Bolt in Rev B → removed
    const nutB = svc.addItem(bomB.id, bomB.id, 'Nut', 6); // added

    // Set matching part numbers for bracket
    svc.setPartNumber(bomA.id, bomA.children[0].id, 'BRACKET-1');
    svc.setPartNumber(bomB.id, bracketB.id, 'BRACKET-1');

    const diff = svc.compare(bomA.id, bomB.id);
    const bracket = diff.find((d) => d.partNumber === 'BRACKET-1');
    expect(bracket?.changeType).toBe('quantity_changed');
    expect(bracket?.oldQuantity).toBe(2);
    expect(bracket?.newQuantity).toBe(3);

    // Items with unique part numbers appear as added/removed
    expect(diff.some((d) => d.changeType === 'added')).toBe(true);
    expect(diff.some((d) => d.changeType === 'removed')).toBe(true);
  });

  it('returns unchanged for identical BOMs', () => {
    const bom = svc.createBOM('Same');
    svc.addItem(bom.id, bom.id, 'Part', 1);

    const diff = svc.compare(bom.id, bom.id);
    expect(diff.every((d) => d.changeType === 'unchanged')).toBe(true);
  });

  // --- Export ---

  it('exports BOM as CSV', () => {
    const bom = svc.createBOM('Export Test');
    svc.addItem(bom.id, bom.id, 'Widget', 5, { material: 'Aluminum', unitWeight: 0.2 });

    const csv = svc.export(bom.id, 'csv');
    expect(csv).toContain('Level,Part Number,Name');
    expect(csv).toContain('Widget');
    expect(csv).toContain('Aluminum');
    expect(csv.split('\n').length).toBe(3); // header + 2 rows
  });

  it('exports BOM as JSON', () => {
    const bom = svc.createBOM('JSON Test');
    svc.addItem(bom.id, bom.id, 'Part', 1);

    const json = svc.export(bom.id, 'json');
    const parsed = JSON.parse(json);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(2);
  });

  it('exports BOM as TSV', () => {
    const bom = svc.createBOM('TSV Test');
    svc.addItem(bom.id, bom.id, 'Part', 1);

    const tsv = svc.export(bom.id, 'tsv');
    expect(tsv).toContain('\t');
  });

  // --- Shutdown ---

  it('clears BOMs on shutdown', async () => {
    svc.createBOM('Test');
    expect(svc.listBOMs()).toHaveLength(1);
    await svc.shutdown();
    expect(svc.listBOMs()).toHaveLength(0);
  });
});
