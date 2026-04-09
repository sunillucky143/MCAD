/**
 * PDM Tool Registration — Doc 02 §10, Doc 03 §2.5
 *
 * MCP tools for product data management: commit, history, diff, checkout.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { PDMService } from '@mcp-cad/pdm-service';

const pdm = new PDMService();
pdm.initialize({});

export function createPDMTools(): MCPToolDefinition[] {
  return [
    {
      name: 'pdm.commit',
      description: 'Create a new revision of a document (Git commit + DB record)',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string' },
          description: { type: 'string', description: 'Changelog / commit message' },
          snapshot: { type: 'object', description: 'Serialized document state' },
          revisionLabel: { type: 'string', description: 'Custom label (e.g. "v1.0.0")' },
          authorId: { type: 'string' },
          authorType: { type: 'string', enum: ['human', 'ai'] },
        },
        required: ['documentId', 'description', 'snapshot'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'pdm-service',
      version: '0.1.0',
      handler: async (input) => {
        return pdm.commit(
          input.documentId as string,
          input.description as string,
          input.snapshot as Record<string, unknown>,
          {
            revisionLabel: input.revisionLabel as string | undefined,
            authorId: input.authorId as string | undefined,
            authorType: input.authorType as 'human' | 'ai' | undefined,
          },
        );
      },
    },
    {
      name: 'pdm.get_history',
      description: 'Get revision history for a document (most recent first)',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string' },
          limit: { type: 'number', description: 'Max revisions to return' },
        },
        required: ['documentId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'pdm-service',
      version: '0.1.0',
      handler: async (input) => {
        return pdm.getHistory(
          input.documentId as string,
          input.limit as number | undefined,
        );
      },
    },
    {
      name: 'pdm.diff',
      description: 'Feature-level diff between two revisions',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string' },
          revA: { type: 'string', description: 'Revision A ID' },
          revB: { type: 'string', description: 'Revision B ID' },
        },
        required: ['documentId', 'revA', 'revB'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'pdm-service',
      version: '0.1.0',
      handler: async (input) => {
        return pdm.diff(
          input.documentId as string,
          input.revA as string,
          input.revB as string,
        );
      },
    },
    {
      name: 'pdm.checkout',
      description: 'Load a historical revision into the session',
      inputSchema: {
        type: 'object',
        properties: {
          documentId: { type: 'string' },
          revisionId: { type: 'string' },
        },
        required: ['documentId', 'revisionId'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'pdm-service',
      version: '0.1.0',
      handler: async (input) => {
        return pdm.checkout(
          input.documentId as string,
          input.revisionId as string,
        );
      },
    },
  ];
}
