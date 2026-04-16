/**
 * Motion Simulation Tool Registration — Doc 02 §9, M3.5.5
 *
 * MCP tools for motion simulation: add joints, forces, simulate, results.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { MotionSim } from '@mcp-cad/motion-sim';
import type { JointType, Vec3, MotionInput } from '@mcp-cad/motion-sim';

const motionSim = new MotionSim();
motionSim.initialize({});

export function createMotionTools(): MCPToolDefinition[] {
  return [
    {
      name: 'motion.add_body',
      description: 'Add a rigid body to the motion simulation',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Body name' },
          mass: { type: 'number', description: 'Mass in kg' },
          position: { type: 'array', items: { type: 'number' }, description: 'Position [x,y,z] in m' },
          grounded: { type: 'boolean', description: 'Whether body is fixed to world' },
        },
        required: ['name', 'mass'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'motion-sim',
      version: '0.1.0',
      handler: async (input) => {
        return motionSim.addBody(
          input.name as string,
          input.mass as number,
          {
            position: input.position as Vec3 | undefined,
            grounded: input.grounded as boolean | undefined,
          },
        );
      },
    },
    {
      name: 'motion.add_joint',
      description: 'Add a kinematic joint between two bodies',
      inputSchema: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['revolute', 'prismatic', 'cylindrical', 'spherical', 'fixed'], description: 'Joint type' },
          bodyA: { type: 'string', description: 'First body ID (or "ground")' },
          bodyB: { type: 'string', description: 'Second body ID' },
          axis: { type: 'array', items: { type: 'number' }, description: 'Joint axis [x,y,z]' },
          origin: { type: 'array', items: { type: 'number' }, description: 'Joint origin [x,y,z] in m' },
          limits: { type: 'array', items: { type: 'number' }, description: 'Joint limits [min, max]' },
        },
        required: ['type', 'bodyA', 'bodyB'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'motion-sim',
      version: '0.1.0',
      handler: async (input) => {
        return motionSim.addJoint(
          input.type as JointType,
          input.bodyA as string,
          input.bodyB as string,
          {
            axis: input.axis as Vec3 | undefined,
            origin: input.origin as Vec3 | undefined,
            limits: input.limits as [number, number] | undefined,
          },
        );
      },
    },
    {
      name: 'motion.add_force',
      description: 'Apply a force, torque, or gravity to a body',
      inputSchema: {
        type: 'object',
        properties: {
          bodyId: { type: 'string', description: 'Target body ID' },
          type: { type: 'string', enum: ['force', 'torque', 'gravity'], description: 'Force type' },
          magnitude: { type: 'number', description: 'Magnitude (N or N·m)' },
          direction: { type: 'array', items: { type: 'number' }, description: 'Direction [x,y,z]' },
        },
        required: ['bodyId', 'type', 'magnitude'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'motion-sim',
      version: '0.1.0',
      handler: async (input) => {
        return motionSim.addForce(
          input.bodyId as string,
          input.type as 'force' | 'torque' | 'gravity',
          input.magnitude as number,
          input.direction as Vec3 | undefined,
        );
      },
    },
    {
      name: 'motion.simulate',
      description: 'Run forward kinematics/dynamics simulation with prescribed joint motions',
      inputSchema: {
        type: 'object',
        properties: {
          motionInputs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                jointId: { type: 'string' },
                times: { type: 'array', items: { type: 'number' } },
                values: { type: 'array', items: { type: 'number' } },
              },
              required: ['jointId', 'times', 'values'],
            },
            description: 'Prescribed joint motions',
          },
          duration: { type: 'number', description: 'Simulation duration in seconds' },
          timeStep: { type: 'number', description: 'Time step in seconds' },
        },
        required: ['motionInputs'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'motion-sim',
      version: '0.1.0',
      handler: async (input) => {
        const result = motionSim.simulate(
          input.motionInputs as MotionInput[],
          {
            duration: input.duration as number | undefined,
            timeStep: input.timeStep as number | undefined,
          },
        );
        return {
          setupId: result.setupId,
          duration: result.duration,
          steps: result.steps.length,
          maxVelocity: result.maxVelocity,
          maxAcceleration: result.maxAcceleration,
          maxReactionForce: result.maxReactionForce,
          solveTimeMs: result.solveTimeMs,
        };
      },
    },
    {
      name: 'motion.results',
      description: 'Get detailed motion simulation results',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'Simulation result ID' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'motion-sim',
      version: '0.1.0',
      handler: async (input) => {
        const result = motionSim.getResult(input.setupId as string);
        if (!result) throw new Error(`No result with id ${input.setupId}`);
        return result;
      },
    },
  ];
}
