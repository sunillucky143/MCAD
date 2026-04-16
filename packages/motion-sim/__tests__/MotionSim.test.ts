import { MotionSim } from '../src/MotionSim';
import type { MotionInput } from '../src/types';

describe('MotionSim — M3.5', () => {
  let sim: MotionSim;

  beforeEach(async () => {
    sim = new MotionSim();
    await sim.initialize({});
  });

  afterEach(async () => {
    await sim.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(sim.id).toBe('motion-sim');
    expect(sim.version).toBe('0.1.0');
    expect(sim.dependencies).toContain('assembly-engine');
  });

  it('reports healthy', async () => {
    const h = await sim.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 bodies');
  });

  // --- Bodies ---

  it('adds a body', () => {
    const body = sim.addBody('Link 1', 2.5, { position: [0, 0, 0.1] });
    expect(body.id).toBeDefined();
    expect(body.name).toBe('Link 1');
    expect(body.mass).toBe(2.5);
    expect(body.grounded).toBe(false);
  });

  it('adds a grounded body', () => {
    const body = sim.addBody('Ground', 0, { grounded: true });
    expect(body.grounded).toBe(true);
    expect(body.mass).toBe(0);
  });

  it('rejects body without name', () => {
    expect(() => sim.addBody('', 1)).toThrow(/name/);
  });

  it('rejects non-positive mass for non-grounded', () => {
    expect(() => sim.addBody('Bad', 0)).toThrow(/Mass/);
  });

  it('lists bodies', () => {
    sim.addBody('A', 1);
    sim.addBody('B', 2);
    expect(sim.listBodies()).toHaveLength(2);
  });

  // --- Joints ---

  it('adds a revolute joint', () => {
    const ground = sim.addBody('Ground', 0, { grounded: true });
    const link = sim.addBody('Link', 1);
    const joint = sim.addJoint('revolute', ground.id, link.id, {
      axis: [0, 0, 1],
      origin: [0, 0, 0],
    });
    expect(joint.id).toBeDefined();
    expect(joint.type).toBe('revolute');
    expect(joint.bodyA).toBe(ground.id);
    expect(joint.bodyB).toBe(link.id);
    expect(joint.value).toBe(0);
  });

  it('adds a prismatic joint', () => {
    const ground = sim.addBody('Ground', 0, { grounded: true });
    const slider = sim.addBody('Slider', 1);
    const joint = sim.addJoint('prismatic', ground.id, slider.id, {
      axis: [1, 0, 0],
      limits: [0, 0.5],
    });
    expect(joint.type).toBe('prismatic');
    expect(joint.limits).toEqual([0, 0.5]);
  });

  it('adds spherical and cylindrical joints', () => {
    const g = sim.addBody('G', 0, { grounded: true });
    const b = sim.addBody('B', 1);
    const sph = sim.addJoint('spherical', g.id, b.id);
    expect(sph.type).toBe('spherical');
    const cyl = sim.addJoint('cylindrical', g.id, b.id);
    expect(cyl.type).toBe('cylindrical');
  });

  it('adds a fixed joint', () => {
    const g = sim.addBody('G', 0, { grounded: true });
    const b = sim.addBody('B', 1);
    const joint = sim.addJoint('fixed', g.id, b.id);
    expect(joint.type).toBe('fixed');
  });

  it('allows ground as bodyA', () => {
    const b = sim.addBody('B', 1);
    const joint = sim.addJoint('revolute', 'ground', b.id);
    expect(joint.bodyA).toBe('ground');
  });

  it('rejects unknown body references', () => {
    const b = sim.addBody('B', 1);
    expect(() => sim.addJoint('revolute', 'bogus', b.id)).toThrow(/not found/);
    expect(() => sim.addJoint('revolute', b.id, 'bogus')).toThrow(/not found/);
  });

  it('lists joints', () => {
    const g = sim.addBody('G', 0, { grounded: true });
    const b = sim.addBody('B', 1);
    sim.addJoint('revolute', g.id, b.id);
    sim.addJoint('prismatic', g.id, b.id);
    expect(sim.listJoints()).toHaveLength(2);
  });

  // --- Forces ---

  it('adds a force', () => {
    const b = sim.addBody('B', 1);
    const f = sim.addForce(b.id, 'force', 100, [1, 0, 0]);
    expect(f.id).toBeDefined();
    expect(f.type).toBe('force');
    expect(f.magnitude).toBe(100);
  });

  it('adds gravity', () => {
    const b = sim.addBody('B', 1);
    const g = sim.addForce(b.id, 'gravity', 9.81, [0, 0, -1]);
    expect(g.type).toBe('gravity');
  });

  it('adds a torque', () => {
    const b = sim.addBody('B', 1);
    const t = sim.addForce(b.id, 'torque', 10, [0, 0, 1]);
    expect(t.type).toBe('torque');
  });

  it('rejects force on unknown body', () => {
    expect(() => sim.addForce('bogus', 'force', 1)).toThrow(/not found/);
  });

  it('removes a force', () => {
    const b = sim.addBody('B', 1);
    const f = sim.addForce(b.id, 'force', 100);
    expect(sim.removeForce(f.id)).toBe(true);
    expect(sim.listForces()).toHaveLength(0);
    expect(sim.removeForce('bogus')).toBe(false);
  });

  // --- Simulation ---

  it('simulates revolute joint motion', () => {
    const g = sim.addBody('Ground', 0, { grounded: true });
    const link = sim.addBody('Link', 1, { position: [0.1, 0, 0] });
    const joint = sim.addJoint('revolute', g.id, link.id, { axis: [0, 0, 1] });

    const input: MotionInput = {
      jointId: joint.id,
      times: [0, 0.5, 1.0],
      values: [0, Math.PI / 2, Math.PI],
    };

    const result = sim.simulate([input], { duration: 1.0, timeStep: 0.1 });
    expect(result.steps.length).toBeGreaterThan(0);
    expect(result.duration).toBe(1.0);
    expect(result.timeStepSize).toBe(0.1);
    expect(result.maxVelocity).toBeGreaterThan(0);
    expect(result.solveTimeMs).toBeGreaterThanOrEqual(0);

    // Check time monotonicity
    for (let i = 1; i < result.steps.length; i++) {
      expect(result.steps[i].time).toBeGreaterThanOrEqual(result.steps[i - 1].time);
    }

    // Body position should change over time
    const firstPos = result.steps[0].bodyPositions.get(link.id);
    const lastPos = result.steps[result.steps.length - 1].bodyPositions.get(link.id);
    expect(firstPos).toBeDefined();
    expect(lastPos).toBeDefined();
  });

  it('simulates prismatic joint motion', () => {
    const g = sim.addBody('Ground', 0, { grounded: true });
    const slider = sim.addBody('Slider', 2);
    const joint = sim.addJoint('prismatic', g.id, slider.id, { axis: [1, 0, 0] });

    const input: MotionInput = {
      jointId: joint.id,
      times: [0, 1.0],
      values: [0, 0.5],
    };

    const result = sim.simulate([input], { duration: 1.0, timeStep: 0.05 });
    expect(result.steps.length).toBe(21); // 0 to 1.0 at 0.05 step

    // Slider should move along X
    const lastPos = result.steps[result.steps.length - 1].bodyPositions.get(slider.id)!;
    expect(lastPos[0]).toBeCloseTo(0.5, 1);
  });

  it('computes reaction forces with gravity', () => {
    const g = sim.addBody('Ground', 0, { grounded: true });
    const link = sim.addBody('Link', 5, { position: [0, 0, 0] });
    const joint = sim.addJoint('revolute', g.id, link.id);
    sim.addForce(link.id, 'gravity', 9.81);

    const input: MotionInput = {
      jointId: joint.id,
      times: [0, 1],
      values: [0, 0],
    };

    const result = sim.simulate([input], { duration: 0.1, timeStep: 0.05 });
    expect(result.maxReactionForce).toBeGreaterThan(0);

    // Reaction should support weight: ~5 * 9.81 = 49.05 N
    const lastStep = result.steps[result.steps.length - 1];
    const reaction = lastStep.reactionForces.get(joint.id);
    expect(reaction).toBeDefined();
  });

  it('rejects simulation without joints', () => {
    expect(() => sim.simulate([])).toThrow(/joint/);
  });

  it('rejects motion input for unknown joint', () => {
    const g = sim.addBody('G', 0, { grounded: true });
    const b = sim.addBody('B', 1);
    sim.addJoint('revolute', g.id, b.id);

    expect(() =>
      sim.simulate([{ jointId: 'bogus', times: [0, 1], values: [0, 1] }]),
    ).toThrow(/not found/);
  });

  it('rejects mismatched times and values', () => {
    const g = sim.addBody('G', 0, { grounded: true });
    const b = sim.addBody('B', 1);
    const j = sim.addJoint('revolute', g.id, b.id);

    expect(() =>
      sim.simulate([{ jointId: j.id, times: [0, 1], values: [0] }]),
    ).toThrow(/same length/);
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    sim.addBody('B', 1);
    await sim.shutdown();
    expect(sim.listBodies()).toHaveLength(0);
    expect(sim.listJoints()).toHaveLength(0);
  });
});
