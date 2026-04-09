/**
 * PDM Service — Doc 02 §10
 *
 * Product Data Management: revision commit, history, diff, checkout.
 * In-memory store for now; PostgreSQL integration in infrastructure phase.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type { RevisionRecord, RevisionStatus, DiffEntry, DiffReport } from './types';
import { createHash, randomUUID } from 'crypto';

let revCounter = 0;

export class PDMService implements IModule {
  readonly id = 'pdm-service';
  readonly version = '0.1.0';
  readonly dependencies = ['feature-dag'];

  // documentId -> RevisionRecord[]
  private revisions = new Map<string, RevisionRecord[]>();

  async initialize(_config: ModuleConfig): Promise<void> {
    this.revisions.clear();
    revCounter = 0;
  }

  async health(): Promise<HealthStatus> {
    let totalRevs = 0;
    for (const revs of this.revisions.values()) {
      totalRevs += revs.length;
    }
    return {
      status: 'healthy',
      message: `${this.revisions.size} documents, ${totalRevs} revisions`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.revisions.clear();
  }

  // --- Commit (Doc 03 §2.5: pdm.commit) ---

  commit(
    documentId: string,
    description: string,
    snapshot: Record<string, unknown>,
    options: {
      revisionLabel?: string;
      authorId?: string;
      authorType?: 'human' | 'ai';
      dkdSnapshotId?: string;
    } = {},
  ): RevisionRecord {
    revCounter++;
    const revs = this.revisions.get(documentId) ?? [];

    // Generate commit SHA from snapshot content
    const content = JSON.stringify(snapshot);
    const commitSha = createHash('sha256').update(content + Date.now()).digest('hex').slice(0, 40);

    const label = options.revisionLabel ?? `Rev ${String.fromCharCode(64 + revCounter)}`;

    const record: RevisionRecord = {
      id: randomUUID(),
      documentId,
      revisionLabel: label,
      commitSha,
      authorId: options.authorId ?? 'system',
      authorType: options.authorType ?? 'human',
      changeDescription: description,
      status: 'WIP',
      approverIds: [],
      releasedAt: null,
      ecoId: null,
      dkdSnapshotId: options.dkdSnapshotId ?? '',
      createdAt: new Date().toISOString(),
      snapshot: structuredClone(snapshot),
    };

    revs.push(record);
    this.revisions.set(documentId, revs);
    return record;
  }

  // --- History (Doc 03 §2.5: pdm.get_history) ---

  getHistory(documentId: string, limit?: number): RevisionRecord[] {
    const revs = this.revisions.get(documentId) ?? [];
    // Most recent first
    const sorted = [...revs].reverse();
    return limit ? sorted.slice(0, limit) : sorted;
  }

  // --- Diff (Doc 03 §2.5: pdm.diff) ---

  diff(documentId: string, revAId: string, revBId: string): DiffReport {
    const revs = this.revisions.get(documentId);
    if (!revs) {
      throw new Error(`Document '${documentId}' not found`);
    }

    const revA = revs.find(r => r.id === revAId);
    const revB = revs.find(r => r.id === revBId);
    if (!revA) throw new Error(`Revision '${revAId}' not found`);
    if (!revB) throw new Error(`Revision '${revBId}' not found`);

    const changes: DiffEntry[] = [];
    const snapA = (revA.snapshot.features ?? {}) as Record<string, Record<string, unknown>>;
    const snapB = (revB.snapshot.features ?? {}) as Record<string, Record<string, unknown>>;

    // Features in B but not in A → added
    for (const [id, feature] of Object.entries(snapB)) {
      if (!(id in snapA)) {
        changes.push({ featureId: id, type: 'added', after: feature });
      }
    }

    // Features in A but not in B → removed
    for (const [id, feature] of Object.entries(snapA)) {
      if (!(id in snapB)) {
        changes.push({ featureId: id, type: 'removed', before: feature });
      }
    }

    // Features in both → check for modifications
    for (const [id, featureB] of Object.entries(snapB)) {
      if (id in snapA) {
        const featureA = snapA[id];
        if (JSON.stringify(featureA) !== JSON.stringify(featureB)) {
          changes.push({ featureId: id, type: 'modified', before: featureA, after: featureB });
        }
      }
    }

    return { documentId, revA: revAId, revB: revBId, changes };
  }

  // --- Checkout (Doc 03 §2.5: pdm.checkout) ---

  checkout(documentId: string, revisionId: string): Record<string, unknown> {
    const revs = this.revisions.get(documentId);
    if (!revs) {
      throw new Error(`Document '${documentId}' not found`);
    }

    const rev = revs.find(r => r.id === revisionId);
    if (!rev) {
      throw new Error(`Revision '${revisionId}' not found`);
    }

    return structuredClone(rev.snapshot);
  }

  // --- Status management ---

  setStatus(documentId: string, revisionId: string, status: RevisionStatus): void {
    const revs = this.revisions.get(documentId);
    if (!revs) throw new Error(`Document '${documentId}' not found`);
    const rev = revs.find(r => r.id === revisionId);
    if (!rev) throw new Error(`Revision '${revisionId}' not found`);
    rev.status = status;
    if (status === 'Released') {
      rev.releasedAt = new Date().toISOString();
    }
  }

  revisionCount(documentId: string): number {
    return (this.revisions.get(documentId) ?? []).length;
  }

  documentCount(): number {
    return this.revisions.size;
  }
}
