/**
 * Comprehension Engine Types — Doc 01 §7.2, §7.3
 *
 * Outputs of the 5-pass DKD pipeline.
 */

export interface BoundingBox {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
}

/** Pass 1: Geometry topology census */
export interface GeometryScanReport {
  shapeHandle: string;
  faceCount: number;
  edgeCount: number;
  vertexCount: number;
  solidCount: number;
  shellCount: number;
  volume: number;
  surfaceArea: number;
  envelope: BoundingBox;
  /** Face type histogram: plane / cylinder / sphere / cone / torus / bspline */
  faceTypes: Record<string, number>;
}

/** Pass 2: Multi-view rendering output */
export interface MultiViewRender {
  shapeHandle: string;
  /** Eight standard views: front, back, left, right, top, bottom, iso1, iso2 */
  views: Array<{
    name: string;
    imageBase64: string;
    width: number;
    height: number;
  }>;
}

/** Pass 3: AI-inferred semantic intent */
export interface DesignIntentModel {
  inferredPurpose: string;
  inferredFeatures: Array<{
    label: string;        // e.g. "mounting boss", "cooling fin"
    confidence: number;   // 0-1
    faceIds: number[];
  }>;
  inferredMaterial: string | null;
  symmetry: 'none' | 'mirror' | 'rotational' | 'multi';
}

/** Pass 4: Adjacency / dependency map */
export interface DependencyEdge {
  from: number;        // face id or feature id
  to: number;
  kind: 'adjacent' | 'tangent' | 'parent' | 'child';
}

export interface DependencyGraph {
  nodes: number[];
  edges: DependencyEdge[];
}

/** Pass 5: Final DKD per Doc 01 §7.3 */
export interface FeatureSummary {
  id: string;
  label: string;
  type: string;
  faceIds: number[];
}

export interface CriticalZone {
  id: string;
  reason: string;
  faceIds: number[];
}

export interface UnknownItem {
  question: string;
  context: string;
}

export interface DesignKnowledgeDocument {
  documentId: string;
  generatedAt: string; // ISO8601
  identity: {
    inferredPurpose: string;
    sourceFormat: string;
    parametricFidelity: 'full' | 'partial' | 'dumb';
    materialInferred: string | null;
    envelopeMm: BoundingBox;
  };
  featureInventory: FeatureSummary[];
  dependencyGraph: DependencyEdge[];
  criticalZones: CriticalZone[];
  unknowns: UnknownItem[];
  confidenceScores: {
    geometryUnderstood: number;
    intentRecovered: number;
    overallConfidence: number;
  };
  claudeStatement: string;
}

export type ComprehensionStatus =
  | 'idle'
  | 'scanning'
  | 'rendering'
  | 'inferring'
  | 'mapping'
  | 'synthesizing'
  | 'completed'
  | 'failed';

export interface ComprehensionJob {
  documentId: string;
  shapeHandle: string;
  sourceFormat: string;
  status: ComprehensionStatus;
  startedAt: string;
  completedAt?: string;
  error?: string;
  scanReport?: GeometryScanReport;
  multiView?: MultiViewRender;
  intent?: DesignIntentModel;
  dependencies?: DependencyGraph;
  dkd?: DesignKnowledgeDocument;
}
