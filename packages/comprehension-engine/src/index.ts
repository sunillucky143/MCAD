export {
  ComprehensionEngine,
  createHttpGeometryScanner,
  createHttpMultiViewRenderer,
  createClaudeIntentInferer,
  createHttpDependencyMapper,
  createClaudeDKDSynthesizer,
} from './ComprehensionEngine';
export type {
  GeometryScanner,
  MultiViewRenderer,
  IntentInferer,
  IntentInfererInput,
  ClaudeIntentInfererOptions,
  DependencyMapper,
  DKDSynthesizer,
  DKDSynthesizerInput,
  ClaudeDKDSynthesizerOptions,
} from './ComprehensionEngine';
export type {
  BoundingBox,
  GeometryScanReport,
  MultiViewRender,
  DesignIntentModel,
  DependencyEdge,
  DependencyGraph,
  FeatureSummary,
  CriticalZone,
  UnknownItem,
  DesignKnowledgeDocument,
  ComprehensionStatus,
  ComprehensionJob,
} from './types';
