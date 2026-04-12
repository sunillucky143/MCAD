/**
 * Comprehension Tool Registration — Doc 01 §7.2, Doc 03
 *
 * MCP tools for the 5-pass DKD comprehension pipeline:
 *   comprehension.run  — kick off full pipeline for a document
 *   comprehension.status — check pipeline progress
 *   dkd.get — read the completed DKD (Doc 01 table: dkd.get)
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { ComprehensionEngine } from '@mcp-cad/comprehension-engine';

/** Singleton engine shared across the three tools. */
const engine = new ComprehensionEngine();
engine.initialize({});

export function createComprehensionTools(): MCPToolDefinition[] {
  return [
    {
      name: 'comprehension.run',
      description:
        'Run the full 5-pass comprehension pipeline for an imported document. ' +
        'Returns the completed DesignKnowledgeDocument on success.',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string', description: 'Document to comprehend' },
          shapeHandle: {
            type: 'string',
            description: 'Geometry kernel shape handle for the imported solid',
          },
          sourceFormat: {
            type: 'string',
            description: 'Import format (e.g. STEP, IGES)',
          },
          fileMetadata: {
            type: 'object',
            description: 'Optional metadata bag passed to intent + DKD passes',
          },
        },
        required: ['documentId', 'shapeHandle', 'sourceFormat'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'comprehension-engine',
      version: '0.1.0',
      handler: async (input) => {
        const documentId = input.documentId as string;
        const shapeHandle = input.shapeHandle as string;
        const sourceFormat = input.sourceFormat as string;
        const fileMetadata = input.fileMetadata as Record<string, unknown> | undefined;

        // Pass 1 — geometry scan
        await engine.runScan(documentId, shapeHandle, sourceFormat);
        // Pass 2 — multi-view render
        await engine.runMultiView(documentId);
        // Pass 3 + 4 can overlap — intent (LLM) and dependency map (deterministic)
        const [, ] = await Promise.all([
          engine.runIntent(documentId, fileMetadata),
          engine.runDependencyMap(documentId),
        ]);
        // Pass 5 — DKD synthesis
        const dkd = await engine.runSynthesis(documentId, fileMetadata);
        return dkd;
      },
    },
    {
      name: 'comprehension.status',
      description: 'Get the current comprehension pipeline status for a document.',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string', description: 'Document ID to check' },
        },
        required: ['documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'comprehension-engine',
      version: '0.1.0',
      handler: async (input) => {
        const documentId = input.documentId as string;
        const job = engine.getJob(documentId);
        return {
          documentId,
          status: engine.getStatus(documentId),
          hasCompletedDKD: engine.hasCompletedDKD(documentId),
          startedAt: job?.startedAt ?? null,
          completedAt: job?.completedAt ?? null,
          error: job?.error ?? null,
        };
      },
    },
    {
      name: 'dkd.get',
      description:
        'Read the Design Knowledge Document (DKD) for a document. ' +
        'Returns null if comprehension has not completed.',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string', description: 'Document ID' },
        },
        required: ['documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'comprehension-engine',
      version: '0.1.0',
      handler: async (input) => {
        const documentId = input.documentId as string;
        const dkd = engine.getDKD(documentId);
        if (!dkd) {
          return {
            documentId,
            dkd: null,
            message: engine.hasCompletedDKD(documentId)
              ? 'DKD completed but not stored (unexpected)'
              : 'Comprehension has not completed for this document',
          };
        }
        return { documentId, dkd };
      },
    },
  ];
}
