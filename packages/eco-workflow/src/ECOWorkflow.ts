/**
 * ECO Workflow Service — Doc 01 §6.5, Doc 02 §10
 *
 * Engineering Change Order lifecycle management: create ECOs,
 * route for approval, gate revisions, and analyse change impact.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  ECO,
  ECOStatus,
  ECOPriority,
  ApprovalRecord,
  ImpactItem,
} from './types';
import { ECO_TRANSITIONS } from './types';

let nextId = 1;
function genId(): string {
  return `eco-${nextId++}`;
}

export class ECOWorkflow implements IModule {
  readonly id = 'eco-workflow';
  readonly version = '0.1.0';
  readonly dependencies = ['pdm-service'];

  private ecos = new Map<string, ECO>();
  /** documentId → ECO IDs that affect it. */
  private docIndex = new Map<string, Set<string>>();
  /** documentId → Set<dependentDocumentId> for impact analysis. */
  private dependencyGraph = new Map<string, Set<string>>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.ecos.clear();
    this.docIndex.clear();
    this.dependencyGraph.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.ecos.size} ECOs`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.ecos.clear();
    this.docIndex.clear();
    this.dependencyGraph.clear();
  }

  // --- Dependency Graph (for impact analysis) ---

  /** Register that `dependentId` depends on `documentId`. */
  registerDependency(documentId: string, dependentId: string): void {
    let deps = this.dependencyGraph.get(documentId);
    if (!deps) {
      deps = new Set();
      this.dependencyGraph.set(documentId, deps);
    }
    deps.add(dependentId);
  }

  /** Get all registered dependencies. */
  getDependencies(documentId: string): string[] {
    return Array.from(this.dependencyGraph.get(documentId) ?? []);
  }

  // --- ECO Lifecycle ---

  /** Create a new ECO in Draft status. */
  createECO(
    title: string,
    description: string,
    affectedDocumentIds: string[],
    options: {
      createdBy?: string;
      priority?: ECOPriority;
    } = {},
  ): ECO {
    if (!title.trim()) throw new Error('ECO title is required');
    if (affectedDocumentIds.length === 0) {
      throw new Error('At least one affected document is required');
    }

    const now = new Date().toISOString();
    const eco: ECO = {
      id: genId(),
      title,
      description,
      status: 'Draft',
      priority: options.priority ?? 'Medium',
      createdBy: options.createdBy ?? 'system',
      createdAt: now,
      updatedAt: now,
      affectedDocumentIds: [...affectedDocumentIds],
      approvals: [],
      impactItems: [],
      linkedRevisionIds: [],
    };

    this.ecos.set(eco.id, eco);

    // Index by affected documents
    for (const docId of affectedDocumentIds) {
      let set = this.docIndex.get(docId);
      if (!set) {
        set = new Set();
        this.docIndex.set(docId, set);
      }
      set.add(eco.id);
    }

    return eco;
  }

  /** Get an ECO by ID. */
  getECO(ecoId: string): ECO | undefined {
    return this.ecos.get(ecoId);
  }

  /** List all ECOs, optionally filtered by status. */
  listECOs(status?: ECOStatus): ECO[] {
    const all = Array.from(this.ecos.values());
    return status ? all.filter((e) => e.status === status) : all;
  }

  /** Get ECOs that affect a given document. */
  getECOsForDocument(documentId: string): ECO[] {
    const ids = this.docIndex.get(documentId);
    if (!ids) return [];
    return Array.from(ids)
      .map((id) => this.ecos.get(id)!)
      .filter(Boolean);
  }

  // --- Submit for Review ---

  /** Submit an ECO for review with designated reviewers. */
  submit(ecoId: string, reviewerIds: string[]): ECO {
    const eco = this.requireECO(ecoId);
    this.assertTransition(eco, 'InReview');

    if (reviewerIds.length === 0) {
      throw new Error('At least one reviewer is required');
    }

    eco.approvals = reviewerIds.map((rid) => ({
      reviewerId: rid,
      decision: 'pending',
      comment: '',
      decidedAt: null,
    }));

    // Auto-populate impact analysis on submit
    eco.impactItems = this.analyseImpact(eco.affectedDocumentIds);

    eco.status = 'InReview';
    eco.updatedAt = new Date().toISOString();
    return eco;
  }

  // --- Approval Routing ---

  /** Record an individual reviewer's approval. */
  approve(ecoId: string, reviewerId: string, comment: string = ''): ECO {
    const eco = this.requireECO(ecoId);
    if (eco.status !== 'InReview') {
      throw new Error(`ECO ${ecoId} is not InReview (current: ${eco.status})`);
    }

    const record = this.requireApproval(eco, reviewerId);
    record.decision = 'approved';
    record.comment = comment;
    record.decidedAt = new Date().toISOString();

    // Auto-advance to Approved if all reviewers approved
    if (eco.approvals.every((a) => a.decision === 'approved')) {
      eco.status = 'Approved';
    }

    eco.updatedAt = new Date().toISOString();
    return eco;
  }

  /** Record an individual reviewer's rejection. */
  reject(ecoId: string, reviewerId: string, comment: string = ''): ECO {
    const eco = this.requireECO(ecoId);
    if (eco.status !== 'InReview') {
      throw new Error(`ECO ${ecoId} is not InReview (current: ${eco.status})`);
    }

    const record = this.requireApproval(eco, reviewerId);
    record.decision = 'rejected';
    record.comment = comment;
    record.decidedAt = new Date().toISOString();

    // Any rejection transitions the ECO to Rejected
    eco.status = 'Rejected';
    eco.updatedAt = new Date().toISOString();
    return eco;
  }

  // --- State Transitions ---

  /** Manually transition ECO to a new status (for release, close, revert to draft). */
  transition(ecoId: string, newStatus: ECOStatus, reason?: string): ECO {
    const eco = this.requireECO(ecoId);
    this.assertTransition(eco, newStatus);

    eco.status = newStatus;
    eco.updatedAt = new Date().toISOString();

    if (newStatus === 'Closed' && reason) {
      eco.closureReason = reason;
    }

    // Reset approvals when reverting to Draft
    if (newStatus === 'Draft') {
      eco.approvals = [];
    }

    return eco;
  }

  // --- Revision Gating ---

  /** Link a revision ID to this ECO (the revision is gated by the ECO). */
  linkRevision(ecoId: string, revisionId: string): void {
    const eco = this.requireECO(ecoId);
    if (!eco.linkedRevisionIds.includes(revisionId)) {
      eco.linkedRevisionIds.push(revisionId);
    }
  }

  /**
   * Check if a revision can be released.
   * A gated revision can only be released if its linked ECO is Approved or Released.
   */
  canRelease(revisionId: string): { allowed: boolean; blockedBy: string[] } {
    const blockedBy: string[] = [];

    for (const eco of this.ecos.values()) {
      if (eco.linkedRevisionIds.includes(revisionId)) {
        if (eco.status !== 'Approved' && eco.status !== 'Released') {
          blockedBy.push(eco.id);
        }
      }
    }

    return { allowed: blockedBy.length === 0, blockedBy };
  }

  // --- Impact Analysis ---

  /** Analyse impact of changes to a set of documents. */
  analyseImpact(documentIds: string[]): ImpactItem[] {
    const items: ImpactItem[] = [];
    const visited = new Set<string>();

    for (const docId of documentIds) {
      // Direct impact
      if (!visited.has(docId)) {
        visited.add(docId);
        items.push({
          documentId: docId,
          name: docId,
          relationship: 'direct',
          description: 'Directly modified by this ECO',
        });
      }

      // Dependent documents (from dependency graph)
      const deps = this.dependencyGraph.get(docId);
      if (deps) {
        for (const depId of deps) {
          if (!visited.has(depId)) {
            visited.add(depId);
            items.push({
              documentId: depId,
              name: depId,
              relationship: 'dependent',
              description: `Depends on ${docId}`,
            });
          }
        }
      }
    }

    return items;
  }

  // --- Helpers ---

  private requireECO(ecoId: string): ECO {
    const eco = this.ecos.get(ecoId);
    if (!eco) throw new Error(`No ECO with id ${ecoId}`);
    return eco;
  }

  private requireApproval(eco: ECO, reviewerId: string): ApprovalRecord {
    const record = eco.approvals.find((a) => a.reviewerId === reviewerId);
    if (!record) {
      throw new Error(`Reviewer ${reviewerId} is not assigned to ECO ${eco.id}`);
    }
    return record;
  }

  private assertTransition(eco: ECO, newStatus: ECOStatus): void {
    const allowed = ECO_TRANSITIONS[eco.status];
    if (!allowed.includes(newStatus)) {
      throw new Error(
        `Cannot transition ECO from ${eco.status} to ${newStatus}. Allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
  }
}
