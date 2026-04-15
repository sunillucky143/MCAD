/**
 * ECO Tool Registration — Doc 02 §10, M2.5.6
 *
 * MCP tools for Engineering Change Orders: create, submit, approve,
 * reject, transition, impact analysis, and revision gating.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { ECOWorkflow } from '@mcp-cad/eco-workflow';
import type { ECOStatus, ECOPriority } from '@mcp-cad/eco-workflow';

const ecoWorkflow = new ECOWorkflow();
ecoWorkflow.initialize({});

export function createECOTools(): MCPToolDefinition[] {
  return [
    {
      name: 'eco.create',
      description: 'Create a new Engineering Change Order in Draft status',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'ECO title' },
          description: { type: 'string', description: 'Change description' },
          affectedDocumentIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Document IDs affected by this change',
          },
          priority: {
            type: 'string',
            enum: ['Low', 'Medium', 'High', 'Critical'],
            description: 'Priority level (default Medium)',
          },
          createdBy: { type: 'string', description: 'Creator user ID' },
        },
        required: ['title', 'description', 'affectedDocumentIds'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        return ecoWorkflow.createECO(
          input.title as string,
          input.description as string,
          input.affectedDocumentIds as string[],
          {
            priority: input.priority as ECOPriority | undefined,
            createdBy: input.createdBy as string | undefined,
          },
        );
      },
    },
    {
      name: 'eco.submit',
      description: 'Submit an ECO for review with designated reviewers',
      inputSchema: {
        type: 'object',
        properties: {
          ecoId: { type: 'string', description: 'ECO ID to submit' },
          reviewerIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Reviewer user IDs',
          },
        },
        required: ['ecoId', 'reviewerIds'],
      },
      requiresDKD: false,
      requiredRole: ['Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        return ecoWorkflow.submit(
          input.ecoId as string,
          input.reviewerIds as string[],
        );
      },
    },
    {
      name: 'eco.approve',
      description: 'Approve an ECO as a reviewer',
      inputSchema: {
        type: 'object',
        properties: {
          ecoId: { type: 'string', description: 'ECO ID' },
          reviewerId: { type: 'string', description: 'Reviewer user ID' },
          comment: { type: 'string', description: 'Approval comment' },
        },
        required: ['ecoId', 'reviewerId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        return ecoWorkflow.approve(
          input.ecoId as string,
          input.reviewerId as string,
          (input.comment as string) || '',
        );
      },
    },
    {
      name: 'eco.reject',
      description: 'Reject an ECO as a reviewer',
      inputSchema: {
        type: 'object',
        properties: {
          ecoId: { type: 'string', description: 'ECO ID' },
          reviewerId: { type: 'string', description: 'Reviewer user ID' },
          comment: { type: 'string', description: 'Rejection reason' },
        },
        required: ['ecoId', 'reviewerId'],
      },
      requiresDKD: false,
      requiredRole: ['Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        return ecoWorkflow.reject(
          input.ecoId as string,
          input.reviewerId as string,
          (input.comment as string) || '',
        );
      },
    },
    {
      name: 'eco.impact',
      description: 'Analyse the impact of an ECO — list all affected and dependent documents',
      inputSchema: {
        type: 'object',
        properties: {
          ecoId: { type: 'string', description: 'ECO ID to analyse' },
        },
        required: ['ecoId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        const eco = ecoWorkflow.getECO(input.ecoId as string);
        if (!eco) throw new Error(`No ECO with id ${input.ecoId}`);
        return ecoWorkflow.analyseImpact(eco.affectedDocumentIds);
      },
    },
    {
      name: 'eco.can_release',
      description: 'Check if a revision can be released (not blocked by pending ECOs)',
      inputSchema: {
        type: 'object',
        properties: {
          revisionId: { type: 'string', description: 'Revision ID to check' },
        },
        required: ['revisionId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        return ecoWorkflow.canRelease(input.revisionId as string);
      },
    },
    {
      name: 'eco.list',
      description: 'List all ECOs, optionally filtered by status',
      inputSchema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['Draft', 'InReview', 'Approved', 'Released', 'Closed', 'Rejected'],
            description: 'Filter by status',
          },
        },
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'eco-workflow',
      version: '0.1.0',
      handler: async (input) => {
        return ecoWorkflow.listECOs(input.status as ECOStatus | undefined);
      },
    },
  ];
}
