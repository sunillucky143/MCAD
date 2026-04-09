/**
 * Scene Store — Doc 04 §2.3
 * Zustand store for 3D scene state (meshes to render).
 */

import { create } from 'zustand';
import type { MeshData } from '../services/mcpClient';

export interface SceneMesh {
  id: string;
  shapeHandle: string;
  featureType: string;
  mesh: MeshData;
}

interface SceneState {
  meshes: SceneMesh[];
  addMesh: (mesh: SceneMesh) => void;
  removeMesh: (id: string) => void;
  clearMeshes: () => void;
}

export const useSceneStore = create<SceneState>((set) => ({
  meshes: [],
  addMesh: (mesh) => set((s) => ({ meshes: [...s.meshes, mesh] })),
  removeMesh: (id) => set((s) => ({ meshes: s.meshes.filter((m) => m.id !== id) })),
  clearMeshes: () => set({ meshes: [] }),
}));
