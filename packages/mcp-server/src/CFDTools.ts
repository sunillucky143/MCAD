/**
 * CFD Tool Registration — Doc 02 §9.3, M3.4.5
 *
 * MCP tools for CFD: setup, boundaries, solve, results.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { CFDSolver } from '@mcp-cad/cfd-solver';
import type { CFDBoundaryType, FlowRegime, SolverAlgorithm } from '@mcp-cad/cfd-solver';

const cfdSolver = new CFDSolver();
cfdSolver.initialize({});

export function createCFDTools(): MCPToolDefinition[] {
  return [
    {
      name: 'cfd.setup',
      description: 'Create a CFD analysis setup with fluid and solver settings',
      inputSchema: {
        type: 'object',
        properties: {
          meshId: { type: 'string', description: 'Mesh ID for the flow domain' },
          fluidName: { type: 'string', description: 'Fluid name (Air, Water, Oil SAE 30, or custom)' },
          regime: { type: 'string', enum: ['laminar', 'turbulent'], description: 'Flow regime (default turbulent)' },
          algorithm: { type: 'string', enum: ['SIMPLE', 'SIMPLEC', 'PISO'], description: 'Solver algorithm (default SIMPLE)' },
          maxIterations: { type: 'number', description: 'Max iterations (default 1000)' },
          referenceArea: { type: 'number', description: 'Reference area for force coefficients (m²)' },
        },
        required: ['meshId', 'fluidName'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'cfd-solver',
      version: '0.1.0',
      handler: async (input) => {
        const setup = cfdSolver.createSetup(
          input.meshId as string,
          input.fluidName as string,
          {
            regime: input.regime as FlowRegime | undefined,
            algorithm: input.algorithm as SolverAlgorithm | undefined,
            maxIterations: input.maxIterations as number | undefined,
            referenceArea: input.referenceArea as number | undefined,
          },
        );
        return { setupId: setup.id, fluid: setup.fluid.name, regime: setup.regime, algorithm: setup.algorithm };
      },
    },
    {
      name: 'cfd.set_boundary',
      description: 'Add a boundary condition (inlet, outlet, wall, symmetry) to a CFD setup',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'CFD setup ID' },
          faceId: { type: 'string', description: 'Face ID on the mesh' },
          type: { type: 'string', enum: ['inlet', 'outlet', 'wall', 'symmetry', 'freestream'], description: 'Boundary type' },
          velocity: { type: 'array', items: { type: 'number' }, description: 'Velocity [vx,vy,vz] m/s (for inlet)' },
          pressure: { type: 'number', description: 'Pressure in Pa (for outlet)' },
          temperature: { type: 'number', description: 'Temperature in K' },
          roughness: { type: 'number', description: 'Wall roughness in m' },
        },
        required: ['setupId', 'faceId', 'type'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'cfd-solver',
      version: '0.1.0',
      handler: async (input) => {
        return cfdSolver.addBoundary(
          input.setupId as string,
          input.faceId as string,
          input.type as CFDBoundaryType,
          {
            velocity: input.velocity as [number, number, number] | undefined,
            pressure: input.pressure as number | undefined,
            temperature: input.temperature as number | undefined,
            roughness: input.roughness as number | undefined,
          },
        );
      },
    },
    {
      name: 'cfd.solve',
      description: 'Run the CFD solver on a configured setup',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'CFD setup ID to solve' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'cfd-solver',
      version: '0.1.0',
      handler: async (input) => {
        const result = cfdSolver.solve(input.setupId as string);
        return {
          converged: result.converged,
          iterations: result.iterations,
          reynoldsNumber: result.reynoldsNumber,
          velocity: result.velocity,
          pressure: result.pressure,
          forces: result.forces,
          massFlowRate: result.massFlowRate,
          solveTimeMs: result.solveTimeMs,
        };
      },
    },
    {
      name: 'cfd.results',
      description: 'Get detailed CFD results including cell data and residuals',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'CFD setup ID' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'cfd-solver',
      version: '0.1.0',
      handler: async (input) => {
        const result = cfdSolver.getResult(input.setupId as string);
        if (!result) throw new Error(`No result for setup ${input.setupId}`);
        return result;
      },
    },
  ];
}
