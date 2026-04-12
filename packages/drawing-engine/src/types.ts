/**
 * Drawing Engine Types — Doc 01 §4
 *
 * 2D drawing views, dimension annotations, and sheet layout types.
 */

/** Standard orthographic view directions. */
export type ViewDirection = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'iso';

/** A 2D point in sheet space (mm from sheet origin). */
export interface Point2D {
  x: number;
  y: number;
}

/** A 2D line segment in a projected view. */
export interface DrawingLine {
  start: Point2D;
  end: Point2D;
  /** visible = solid, hidden = dashed, outline = border */
  lineType: 'visible' | 'hidden' | 'outline';
}

/** A single projected view on the drawing sheet. */
export interface DrawingView {
  id: string;
  shapeHandle: string;
  direction: ViewDirection;
  /** Position of the view center on the sheet (mm). */
  position: Point2D;
  /** Uniform scale factor (e.g. 1.0 = 1:1, 0.5 = 1:2). */
  scale: number;
  /** Projected 2D lines from OCCT HLR. */
  lines: DrawingLine[];
  /** Bounding box of the projected lines (sheet-space mm). */
  bounds: { width: number; height: number };
}

/** Dimension annotation types. */
export type DimensionType = 'linear' | 'angular' | 'radius' | 'diameter';

/** A dimension annotation on a drawing view. */
export interface DimensionAnnotation {
  id: string;
  viewId: string;
  type: DimensionType;
  /** Measured value. */
  value: number;
  /** Display text (e.g. "20.00", "R5.0", "45°"). */
  displayText: string;
  /** Endpoints / reference points in sheet space. */
  points: Point2D[];
  /** Offset distance for the dimension line from the geometry. */
  offset: number;
}

/** Standard sheet sizes. */
export type SheetSize = 'A4' | 'A3' | 'A2' | 'A1' | 'A0' | 'Letter' | 'Tabloid';

/** Sheet dimensions in mm. */
export const SHEET_SIZES: Record<SheetSize, { width: number; height: number }> = {
  A4: { width: 297, height: 210 },
  A3: { width: 420, height: 297 },
  A2: { width: 594, height: 420 },
  A1: { width: 841, height: 594 },
  A0: { width: 1189, height: 841 },
  Letter: { width: 279.4, height: 215.9 },
  Tabloid: { width: 431.8, height: 279.4 },
};

/** Title block content. */
export interface TitleBlock {
  title: string;
  partNumber?: string;
  revision?: string;
  drawnBy?: string;
  date?: string;
  scale?: string;
  material?: string;
  company?: string;
}

/** A complete drawing sheet. */
export interface DrawingSheet {
  id: string;
  documentId: string;
  size: SheetSize;
  /** Sheet dimensions in mm. */
  width: number;
  height: number;
  titleBlock: TitleBlock;
  views: DrawingView[];
  dimensions: DimensionAnnotation[];
  createdAt: string;
}
