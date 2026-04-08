/**
 * Event Bus types — Doc 01 Section 4.3
 */

import { FeatureNode, RebuildResult } from './document';
import { ShapeHandle } from './geometry';

export interface MeshData {
  shapeId: string;
  vertices: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

export interface EventMap {
  'feature.added': { node: FeatureNode };
  'feature.modified': { featureId: string; params: Record<string, unknown> };
  'geometry.rebuilt': { affectedShapeIds: ShapeHandle[]; result: RebuildResult };
  'mesh.ready': { meshData: MeshData };
  'sim.completed': { jobId: string; resultUrl: string };
  'assembly.rebuilt': { componentIds: string[] };
  'dkd.completed': { documentId: string; confidence: number };
  'pdm.committed': { revisionId: string; label: string; author: string };
  'mcp.tool_called': { toolName: string; callerType: 'human' | 'ai'; summary: string };
  'import.geometry_ready': { documentId: string; shapeIds: ShapeHandle[] };
}

export type EventName = keyof EventMap;

export type EventHandler<T extends EventName> = (payload: EventMap[T]) => void;

export interface IEventBus {
  publish<T extends EventName>(event: T, payload: EventMap[T]): void;
  subscribe<T extends EventName>(event: T, handler: EventHandler<T>): void;
  unsubscribe<T extends EventName>(event: T, handler: EventHandler<T>): void;
}
