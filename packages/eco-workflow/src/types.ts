/**
 * ECO Workflow Types — Doc 01 §6.5, Doc 02 §10
 *
 * Engineering Change Order lifecycle, approval routing,
 * revision gating, and impact analysis.
 */

/** ECO lifecycle states. */
export type ECOStatus = 'Draft' | 'InReview' | 'Approved' | 'Released' | 'Closed' | 'Rejected';

/** Priority levels for ECOs. */
export type ECOPriority = 'Low' | 'Medium' | 'High' | 'Critical';

/** Individual reviewer approval record. */
export interface ApprovalRecord {
  reviewerId: string;
  decision: 'pending' | 'approved' | 'rejected';
  comment: string;
  decidedAt: string | null;
}

/** An affected document/assembly in the change impact. */
export interface ImpactItem {
  documentId: string;
  name: string;
  relationship: 'direct' | 'dependent' | 'assembly_parent' | 'assembly_child';
  description: string;
}

/** Engineering Change Order. */
export interface ECO {
  id: string;
  title: string;
  description: string;
  status: ECOStatus;
  priority: ECOPriority;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Document IDs that this ECO modifies. */
  affectedDocumentIds: string[];
  /** Approval routing — one record per reviewer. */
  approvals: ApprovalRecord[];
  /** Impact analysis results (populated on submit). */
  impactItems: ImpactItem[];
  /** Linked revision IDs that are gated by this ECO. */
  linkedRevisionIds: string[];
  /** Reason for rejection or closure. */
  closureReason?: string;
}

/** Valid state transitions. */
export const ECO_TRANSITIONS: Record<ECOStatus, ECOStatus[]> = {
  Draft: ['InReview', 'Closed'],
  InReview: ['Approved', 'Rejected', 'Draft'],
  Approved: ['Released', 'Draft'],
  Released: ['Closed'],
  Rejected: ['Draft', 'Closed'],
  Closed: [],
};
