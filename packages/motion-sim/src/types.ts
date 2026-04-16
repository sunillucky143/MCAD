/**
 * Motion Simulation Types — Doc 02 §9
 *
 * Kinematic joints, bodies, forces, and simulation results
 * for mechanism motion analysis.
 */

/** Joint types. */
export type JointType = 'revolute' | 'prismatic' | 'cylindrical' | 'spherical' | 'fixed';

/** A 3D vector. */
export type Vec3 = [number, number, number];

/** A rigid body in the mechanism. */
export interface Body {
  id: string;
  name: string;
  /** Mass (kg). */
  mass: number;
  /** Center of mass position [x, y, z] (m). */
  position: Vec3;
  /** Orientation as Euler angles [rx, ry, rz] (rad). */
  orientation: Vec3;
  /** Moment of inertia [Ixx, Iyy, Izz] (kg·m²). */
  inertia: Vec3;
  /** Whether this body is grounded (fixed to world). */
  grounded: boolean;
}

/** A kinematic joint connecting two bodies. */
export interface Joint {
  id: string;
  type: JointType;
  /** First body ID (or 'ground'). */
  bodyA: string;
  /** Second body ID. */
  bodyB: string;
  /** Joint axis direction [x, y, z]. */
  axis: Vec3;
  /** Joint origin [x, y, z] (m). */
  origin: Vec3;
  /** Current joint value (angle in rad for revolute, distance in m for prismatic). */
  value: number;
  /** Joint velocity (rad/s or m/s). */
  velocity: number;
  /** Joint limits [min, max]. */
  limits?: [number, number];
}

/** An applied force or torque. */
export interface AppliedForce {
  id: string;
  /** Target body ID. */
  bodyId: string;
  /** Force type. */
  type: 'force' | 'torque' | 'gravity';
  /** Direction vector. */
  direction: Vec3;
  /** Magnitude (N or N·m). */
  magnitude: number;
}

/** Motion input — prescribed joint motion over time. */
export interface MotionInput {
  jointId: string;
  /** Time points (s). */
  times: number[];
  /** Joint values at each time point. */
  values: number[];
}

/** Per-timestep state snapshot. */
export interface TimeStep {
  time: number;
  /** Body positions at this timestep: bodyId → position. */
  bodyPositions: Map<string, Vec3>;
  /** Body velocities at this timestep: bodyId → velocity. */
  bodyVelocities: Map<string, Vec3>;
  /** Joint values at this timestep: jointId → value. */
  jointValues: Map<string, number>;
  /** Joint velocities: jointId → velocity. */
  jointVelocities: Map<string, number>;
  /** Reaction forces at joints: jointId → force vector. */
  reactionForces: Map<string, Vec3>;
}

/** Motion simulation result. */
export interface MotionResult {
  setupId: string;
  duration: number;
  timeStepSize: number;
  steps: TimeStep[];
  /** Peak values. */
  maxVelocity: number;
  maxAcceleration: number;
  maxReactionForce: number;
  solveTimeMs: number;
}
