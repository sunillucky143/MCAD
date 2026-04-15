import { ECOWorkflow } from '../src/ECOWorkflow';

describe('ECOWorkflow — M2.5', () => {
  let wf: ECOWorkflow;

  beforeEach(async () => {
    wf = new ECOWorkflow();
    await wf.initialize({});
  });

  afterEach(async () => {
    await wf.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(wf.id).toBe('eco-workflow');
    expect(wf.version).toBe('0.1.0');
    expect(wf.dependencies).toContain('pdm-service');
  });

  it('reports healthy after init', async () => {
    const h = await wf.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 ECOs');
  });

  // --- ECO Creation ---

  it('creates an ECO in Draft status', () => {
    const eco = wf.createECO('Add bracket', 'New bracket for housing', ['doc-1']);
    expect(eco.id).toBeDefined();
    expect(eco.title).toBe('Add bracket');
    expect(eco.status).toBe('Draft');
    expect(eco.priority).toBe('Medium');
    expect(eco.affectedDocumentIds).toEqual(['doc-1']);
    expect(eco.approvals).toHaveLength(0);
  });

  it('creates ECO with custom priority', () => {
    const eco = wf.createECO('Fix safety issue', 'Critical fix', ['doc-1'], {
      priority: 'Critical',
      createdBy: 'user-1',
    });
    expect(eco.priority).toBe('Critical');
    expect(eco.createdBy).toBe('user-1');
  });

  it('rejects empty title', () => {
    expect(() => wf.createECO('', 'desc', ['doc-1'])).toThrow(/title/);
  });

  it('rejects empty affected documents', () => {
    expect(() => wf.createECO('Title', 'desc', [])).toThrow(/affected document/);
  });

  it('lists and retrieves ECOs', () => {
    const eco1 = wf.createECO('ECO 1', 'desc', ['doc-1']);
    const eco2 = wf.createECO('ECO 2', 'desc', ['doc-2']);
    expect(wf.listECOs()).toHaveLength(2);
    expect(wf.getECO(eco1.id)?.title).toBe('ECO 1');
    expect(wf.listECOs('Draft')).toHaveLength(2);
  });

  it('finds ECOs by document', () => {
    wf.createECO('ECO 1', 'desc', ['doc-1', 'doc-2']);
    wf.createECO('ECO 2', 'desc', ['doc-2']);
    expect(wf.getECOsForDocument('doc-1')).toHaveLength(1);
    expect(wf.getECOsForDocument('doc-2')).toHaveLength(2);
    expect(wf.getECOsForDocument('doc-3')).toHaveLength(0);
  });

  // --- Submit for Review ---

  it('submits ECO for review with reviewers', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    const submitted = wf.submit(eco.id, ['reviewer-1', 'reviewer-2']);
    expect(submitted.status).toBe('InReview');
    expect(submitted.approvals).toHaveLength(2);
    expect(submitted.approvals[0].decision).toBe('pending');
    expect(submitted.approvals[1].reviewerId).toBe('reviewer-2');
  });

  it('rejects submit with no reviewers', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    expect(() => wf.submit(eco.id, [])).toThrow(/reviewer/);
  });

  it('populates impact analysis on submit', () => {
    wf.registerDependency('doc-1', 'doc-2');
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    const submitted = wf.submit(eco.id, ['reviewer-1']);
    expect(submitted.impactItems).toHaveLength(2);
    expect(submitted.impactItems[0].relationship).toBe('direct');
    expect(submitted.impactItems[1].relationship).toBe('dependent');
    expect(submitted.impactItems[1].documentId).toBe('doc-2');
  });

  // --- Approval Routing ---

  it('records individual approvals', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1', 'rev-2']);

    wf.approve(eco.id, 'rev-1', 'Looks good');
    expect(eco.status).toBe('InReview'); // Still waiting for rev-2
    expect(eco.approvals[0].decision).toBe('approved');
    expect(eco.approvals[0].comment).toBe('Looks good');

    wf.approve(eco.id, 'rev-2');
    expect(eco.status).toBe('Approved'); // All approved → auto-advance
  });

  it('single approval auto-advances to Approved', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1']);
    wf.approve(eco.id, 'rev-1');
    expect(eco.status).toBe('Approved');
  });

  it('rejection transitions to Rejected', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1', 'rev-2']);
    wf.reject(eco.id, 'rev-1', 'Design flaw');
    expect(eco.status).toBe('Rejected');
    expect(eco.approvals[0].decision).toBe('rejected');
    expect(eco.approvals[0].comment).toBe('Design flaw');
  });

  it('rejects approval from unknown reviewer', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1']);
    expect(() => wf.approve(eco.id, 'unknown')).toThrow(/not assigned/);
  });

  it('rejects approval when not InReview', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    expect(() => wf.approve(eco.id, 'rev-1')).toThrow(/not InReview/);
  });

  // --- State Transitions ---

  it('transitions Approved → Released', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1']);
    wf.approve(eco.id, 'rev-1');
    expect(eco.status).toBe('Approved');
    wf.transition(eco.id, 'Released');
    expect(eco.status).toBe('Released');
  });

  it('transitions Released → Closed with reason', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1']);
    wf.approve(eco.id, 'rev-1');
    wf.transition(eco.id, 'Released');
    wf.transition(eco.id, 'Closed', 'Change complete');
    expect(eco.status).toBe('Closed');
    expect(eco.closureReason).toBe('Change complete');
  });

  it('transitions Rejected → Draft resets approvals', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.submit(eco.id, ['rev-1']);
    wf.reject(eco.id, 'rev-1', 'Nope');
    wf.transition(eco.id, 'Draft');
    expect(eco.status).toBe('Draft');
    expect(eco.approvals).toHaveLength(0);
  });

  it('rejects invalid transitions', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    expect(() => wf.transition(eco.id, 'Approved')).toThrow(/Cannot transition/);
    expect(() => wf.transition(eco.id, 'Released')).toThrow(/Cannot transition/);
  });

  it('cannot transition Closed ECO', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.transition(eco.id, 'Closed');
    expect(() => wf.transition(eco.id, 'Draft')).toThrow(/Cannot transition/);
  });

  // --- Revision Gating ---

  it('gates revision release on ECO approval', () => {
    const eco = wf.createECO('Change', 'desc', ['doc-1']);
    wf.linkRevision(eco.id, 'rev-abc');

    // Draft ECO blocks release
    let result = wf.canRelease('rev-abc');
    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toContain(eco.id);

    // Approve the ECO
    wf.submit(eco.id, ['reviewer-1']);
    wf.approve(eco.id, 'reviewer-1');

    // Now release is allowed
    result = wf.canRelease('rev-abc');
    expect(result.allowed).toBe(true);
    expect(result.blockedBy).toHaveLength(0);
  });

  it('ungated revision is always releasable', () => {
    const result = wf.canRelease('unlinked-rev');
    expect(result.allowed).toBe(true);
  });

  it('multiple ECOs can block a revision', () => {
    const eco1 = wf.createECO('Change 1', 'desc', ['doc-1']);
    const eco2 = wf.createECO('Change 2', 'desc', ['doc-1']);
    wf.linkRevision(eco1.id, 'rev-x');
    wf.linkRevision(eco2.id, 'rev-x');

    const result = wf.canRelease('rev-x');
    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toHaveLength(2);
  });

  // --- Impact Analysis ---

  it('analyses direct and dependent impacts', () => {
    wf.registerDependency('doc-1', 'doc-3');
    wf.registerDependency('doc-2', 'doc-4');

    const impact = wf.analyseImpact(['doc-1', 'doc-2']);
    expect(impact).toHaveLength(4); // doc-1 (direct), doc-3 (dep), doc-2 (direct), doc-4 (dep)

    const direct = impact.filter((i) => i.relationship === 'direct');
    expect(direct).toHaveLength(2);

    const dependent = impact.filter((i) => i.relationship === 'dependent');
    expect(dependent).toHaveLength(2);
  });

  it('deduplicates impact items', () => {
    wf.registerDependency('doc-1', 'doc-2');
    wf.registerDependency('doc-3', 'doc-2');

    // doc-2 appears as dependent of both doc-1 and doc-3, should be listed once
    const impact = wf.analyseImpact(['doc-1', 'doc-3']);
    const doc2Items = impact.filter((i) => i.documentId === 'doc-2');
    expect(doc2Items).toHaveLength(1);
  });

  it('returns dependencies', () => {
    wf.registerDependency('doc-1', 'doc-2');
    wf.registerDependency('doc-1', 'doc-3');
    expect(wf.getDependencies('doc-1')).toEqual(expect.arrayContaining(['doc-2', 'doc-3']));
    expect(wf.getDependencies('unknown')).toEqual([]);
  });

  // --- Shutdown ---

  it('clears ECOs on shutdown', async () => {
    wf.createECO('Test', 'desc', ['doc-1']);
    expect(wf.listECOs()).toHaveLength(1);
    await wf.shutdown();
    expect(wf.listECOs()).toHaveLength(0);
  });
});
