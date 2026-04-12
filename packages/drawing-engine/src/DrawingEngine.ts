/**
 * Drawing Engine — Doc 01 §4, Doc 02 §8
 *
 * Manages 2D technical drawing sheets: view projection via OCCT HLR,
 * dimension annotations, and sheet layout with title blocks.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  DimensionAnnotation,
  DimensionType,
  DrawingLine,
  DrawingSheet,
  DrawingView,
  Point2D,
  SheetSize,
  TitleBlock,
  ViewDirection,
} from './types';
import { SHEET_SIZES } from './types';

/** Function that projects a 3D shape to 2D lines. Injectable for tests. */
export type ViewProjector = (
  shapeHandle: string,
  direction: ViewDirection,
  scale: number,
) => Promise<{ lines: DrawingLine[]; bounds: { width: number; height: number } }>;

const DEFAULT_GEOMETRY_API = 'http://127.0.0.1:9876';

/** Default projector that hits the Python geometry kernel HTTP API. */
export function createHttpViewProjector(
  baseUrl: string = DEFAULT_GEOMETRY_API,
): ViewProjector {
  return async (shapeHandle, direction, scale) => {
    const url = `${baseUrl}/geometry/${shapeHandle}/project-2d?direction=${direction}&scale=${scale}`;
    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(`View projection failed: ${(err as { detail?: string }).detail}`);
    }
    return (await res.json()) as {
      lines: DrawingLine[];
      bounds: { width: number; height: number };
    };
  };
}

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

export class DrawingEngine implements IModule {
  readonly id = 'drawing-engine';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel', 'tessellation-svc'];

  private sheets = new Map<string, DrawingSheet>();
  private projector: ViewProjector;

  constructor(projector: ViewProjector = createHttpViewProjector()) {
    this.projector = projector;
  }

  async initialize(_config: ModuleConfig): Promise<void> {
    this.sheets.clear();
    nextId = 1;
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.sheets.size} sheets`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.sheets.clear();
  }

  /** Create a new drawing sheet. */
  createSheet(
    documentId: string,
    size: SheetSize = 'A3',
    titleBlock: TitleBlock = { title: 'Untitled' },
  ): DrawingSheet {
    const dims = SHEET_SIZES[size];
    const sheet: DrawingSheet = {
      id: genId('sheet'),
      documentId,
      size,
      width: dims.width,
      height: dims.height,
      titleBlock,
      views: [],
      dimensions: [],
      createdAt: new Date().toISOString(),
    };
    this.sheets.set(sheet.id, sheet);
    return sheet;
  }

  /** Get a sheet by ID. */
  getSheet(sheetId: string): DrawingSheet | undefined {
    return this.sheets.get(sheetId);
  }

  /** List all sheets, optionally filtered by document. */
  listSheets(documentId?: string): DrawingSheet[] {
    const all = Array.from(this.sheets.values());
    if (documentId) {
      return all.filter((s) => s.documentId === documentId);
    }
    return all;
  }

  /**
   * Add a projected view to a sheet.
   *
   * Calls the view projector (OCCT HLR) to get 2D lines, then places
   * the view at the specified position on the sheet.
   */
  async addView(
    sheetId: string,
    shapeHandle: string,
    direction: ViewDirection,
    position: Point2D,
    scale: number = 1.0,
  ): Promise<DrawingView> {
    const sheet = this.sheets.get(sheetId);
    if (!sheet) {
      throw new Error(`No sheet with id ${sheetId}`);
    }

    const { lines, bounds } = await this.projector(shapeHandle, direction, scale);

    const view: DrawingView = {
      id: genId('view'),
      shapeHandle,
      direction,
      position,
      scale,
      lines,
      bounds,
    };
    sheet.views.push(view);
    return view;
  }

  /** Get a view by ID across all sheets. */
  getView(viewId: string): DrawingView | undefined {
    for (const sheet of this.sheets.values()) {
      const view = sheet.views.find((v) => v.id === viewId);
      if (view) return view;
    }
    return undefined;
  }

  /**
   * Add a dimension annotation to a sheet.
   */
  addDimension(
    sheetId: string,
    viewId: string,
    type: DimensionType,
    value: number,
    points: Point2D[],
    offset: number = 10,
  ): DimensionAnnotation {
    const sheet = this.sheets.get(sheetId);
    if (!sheet) {
      throw new Error(`No sheet with id ${sheetId}`);
    }
    const view = sheet.views.find((v) => v.id === viewId);
    if (!view) {
      throw new Error(`No view with id ${viewId} on sheet ${sheetId}`);
    }

    let displayText: string;
    switch (type) {
      case 'linear':
        displayText = value.toFixed(2);
        break;
      case 'angular':
        displayText = `${value.toFixed(1)}\u00B0`;
        break;
      case 'radius':
        displayText = `R${value.toFixed(2)}`;
        break;
      case 'diameter':
        displayText = `\u2300${value.toFixed(2)}`;
        break;
    }

    const dim: DimensionAnnotation = {
      id: genId('dim'),
      viewId,
      type,
      value,
      displayText,
      points,
      offset,
    };
    sheet.dimensions.push(dim);
    return dim;
  }

  /** Get all dimensions for a specific view. */
  getDimensions(sheetId: string, viewId: string): DimensionAnnotation[] {
    const sheet = this.sheets.get(sheetId);
    if (!sheet) return [];
    return sheet.dimensions.filter((d) => d.viewId === viewId);
  }
}
