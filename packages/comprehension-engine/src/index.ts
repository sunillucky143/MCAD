export {
  ComprehensionEngine,
  createHttpGeometryScanner,
  createHttpMultiViewRenderer,
  createClaudeIntentInferer,
  createHttpDependencyMapper,
} from './ComprehensionEngine';
export type {
  GeometryScanner,
  MultiViewRenderer,
  IntentInferer,
  IntentInfererInput,
  ClaudeIntentInfererOptions,
  DependencyMapper,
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
