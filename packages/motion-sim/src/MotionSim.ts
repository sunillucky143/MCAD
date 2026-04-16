/**
 * Motion Simulation — Doc 02 §9
 *
 * Kinematic and dynamic simulation of mechanisms: rigid bodies,
 * joints (revolute, prismatic, cylindrical, spherical, fixed),
 * applied forces/torques/gravity, and forward kinematics solver.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  Body,
  Joint,
  JointType,
  AppliedForce,
  MotionInput,
  MotionResult,
  TimeStep,
  Vec3,
} from './types';

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

export class MotionSim implements IModule {
  readonly id = 'motion-sim';
  readonly version = '0.1.0';
  readonly dependencies = ['assembly-engine'];

  private bodies = new Map<string, Body>();
  private joints = new Map<string, Joint>();
  private forces: AppliedForce[] = [];
  private results = new Map<string, MotionResult>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.bodies.clear();
    this.joints.clear();
    this.forces = [];
    this.results.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.bodies.size} bodies, ${this.joints.size} joints`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.bodies.clear();
    this.joints.clear();
    this.forces = [];
    this.results.clear();
  }

  // --- Bodies ---

  addBody(
    name: string,
    mass: number,
    options: {
      position?: Vec3;
      orientation?: Vec3;
      inertia?: Vec3;
      grounded?: boolean;
    } = {},
  ): Body {
    if (!name) throw new Error('Body name is required');
    if (mass <= 0 && !options.grounded) throw new Error('Mass must be positive for non-grounded bodies');

    const body: Body = {
      id: genId('body'),
      name,
      mass: options.grounded ? 0 : mass,
      position: options.position ?? [0, 0, 0],
      orientation: options.orientation ?? [0, 0, 0],
      inertia: options.inertia ?? [1, 1, 1],
      grounded: options.grounded ?? false,
    };
    this.bodies.set(body.id, body);
    return body;
  }

  getBody(bodyId: string): Body | undefined {
    return this.bodies.get(bodyId);
  }

  listBodies(): Body[] {
    return Array.from(this.bodies.values());
  }

  // --- Joints ---

  addJoint(
    type: JointType,
    bodyA: string,
    bodyB: string,
    options: {
      axis?: Vec3;
      origin?: Vec3;
      limits?: [number, number];
    } = {},
  ): Joint {
    if (bodyA !== 'ground' && !this.bodies.has(bodyA)) {
      throw new Error(`Body '${bodyA}' not found`);
    }
    if (!this.bodies.has(bodyB)) {
      throw new Error(`Body '${bodyB}' not found`);
    }

    const joint: Joint = {
      id: genId('joint'),
      type,
      bodyA,
      bodyB,
      axis: options.axis ?? [0, 0, 1],
      origin: options.origin ?? [0, 0, 0],
      value: 0,
      velocity: 0,
      limits: options.limits,
    };
    this.joints.set(joint.id, joint);
    return joint;
  }

  getJoint(jointId: string): Joint | undefined {
    return this.joints.get(jointId);
  }

  listJoints(): Joint[] {
    return Array.from(this.joints.values());
  }

  // --- Forces ---

  addForce(
    bodyId: string,
    type: 'force' | 'torque' | 'gravity',
    magnitude: number,
    direction: Vec3 = [0, 0, -1],
  ): AppliedForce {
    if (!this.bodies.has(bodyId)) {
      throw new Error(`Body '${bodyId}' not found`);
    }

    const force: AppliedForce = {
      id: genId('force'),
      bodyId,
      type,
      direction,
      magnitude,
    };
    this.forces.push(force);
    return force;
  }

  listForces(): AppliedForce[] {
    return [...this.forces];
  }

  removeForce(forceId: string): boolean {
    const idx = this.forces.findIndex((f) => f.id === forceId);
    if (idx === -1) return false;
    this.forces.splice(idx, 1);
    return true;
  }

  // --- Simulation ---

  /**
   * Run forward kinematics simulation with prescribed motion inputs.
   * Uses Euler integration for simplicity.
   */
  simulate(
    motionInputs: MotionInput[],
    options: {
      duration?: number;
      timeStep?: number;
    } = {},
  ): MotionResult {
    const startTime = Date.now();
    const duration = options.duration ?? 1.0;
    const dt = options.timeStep ?? 0.01;

    if (this.joints.size === 0) {
      throw new Error('At least one joint is required for simulation');
    }

    // Validate motion inputs reference existing joints
    for (const input of motionInputs) {
      if (!this.joints.has(input.jointId)) {
        throw new Error(`Joint '${input.jointId}' not found`);
      }
      if (input.times.length !== input.values.length) {
        throw new Error('Motion input times and values must have same length');
      }
    }

    const steps: TimeStep[] = [];
    let maxVelocity = 0;
    let maxAcceleration = 0;
    let maxReactionForce = 0;
    let prevVelocities = new Map<string, number>();

    const numSteps = Math.ceil(duration / dt);

    for (let step = 0; step <= numSteps; step++) {
      const t = step * dt;

      // Interpolate prescribed joint values
      for (const input of motionInputs) {
        const joint = this.joints.get(input.jointId)!;
        joint.value = this.interpolate(input.times, input.values, t);

        // Compute velocity via finite difference
        const tPrev = Math.max(0, t - dt);
        const prevVal = this.interpolate(input.times, input.values, tPrev);
        joint.velocity = dt > 0 ? (joint.value - prevVal) / dt : 0;
      }

      // Compute body positions from joint kinematics
      const bodyPositions = new Map<string, Vec3>();
      const bodyVelocities = new Map<string, Vec3>();
      const jointValues = new Map<string, number>();
      const jointVelocities = new Map<string, number>();
      const reactionForces = new Map<string, Vec3>();

      for (const joint of this.joints.values()) {
        jointValues.set(joint.id, joint.value);
        jointVelocities.set(joint.id, joint.velocity);

        const bodyB = this.bodies.get(joint.bodyB);
        if (!bodyB) continue;

        // Forward kinematics: compute body position from joint
        const pos = this.forwardKinematics(joint, t);
        bodyPositions.set(bodyB.id, pos);

        // Velocity from joint velocity
        const vel = this.jointToBodyVelocity(joint);
        bodyVelocities.set(bodyB.id, vel);

        const velMag = Math.sqrt(vel[0] ** 2 + vel[1] ** 2 + vel[2] ** 2);
        if (velMag > maxVelocity) maxVelocity = velMag;

        // Acceleration
        const prevVel = prevVelocities.get(joint.id) ?? 0;
        const accel = dt > 0 ? Math.abs(joint.velocity - prevVel) / dt : 0;
        if (accel > maxAcceleration) maxAcceleration = accel;

        // Reaction forces (simplified: F = m*a + gravity)
        const totalForce = this.computeReactionForce(bodyB, joint, accel);
        reactionForces.set(joint.id, totalForce);
        const forceMag = Math.sqrt(totalForce[0] ** 2 + totalForce[1] ** 2 + totalForce[2] ** 2);
        if (forceMag > maxReactionForce) maxReactionForce = forceMag;
      }

      // Grounded bodies stay at origin
      for (const body of this.bodies.values()) {
        if (body.grounded && !bodyPositions.has(body.id)) {
          bodyPositions.set(body.id, [...body.position] as Vec3);
          bodyVelocities.set(body.id, [0, 0, 0]);
        }
      }

      // Save previous velocities for acceleration calc
      prevVelocities = new Map(jointVelocities);

      steps.push({ time: Math.round(t * 1000) / 1000, bodyPositions, bodyVelocities, jointValues, jointVelocities, reactionForces });
    }

    const result: MotionResult = {
      setupId: `motion-${Date.now()}`,
      duration,
      timeStepSize: dt,
      steps,
      maxVelocity: Math.round(maxVelocity * 1000) / 1000,
      maxAcceleration: Math.round(maxAcceleration * 100) / 100,
      maxReactionForce: Math.round(maxReactionForce * 100) / 100,
      solveTimeMs: Date.now() - startTime,
    };

    this.results.set(result.setupId, result);
    return result;
  }

  getResult(setupId: string): MotionResult | undefined {
    return this.results.get(setupId);
  }

  // --- Kinematics helpers ---

  private forwardKinematics(joint: Joint, _t: number): Vec3 {
    const [ox, oy, oz] = joint.origin;
    const [ax, ay, az] = joint.axis;
    const v = joint.value;

    switch (joint.type) {
      case 'revolute': {
        // Rotate around axis by joint value (angle)
        const r = 0.1; // arm length
        return [
          ox + r * Math.cos(v) * (1 - ax * ax) + r * ax,
          oy + r * Math.cos(v) * (1 - ay * ay) + r * ay,
          oz + r * Math.sin(v) * az,
        ];
      }
      case 'prismatic':
        // Translate along axis by joint value
        return [ox + ax * v, oy + ay * v, oz + az * v];
      case 'cylindrical':
        return [ox + ax * v, oy + ay * v, oz + az * v];
      case 'spherical':
        return [
          ox + 0.1 * Math.sin(v) * Math.cos(v * 0.5),
          oy + 0.1 * Math.sin(v) * Math.sin(v * 0.5),
          oz + 0.1 * Math.cos(v),
        ];
      case 'fixed':
        return [ox, oy, oz];
    }
  }

  private jointToBodyVelocity(joint: Joint): Vec3 {
    const [ax, ay, az] = joint.axis;
    const w = joint.velocity;

    if (joint.type === 'prismatic' || joint.type === 'cylindrical') {
      return [ax * w, ay * w, az * w];
    }
    // Rotational: tangential velocity = ω × r
    const r = 0.1;
    return [-ay * w * r, ax * w * r, az * w * r * 0.1];
  }

  private computeReactionForce(body: Body, joint: Joint, accel: number): Vec3 {
    const m = body.mass;
    const g = 9.81;

    // Gravity forces on body
    let gx = 0, gy = 0, gz = -m * g;
    for (const f of this.forces) {
      if (f.bodyId === body.id) {
        if (f.type === 'gravity') {
          gz = -m * f.magnitude;
        } else if (f.type === 'force') {
          gx += f.direction[0] * f.magnitude;
          gy += f.direction[1] * f.magnitude;
          gz += f.direction[2] * f.magnitude;
        }
      }
    }

    // Reaction = -gravity - m*a along joint axis
    const [ax, ay, az] = joint.axis;
    const inertialForce = m * accel;

    return [
      -gx + ax * inertialForce,
      -gy + ay * inertialForce,
      -gz + az * inertialForce,
    ];
  }

  private interpolate(times: number[], values: number[], t: number): number {
    if (times.length === 0) return 0;
    if (t <= times[0]) return values[0];
    if (t >= times[times.length - 1]) return values[values.length - 1];

    for (let i = 0; i < times.length - 1; i++) {
      if (t >= times[i] && t <= times[i + 1]) {
        const frac = (t - times[i]) / (times[i + 1] - times[i]);
        return values[i] + frac * (values[i + 1] - values[i]);
      }
    }
    return values[values.length - 1];
  }
}
