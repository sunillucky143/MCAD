/**
 * FEA Tool Registration — Doc 02 §9.2, M3.3.6
 *
 * MCP tools for FEA: setup, materials, boundary conditions,
 * solve, and results post-processing.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { FEASolver } from '@mcp-cad/fea-solver';
import type { AnalysisType, BCType, Material } from '@mcp-cad/fea-solver';

const feaSolver = new FEASolver();
feaSolver.initialize({});

export function createFEATools(): MCPToolDefinition[] {
  return [
    {
      name: 'fea.setup',
      description: 'Create a new FEA analysis setup for a mesh',
      inputSchema: {
        type: 'object',
        properties: {
          meshId: { type: 'string', description: 'Mesh ID to analyse' },
          analysisType: {
            type: 'string',
            enum: ['static', 'thermal', 'modal'],
            description: 'Analysis type (default static)',
          },
        },
        required: ['meshId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'fea-solver',
      version: '0.1.0',
      handler: async (input) => {
        const setup = feaSolver.createSetup(
          input.meshId as string,
          (input.analysisType as AnalysisType) || 'static',
        );
        return { setupId: setup.id, analysisType: setup.analysisType, meshId: setup.meshId };
      },
    },
    {
      name: 'fea.add_material',
      description: 'Add a custom material to the library or assign an existing material to a body',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'FEA setup ID (for assignment)' },
          targetId: { type: 'string', description: 'Body/region ID to assign material to' },
          materialName: { type: 'string', description: 'Material name (from library or custom)' },
          youngsModulus: { type: 'number', description: 'Young\'s modulus (Pa) — for custom material' },
          poissonsRatio: { type: 'number', description: 'Poisson\'s ratio — for custom material' },
          density: { type: 'number', description: 'Density (kg/m³) — for custom material' },
          yieldStrength: { type: 'number', description: 'Yield strength (Pa) — for custom material' },
        },
        required: ['setupId', 'targetId', 'materialName'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'fea-solver',
      version: '0.1.0',
      handler: async (input) => {
        // If custom properties provided, add to library first
        if (input.youngsModulus !== undefined) {
          feaSolver.addMaterial({
            name: input.materialName as string,
            youngsModulus: input.youngsModulus as number,
            poissonsRatio: (input.poissonsRatio as number) ?? 0.3,
            density: (input.density as number) ?? 7800,
            yieldStrength: (input.yieldStrength as number) ?? 250e6,
          });
        }
        feaSolver.assignMaterial(
          input.setupId as string,
          input.targetId as string,
          input.materialName as string,
        );
        return { assigned: true, material: input.materialName };
      },
    },
    {
      name: 'fea.add_bc',
      description: 'Add a boundary condition (constraint or load) to an FEA setup',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'FEA setup ID' },
          targetId: { type: 'string', description: 'Face/edge/vertex ID' },
          type: {
            type: 'string',
            enum: ['fixed', 'pinned', 'roller', 'displacement', 'force', 'pressure', 'temperature'],
            description: 'BC type',
          },
          magnitude: { type: 'number', description: 'Magnitude (N, Pa, mm, or °C depending on type)' },
          direction: {
            type: 'array',
            items: { type: 'number' },
            description: 'Direction vector [x,y,z] for force/displacement',
          },
        },
        required: ['setupId', 'targetId', 'type', 'magnitude'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'fea-solver',
      version: '0.1.0',
      handler: async (input) => {
        return feaSolver.addBoundaryCondition(
          input.setupId as string,
          input.targetId as string,
          input.type as BCType,
          input.magnitude as number,
          input.direction as [number, number, number] | undefined,
        );
      },
    },
    {
      name: 'fea.solve',
      description: 'Run the FEA solver on a configured setup',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'FEA setup ID to solve' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'fea-solver',
      version: '0.1.0',
      handler: async (input) => {
        const result = feaSolver.solve(input.setupId as string);
        return {
          converged: result.converged,
          maxDisplacement: result.maxDisplacement,
          maxVonMises: result.maxVonMises,
          minSafetyFactor: result.minSafetyFactor,
          solveTimeMs: result.solveTimeMs,
        };
      },
    },
    {
      name: 'fea.results',
      description: 'Get detailed FEA results: stress, displacement, and safety factor summaries',
      inputSchema: {
        type: 'object',
        properties: {
          setupId: { type: 'string', description: 'FEA setup ID' },
        },
        required: ['setupId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'fea-solver',
      version: '0.1.0',
      handler: async (input) => {
        const setupId = input.setupId as string;
        return {
          stress: feaSolver.getStressSummary(setupId),
          displacement: feaSolver.getDisplacementSummary(setupId),
          safetyFactor: feaSolver.getSafetyFactorSummary(setupId),
        };
      },
    },
    {
      name: 'fea.list_materials',
      description: 'List all materials in the FEA material library',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'fea-solver',
      version: '0.1.0',
      handler: async () => {
        return feaSolver.listMaterials().map((m) => ({
          name: m.name,
          youngsModulus: m.youngsModulus,
          poissonsRatio: m.poissonsRatio,
          density: m.density,
          yieldStrength: m.yieldStrength,
        }));
      },
    },
  ];
}
