/**
 * Document Store — Doc 04 Section 2.3
 * Zustand store for document state.
 */

import { create } from 'zustand';

export interface FeatureNodeUI {
  id: string;
  type: string;
  params: Record<string, unknown>;
  suppressed: boolean;
  createdBy: 'human' | 'ai';
}

interface DocumentState {
  documentId: string | null;
  documentName: string;
  features: FeatureNodeUI[];
  activeWorkbench: string;
  isDirty: boolean;

  setDocument: (id: string, name: string) => void;
  addFeature: (feature: FeatureNodeUI) => void;
  removeFeature: (id: string) => void;
  setDirty: (dirty: boolean) => void;
  setActiveWorkbench: (wb: string) => void;
  reset: () => void;
}

export const useDocumentStore = create<DocumentState>((set) => ({
  documentId: null,
  documentName: 'Untitled',
  features: [],
  activeWorkbench: 'part',
  isDirty: false,

  setDocument: (id, name) => set({ documentId: id, documentName: name }),
  addFeature: (feature) =>
    set((state) => ({ features: [...state.features, feature], isDirty: true })),
  removeFeature: (id) =>
    set((state) => ({
      features: state.features.filter((f) => f.id !== id),
      isDirty: true,
    })),
  setDirty: (dirty) => set({ isDirty: dirty }),
  setActiveWorkbench: (wb) => set({ activeWorkbench: wb }),
  reset: () =>
    set({
      documentId: null,
      documentName: 'Untitled',
      features: [],
      activeWorkbench: 'part',
      isDirty: false,
    }),
}));
