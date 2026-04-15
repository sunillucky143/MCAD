/**
 * Simulation Tool Registration — Doc 02 §9.1, M3.1.6
 *
 * MCP tools for simulation job management: submit, status,
 * results, cancel, and list.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { SimManager } from '@mcp-cad/sim-manager';
import type { SimJobParams, JobStatus, SimulationType } from '@mcp-cad/sim-manager';

const simManager = new SimManager();
simManager.initialize({});

export function createSimTools(): MCPToolDefinition[] {
  return [
    {
      name: 'sim.submit',
      description: 'Submit a simulation job (FEA, CFD, motion) and run it',
      inputSchema: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['fea_static', 'fea_thermal', 'fea_fatigue', 'cfd_steady', 'cfd_transient', 'motion', 'custom'],
            description: 'Simulation type',
          },
          documentId: { type: 'string', description: 'Document/shape ID to simulate' },
          meshId: { type: 'string', description: 'Pre-generated mesh ID (optional)' },
          solverConfig: { type: 'object', description: 'Solver-specific configuration' },
          boundaryConditions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                targetId: { type: 'string' },
                type: { type: 'string' },
                values: { type: 'object' },
              },
              required: ['id', 'targetId', 'type', 'values'],
            },
            description: 'Boundary conditions',
          },
          materials: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                targetId: { type: 'string' },
                materialName: { type: 'string' },
                properties: { type: 'object' },
              },
              required: ['targetId', 'materialName', 'properties'],
            },
            description: 'Material assignments',
          },
        },
        required: ['type', 'documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'sim-manager',
      version: '0.1.0',
      handler: async (input) => {
        const params: SimJobParams = {
          type: input.type as SimulationType,
          documentId: input.documentId as string,
          meshId: input.meshId as string | undefined,
          solverConfig: (input.solverConfig as Record<string, unknown>) ?? {},
          boundaryConditions: (input.boundaryConditions as SimJobParams['boundaryConditions']) ?? [],
          materials: (input.materials as SimJobParams['materials']) ?? [],
        };
        return simManager.submitAndRun(params);
      },
    },
    {
      name: 'sim.status',
      description: 'Get the status of a simulation job',
      inputSchema: {
        type: 'object',
        properties: {
          jobId: { type: 'string', description: 'Job ID' },
        },
        required: ['jobId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'sim-manager',
      version: '0.1.0',
      handler: async (input) => {
        const job = simManager.getJob(input.jobId as string);
        if (!job) throw new Error(`No job with id ${input.jobId}`);
        return { jobId: job.id, status: job.status, progress: job.progress, error: job.error };
      },
    },
    {
      name: 'sim.result',
      description: 'Get the result of a completed simulation job',
      inputSchema: {
        type: 'object',
        properties: {
          jobId: { type: 'string', description: 'Job ID' },
        },
        required: ['jobId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'sim-manager',
      version: '0.1.0',
      handler: async (input) => {
        const result = simManager.getJobResult(input.jobId as string);
        if (!result) throw new Error(`No result for job ${input.jobId}`);
        return result;
      },
    },
    {
      name: 'sim.cancel',
      description: 'Cancel a pending or running simulation job',
      inputSchema: {
        type: 'object',
        properties: {
          jobId: { type: 'string', description: 'Job ID to cancel' },
        },
        required: ['jobId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'sim-manager',
      version: '0.1.0',
      handler: async (input) => {
        return simManager.cancelJob(input.jobId as string);
      },
    },
    {
      name: 'sim.list',
      description: 'List simulation jobs, optionally filtered by status or type',
      inputSchema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
            description: 'Filter by status',
          },
          type: {
            type: 'string',
            enum: ['fea_static', 'fea_thermal', 'fea_fatigue', 'cfd_steady', 'cfd_transient', 'motion', 'custom'],
            description: 'Filter by simulation type',
          },
        },
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'sim-manager',
      version: '0.1.0',
      handler: async (input) => {
        return simManager.listJobs({
          status: input.status as JobStatus | undefined,
          type: input.type as SimulationType | undefined,
        });
      },
    },
  ];
}
