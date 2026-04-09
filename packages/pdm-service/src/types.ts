/**
 * PDM Service Types — Doc 02 §10.2, Doc 03 §2.5
 */

export type RevisionStatus = 'WIP' | 'InReview' | 'Released' | 'Obsolete';

export interface RevisionRecord {
  id: string;
  documentId: string;
  revisionLabel: string;
  commitSha: string;
  authorId: string;
  authorType: 'human' | 'ai';
  changeDescription: string;
  status: RevisionStatus;
  approverIds: string[];
  releasedAt: string | null;
  ecoId: string | null;
  dkdSnapshotId: string;
  createdAt: string;
  snapshot: Record<string, unknown>;  // serialized document state
}

export interface DiffEntry {
  featureId: string;
  type: 'added' | 'removed' | 'modified';
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface DiffReport {
  documentId: string;
  revA: string;
  revB: string;
  changes: DiffEntry[];
}
