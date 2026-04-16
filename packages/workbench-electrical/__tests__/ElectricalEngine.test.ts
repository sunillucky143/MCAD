import { ElectricalEngine } from '../src/ElectricalEngine';

describe('ElectricalEngine — M3.7', () => {
  let eng: ElectricalEngine;

  beforeEach(async () => {
    eng = new ElectricalEngine();
    await eng.initialize({});
  });

  afterEach(async () => {
    await eng.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(eng.id).toBe('workbench-electrical');
    expect(eng.version).toBe('0.1.0');
    expect(eng.dependencies).toContain('geometry-kernel');
  });

  it('reports healthy', async () => {
    const h = await eng.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 components');
  });

  // --- Components ---

  it('adds a resistor component', () => {
    const r = eng.addComponent('resistor', '10kΩ', [
      { name: '1', type: 'passive' },
      { name: '2', type: 'passive' },
    ]);
    expect(r.id).toBeDefined();
    expect(r.refDes).toBe('R1');
    expect(r.value).toBe('10kΩ');
    expect(r.pins).toHaveLength(2);
  });

  it('auto-increments refDes', () => {
    eng.addComponent('capacitor', '100nF', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const c2 = eng.addComponent('capacitor', '10µF', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    expect(c2.refDes).toBe('C2');
  });

  it('accepts custom refDes', () => {
    const u = eng.addComponent('ic', 'STM32', [
      { name: 'VCC', type: 'power' },
      { name: 'GND', type: 'ground' },
      { name: 'PA0', type: 'bidirectional' },
    ], { refDes: 'U10' });
    expect(u.refDes).toBe('U10');
  });

  it('rejects duplicate refDes', () => {
    eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }], { refDes: 'R1' });
    expect(() =>
      eng.addComponent('resistor', '2k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }], { refDes: 'R1' }),
    ).toThrow(/Duplicate refDes/);
  });

  it('rejects component without pins', () => {
    expect(() => eng.addComponent('other', 'X', [])).toThrow(/at least one pin/);
  });

  it('rejects component without value', () => {
    expect(() => eng.addComponent('resistor', '', [{ name: '1', type: 'passive' }])).toThrow(/value/);
  });

  it('lists components', () => {
    eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.addComponent('capacitor', '10n', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    expect(eng.listComponents()).toHaveLength(2);
  });

  // --- Nets ---

  it('creates a net connecting pins', () => {
    const r1 = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const r2 = eng.addComponent('resistor', '2k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);

    const net = eng.createNet('VCC', [`${r1.id}:${r1.pins[0].id}`, `${r2.id}:${r2.pins[0].id}`]);
    expect(net.name).toBe('VCC');
    expect(net.pinRefs).toHaveLength(2);
  });

  it('updates pin netId when connecting', () => {
    const r1 = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('N1', [`${r1.id}:${r1.pins[0].id}`]);
    const comp = eng.getComponent(r1.id)!;
    expect(comp.pins[0].netId).toBeDefined();
  });

  it('rejects duplicate net name', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('VCC', [`${r.id}:${r.pins[0].id}`]);
    expect(() => eng.createNet('VCC', [`${r.id}:${r.pins[1].id}`])).toThrow(/Duplicate net/);
  });

  it('rejects connecting already-connected pin', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('N1', [`${r.id}:${r.pins[0].id}`]);
    expect(() => eng.createNet('N2', [`${r.id}:${r.pins[0].id}`])).toThrow(/already connected/);
  });

  it('adds a pin to existing net', () => {
    const r1 = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const r2 = eng.addComponent('resistor', '2k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const net = eng.createNet('VCC', [`${r1.id}:${r1.pins[0].id}`]);
    eng.connectPin(net.id, `${r2.id}:${r2.pins[0].id}`);
    expect(eng.getNet(net.id)!.pinRefs).toHaveLength(2);
  });

  // --- Connectors ---

  it('adds a connector with 3D position', () => {
    const comp = eng.addComponent('connector', 'JST-XH-4', [
      { name: '1', type: 'passive' },
      { name: '2', type: 'passive' },
      { name: '3', type: 'passive' },
      { name: '4', type: 'passive' },
    ]);
    const conn = eng.addConnector('J1-Board', comp.id, 4, [100, 50, 0]);
    expect(conn.pinCount).toBe(4);
    expect(conn.position3D).toEqual([100, 50, 0]);
  });

  it('rejects connector for unknown component', () => {
    expect(() => eng.addConnector('X', 'bogus', 1, [0, 0, 0])).toThrow(/not found/);
  });

  // --- Harness Routing ---

  it('routes a wire between connectors', () => {
    const c1 = eng.addComponent('connector', 'J1', [{ name: '1', type: 'passive' }]);
    const c2 = eng.addComponent('connector', 'J2', [{ name: '1', type: 'passive' }]);
    const net = eng.createNet('SIG', [`${c1.id}:${c1.pins[0].id}`, `${c2.id}:${c2.pins[0].id}`]);
    const conn1 = eng.addConnector('C1', c1.id, 1, [0, 0, 0]);
    const conn2 = eng.addConnector('C2', c2.id, 1, [300, 0, 0]);

    const wire = eng.routeWire(net.id, conn1.id, conn2.id, { gauge: 22 });
    expect(wire.length).toBeCloseTo(300, 0);
    expect(wire.gauge).toBe(22);
    expect(wire.waypoints).toHaveLength(2);
  });

  it('routes wire through waypoints', () => {
    const c1 = eng.addComponent('connector', 'J1', [{ name: '1', type: 'passive' }]);
    const c2 = eng.addComponent('connector', 'J2', [{ name: '1', type: 'passive' }]);
    const net = eng.createNet('PWR', [`${c1.id}:${c1.pins[0].id}`, `${c2.id}:${c2.pins[0].id}`]);
    const conn1 = eng.addConnector('C1', c1.id, 1, [0, 0, 0]);
    const conn2 = eng.addConnector('C2', c2.id, 1, [200, 200, 0]);

    const wire = eng.routeWire(net.id, conn1.id, conn2.id, {
      waypoints: [[100, 0, 0], [100, 200, 0]],
    });
    expect(wire.waypoints).toHaveLength(4);
    expect(wire.length).toBeGreaterThan(400 - 1);
  });

  it('creates a harness bundle', () => {
    const c1 = eng.addComponent('connector', 'J1', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const c2 = eng.addComponent('connector', 'J2', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const n1 = eng.createNet('N1', [`${c1.id}:${c1.pins[0].id}`, `${c2.id}:${c2.pins[0].id}`]);
    const n2 = eng.createNet('N2', [`${c1.id}:${c1.pins[1].id}`, `${c2.id}:${c2.pins[1].id}`]);
    const conn1 = eng.addConnector('C1', c1.id, 2, [0, 0, 0]);
    const conn2 = eng.addConnector('C2', c2.id, 2, [500, 0, 0]);

    const w1 = eng.routeWire(n1.id, conn1.id, conn2.id);
    const w2 = eng.routeWire(n2.id, conn1.id, conn2.id);

    const bundle = eng.createBundle('Main Harness', [w1.id, w2.id]);
    expect(bundle.wireIds).toHaveLength(2);
    expect(bundle.bundleDiameter).toBeGreaterThan(0);
    expect(bundle.minBendRadius).toBeGreaterThan(0);
  });

  it('flattens harness into 2D diagram', () => {
    const c1 = eng.addComponent('connector', 'J1', [{ name: '1', type: 'passive' }]);
    const c2 = eng.addComponent('connector', 'J2', [{ name: '1', type: 'passive' }]);
    const n = eng.createNet('PWR', [`${c1.id}:${c1.pins[0].id}`, `${c2.id}:${c2.pins[0].id}`]);
    const conn1 = eng.addConnector('C1', c1.id, 1, [0, 0, 0]);
    const conn2 = eng.addConnector('C2', c2.id, 1, [100, 0, 0]);
    const w = eng.routeWire(n.id, conn1.id, conn2.id);
    const bundle = eng.createBundle('B1', [w.id]);

    const flat = eng.flattenHarness(bundle.id);
    expect(flat.bundleName).toBe('B1');
    expect(flat.wires).toHaveLength(1);
    expect(flat.wires[0].netName).toBe('PWR');
    expect(flat.wires[0].length).toBeCloseTo(100, 0);
  });

  // --- DRC ---

  it('DRC passes for fully connected design', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }], { footprint: '0805' });
    eng.createNet('N1', [`${r.id}:${r.pins[0].id}`, `${r.id}:${r.pins[1].id}`]);
    const drc = eng.runDRC();
    expect(drc.passed).toBe(true);
    expect(drc.errors).toHaveLength(0);
  });

  it('DRC flags unconnected power pin', () => {
    eng.addComponent('ic', 'MCU', [
      { name: 'VCC', type: 'power' },
      { name: 'GND', type: 'ground' },
    ], { footprint: 'QFP' });
    const drc = eng.runDRC();
    expect(drc.passed).toBe(false);
    expect(drc.errors.some((e) => e.type === 'unconnected_pin')).toBe(true);
  });

  it('DRC warns about missing footprint', () => {
    eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    const drc = eng.runDRC();
    expect(drc.warnings.some((w) => w.type === 'missing_part_number')).toBe(true);
  });

  it('DRC warns about single-pin net', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('LONE', [`${r.id}:${r.pins[0].id}`]);
    const drc = eng.runDRC();
    expect(drc.warnings.some((w) => w.type === 'single_pin_net')).toBe(true);
  });

  // --- BOM ---

  it('generates BOM with grouped quantities', () => {
    eng.addComponent('resistor', '10kΩ', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }], { partNumber: 'RC0805-10K', footprint: '0805' });
    eng.addComponent('resistor', '10kΩ', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }], { partNumber: 'RC0805-10K', footprint: '0805' });
    eng.addComponent('capacitor', '100nF', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }], { partNumber: 'CC0805-100N', footprint: '0805' });

    const bom = eng.generateBOM();
    expect(bom).toHaveLength(2);
    const resistors = bom.find((b) => b.category === 'resistor');
    expect(resistors!.quantity).toBe(2);
  });

  // --- Netlist Export ---

  it('exports KiCad netlist', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('VCC', [`${r.id}:${r.pins[0].id}`]);

    const kicad = eng.exportNetlist('kicad');
    expect(kicad).toContain('(export');
    expect(kicad).toContain('(ref "R1")');
    expect(kicad).toContain('(name "VCC")');
  });

  it('exports SPICE netlist', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('VCC', [`${r.id}:${r.pins[0].id}`]);

    const spice = eng.exportNetlist('spice');
    expect(spice).toContain('* SPICE Netlist');
    expect(spice).toContain('R1');
    expect(spice).toContain('.end');
  });

  it('exports JSON netlist', () => {
    const r = eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }, { name: '2', type: 'passive' }]);
    eng.createNet('N1', [`${r.id}:${r.pins[0].id}`]);

    const json = eng.exportNetlist('json');
    const parsed = JSON.parse(json);
    expect(parsed.components).toHaveLength(1);
    expect(parsed.nets).toHaveLength(1);
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    eng.addComponent('resistor', '1k', [{ name: '1', type: 'passive' }]);
    await eng.shutdown();
    expect(eng.listComponents()).toHaveLength(0);
    expect(eng.listNets()).toHaveLength(0);
  });
});
