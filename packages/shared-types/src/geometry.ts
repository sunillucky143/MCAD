/**
 * Geometry types — Doc 01 Section 5.1, Doc 02 Section 2.2
 */

export type ShapeHandle = string;
export type SketchHandle = string;
export type EdgeId = string;
export type FaceId = string;
export type EntityId = string;
export type EdgeHandle = string;
export type FaceHandle = string;

export type BoolOp = 'union' | 'subtract' | 'intersect';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BoundingBox {
  min: Vec3;
  max: Vec3;
}

export interface MassProperties {
  volume: number;
  surfaceArea: number;
  centerOfGravity: Vec3;
  mass?: number;
}

export interface FaceDescriptor {
  id: FaceId;
  type: 'planar' | 'cylindrical' | 'conical' | 'spherical' | 'toroidal' | 'other';
  area: number;
}

export interface EdgeDescriptor {
  id: EdgeId;
  type: 'line' | 'circle' | 'arc' | 'ellipse' | 'spline' | 'other';
  length: number;
}

export interface Axis {
  origin: Vec3;
  direction: Vec3;
}

export interface MaterialDef {
  color: [number, number, number];
  metalness: number;
  roughness: number;
  opacity: number;
}
