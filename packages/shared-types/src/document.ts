/**
 * Document Object Model — Doc 01 Section 5.1, 5.2
 * The single shared in-memory object that all modules read and write.
 */

import { BoundingBox, ShapeHandle } from './geometry';

export type FeatureType =
  | 'Extrude'
  | 'Revolve'
  | 'Fillet'
  | 'Chamfer'
  | 'Shell'
  | 'Sweep'
  | 'Loft'
  | 'Pattern'
  | 'Mirror'
  | 'Hole'
  | 'Boolean';

export type ParametricValue = number | string | boolean | number[];

export interface ChangeRecord {
  timestamp: string;
  author: 'human' | 'ai';
  description: string;
  previousParams: Record<string, ParametricValue>;
}

export interface FeatureNode {
  id: string;
  type: FeatureType;
  params: Record<string, ParametricValue>;
  parentIds: string[];
  childIds: string[];
  suppressed: boolean;
  createdBy: 'human' | 'ai';
  createdAt: string;
  changeHistory: ChangeRecord[];
}

export interface RebuildResult {
  success: boolean;
  affectedFeatureIds: string[];
  errors: string[];
  durationMs: number;
}

export type WorkbenchId =
  | 'part'
  | 'assembly'
  | 'drawing'
  | 'sheetmetal'
  | 'weldments'
  | 'surfacing'
  | 'electrical'
  | 'piping'
  | 'cam';

export interface DocumentMetadata {
  name: string;
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  format: string;
}

export interface FeatureDAG {
  nodes: Map<string, FeatureNode>;
  rootIds: string[];
}

export interface GeometryCache {
  shapes: Map<string, ShapeHandle>;
}

export interface AssemblyTree {
  rootComponentId: string | null;
  components: Map<string, AssemblyComponent>;
}

export interface AssemblyComponent {
  id: string;
  documentId: string;
  position: [number, number, number];
  rotation: [number, number, number];
  children: string[];
}

export interface SketchBank {
  sketches: Map<string, unknown>;
}

export interface SimResult {
  jobId: string;
  type: string;
  resultUrl: string;
  completedAt: string;
}

export interface DesignKnowledgeDocument {
  documentId: string;
  generatedAt: string;
  identity: {
    inferredPurpose: string;
    sourceFormat: string;
    parametricFidelity: 'full' | 'partial' | 'dumb';
    materialInferred: string | null;
    envelopeMm: BoundingBox;
  };
  confidenceScores: {
    geometryUnderstood: number;
    intentRecovered: number;
    overallConfidence: number;
  };
  claudeStatement: string;
}

export interface CADDocument {
  id: string;
  metadata: DocumentMetadata;
  featureDAG: FeatureDAG;
  geometryCache: GeometryCache;
  assemblyTree: AssemblyTree;
  sketchBank: SketchBank;
  dkd: DesignKnowledgeDocument | null;
  simResults: Map<string, SimResult>;
  activeWorkbench: WorkbenchId;
  isDirty: boolean;
}
