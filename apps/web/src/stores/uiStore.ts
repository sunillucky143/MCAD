/**
 * UI Store — Doc 04 Section 2.3
 * Zustand store for UI state (panel visibility, selections, etc.)
 */

import { create } from 'zustand';

interface UIState {
  featureTreeOpen: boolean;
  propertiesOpen: boolean;
  aiPanelOpen: boolean;
  selectedEntityIds: string[];
  statusMessage: string;

  toggleFeatureTree: () => void;
  toggleProperties: () => void;
  toggleAIPanel: () => void;
  setSelection: (ids: string[]) => void;
  setStatus: (msg: string) => void;
}

export const useUIStore = create<UIState>((set) => ({
  featureTreeOpen: true,
  propertiesOpen: true,
  aiPanelOpen: false,
  selectedEntityIds: [],
  statusMessage: 'Ready',

  toggleFeatureTree: () =>
    set((s) => ({ featureTreeOpen: !s.featureTreeOpen })),
  toggleProperties: () =>
    set((s) => ({ propertiesOpen: !s.propertiesOpen })),
  toggleAIPanel: () =>
    set((s) => ({ aiPanelOpen: !s.aiPanelOpen })),
  setSelection: (ids) => set({ selectedEntityIds: ids }),
  setStatus: (msg) => set({ statusMessage: msg }),
}));
