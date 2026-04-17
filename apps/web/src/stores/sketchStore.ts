/**
 * Sketch Store — MUI.2
 * Tracks active sketch state for the sketch editor.
 */

import { create } from 'zustand';

export type SketchPlane = 'XY' | 'XZ' | 'YZ';

export interface SketchEntity {
  id: string;
  type: 'line' | 'rectangle' | 'circle';
  params: Record<string, number>;
}

interface SketchState {
  active: boolean;
  sketchId: string | null;
  plane: SketchPlane | null;
  entities: SketchEntity[];
  dof: number | null;
  closed: boolean;

  startSketch: (sketchId: string, plane: SketchPlane) => void;
  addEntity: (entity: SketchEntity) => void;
  setDof: (dof: number) => void;
  closeSketch: () => void;
  exitSketch: () => void;
}

export const useSketchStore = create<SketchState>((set) => ({
  active: false,
  sketchId: null,
  plane: null,
  entities: [],
  dof: null,
  closed: false,

  startSketch: (sketchId, plane) =>
    set({ active: true, sketchId, plane, entities: [], dof: null, closed: false }),
  addEntity: (entity) =>
    set((s) => ({ entities: [...s.entities, entity] })),
  setDof: (dof) => set({ dof }),
  closeSketch: () => set({ closed: true }),
  exitSketch: () =>
    set({ active: false, sketchId: null, plane: null, entities: [], dof: null, closed: false }),
}));
