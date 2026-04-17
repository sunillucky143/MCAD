/**
 * MCP Client Service — Doc 04 §2.3, MSEC.2
 *
 * Client-side service for calling tools via the authenticated REST API.
 * Human UI uses /api/call with JWT + CSRF. AI agents use /mcp/tools/call with API key.
 */

import { useAuthStore } from '../stores/authStore';

const API_BASE = 'http://127.0.0.1:3001';

export interface MCPToolCallRequest {
  tool: string;
  input: Record<string, unknown>;
  documentId?: string;
}

export interface MeshData {
  vertices: number[];
  normals: number[];
  indices: number[];
  vertexCount: number;
  triangleCount: number;
}

export async function callMCPTool<T = unknown>(request: MCPToolCallRequest): Promise<T> {
  const { token, csrfToken, fetchCsrfToken } = useAuthStore.getState();

  let csrf = csrfToken;
  if (!csrf) {
    csrf = await fetchCsrfToken();
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (csrf) {
    headers['X-CSRF-Token'] = csrf;
  }

  const res = await fetch(`${API_BASE}/api/call`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ tool: request.tool, input: request.input, documentId: request.documentId }),
  });

  if (res.status === 403 && csrf) {
    const newCsrf = await fetchCsrfToken();
    headers['X-CSRF-Token'] = newCsrf;
    const retry = await fetch(`${API_BASE}/api/call`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tool: request.tool, input: request.input, documentId: request.documentId }),
    });
    if (!retry.ok) {
      const err = await retry.json().catch(() => ({ error: retry.statusText }));
      throw new Error((err as { error?: string }).error || `API call failed: ${retry.status}`);
    }
    const data = await retry.json();
    await fetchCsrfToken();
    return data.result as T;
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error?: string }).error || `API call failed: ${res.status}`);
  }

  const data = await res.json();
  await fetchCsrfToken();
  return data.result as T;
}

/**
 * Create a box and return its tessellated mesh.
 * Combines geometry.create_box + geometry.tessellate into one flow.
 */
export async function createBoxMesh(
  width: number,
  height: number,
  depth: number,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  // Step 1: Create box geometry
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'geometry.create_box',
    input: { width, height, depth },
  });

  // Step 2: Tessellate for rendering
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate',
    input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });

  return { shapeHandle: shape.shapeHandle, mesh };
}

/**
 * Create a cylinder and return its tessellated mesh.
 */
export async function createCylinderMesh(
  radius: number,
  height: number,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'geometry.create_cylinder',
    input: { radius, height },
  });
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate',
    input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: shape.shapeHandle, mesh };
}

/**
 * Create a sphere and return its tessellated mesh.
 */
export async function createSphereMesh(
  radius: number,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'geometry.create_sphere',
    input: { radius },
  });
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate',
    input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: shape.shapeHandle, mesh };
}

/**
 * Draw a rectangle sketch, close it, extrude, and return tessellated mesh.
 * Full flow per Doc 05 §1.1: sketch → rectangle → close → extrude → tessellate.
 */
export async function extrudeRectangleMesh(
  x: number,
  y: number,
  width: number,
  height: number,
  depth: number,
): Promise<{ shapeHandle: string; sketchId: string; mesh: MeshData }> {
  // Step 1: Create sketch
  const sketch = await callMCPTool<{ sketchId: string }>({
    tool: 'sketch.create',
    input: { planeId: 'XY' },
  });

  // Step 2: Add rectangle
  await callMCPTool<{ entityIds: string[] }>({
    tool: 'sketch.add_rectangle',
    input: { sketchId: sketch.sketchId, x, y, width, height },
  });

  // Step 3: Close sketch
  await callMCPTool<{ sketchId: string; closed: boolean }>({
    tool: 'sketch.close',
    input: { sketchId: sketch.sketchId },
  });

  // Step 4: Extrude
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'feature.add_extrude',
    input: { sketchId: sketch.sketchId, depth },
  });

  // Step 5: Tessellate
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate',
    input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });

  return { shapeHandle: shape.shapeHandle, sketchId: sketch.sketchId, mesh };
}

/**
 * Revolve a rectangle sketch around an axis.
 * Creates sketch → rectangle → close → revolve → tessellate.
 */
export async function revolveRectangleMesh(
  x: number, y: number, width: number, height: number,
  axis: string = 'Y', angle: number = 360,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const sketch = await callMCPTool<{ sketchId: string }>({
    tool: 'sketch.create', input: { planeId: 'XY' },
  });
  await callMCPTool({ tool: 'sketch.add_rectangle',
    input: { sketchId: sketch.sketchId, x, y, width, height },
  });
  await callMCPTool({ tool: 'sketch.close', input: { sketchId: sketch.sketchId } });
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'feature.add_revolve',
    input: { sketchId: sketch.sketchId, axis, angle },
  });
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate', input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: shape.shapeHandle, mesh };
}

/**
 * Sweep a circle along a straight line path.
 */
export async function sweepMesh(
  radius: number,
  startX: number, startY: number, startZ: number,
  endX: number, endY: number, endZ: number,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'feature.add_sweep',
    input: { radius, startX, startY, startZ, endX, endY, endZ },
  });
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate', input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: shape.shapeHandle, mesh };
}

/**
 * Loft through circle profiles.
 */
export async function loftMesh(
  profiles: Array<{ cx?: number; cy?: number; cz?: number; radius: number;
    normalX?: number; normalY?: number; normalZ?: number }>,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const shape = await callMCPTool<{ shapeHandle: string }>({
    tool: 'feature.add_loft', input: { profiles },
  });
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate', input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: shape.shapeHandle, mesh };
}

// ── Sketch tools (MUI.2) ────────────────────────────────────────

export async function sketchCreate(planeId: string): Promise<{ sketchId: string }> {
  return callMCPTool<{ sketchId: string }>({ tool: 'sketch.create', input: { planeId } });
}

export async function sketchAddLine(sketchId: string, x1: number, y1: number, x2: number, y2: number) {
  return callMCPTool<{ entityId: string }>({ tool: 'sketch.add_line', input: { sketchId, x1, y1, x2, y2 } });
}

export async function sketchAddRectangle(sketchId: string, x: number, y: number, width: number, height: number) {
  return callMCPTool<{ entityIds: string[] }>({ tool: 'sketch.add_rectangle', input: { sketchId, x, y, width, height } });
}

export async function sketchAddCircle(sketchId: string, cx: number, cy: number, r: number) {
  return callMCPTool<{ entityId: string }>({ tool: 'sketch.add_circle', input: { sketchId, cx, cy, r } });
}

export async function sketchGetDof(sketchId: string): Promise<{ dof: number }> {
  return callMCPTool<{ dof: number }>({ tool: 'sketch.get_dof', input: { sketchId } });
}

export async function sketchClose(sketchId: string) {
  return callMCPTool<{ sketchId: string; closed: boolean }>({ tool: 'sketch.close', input: { sketchId } });
}

export async function sketchExtrude(sketchId: string, depth: number) {
  return shapeOpAndTessellate('feature.add_extrude', { sketchId, depth });
}

export async function sketchRevolve(sketchId: string, axis: string, angle: number) {
  return shapeOpAndTessellate('feature.add_revolve', { sketchId, axis, angle });
}

// ── Shape modification tools (MUI.1) ────────────────────────────

async function shapeOpAndTessellate(
  tool: string,
  input: Record<string, unknown>,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const result = await callMCPTool<{ shapeHandle: string }>({ tool, input });
  const mesh = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate',
    input: { shapeHandle: result.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: result.shapeHandle, mesh };
}

export function booleanOp(shapeA: string, shapeB: string, operation: 'union' | 'subtract' | 'intersect') {
  return shapeOpAndTessellate('geometry.boolean', { shapeA, shapeB, operation });
}

export function filletShape(shapeHandle: string, edgeIndices: number[], radius: number) {
  return shapeOpAndTessellate('geometry.fillet', { shapeHandle, edgeIndices, radius });
}

export function chamferShape(shapeHandle: string, edgeIndices: number[], distance: number) {
  return shapeOpAndTessellate('geometry.chamfer', { shapeHandle, edgeIndices, distance });
}

export function offsetShape(shapeHandle: string, distance: number) {
  return shapeOpAndTessellate('geometry.offset', { shapeHandle, distance });
}

export function patternLinear(
  shapeHandle: string, dirX: number, dirY: number, dirZ: number, count: number, spacing: number,
) {
  return shapeOpAndTessellate('feature.add_pattern_linear', {
    shapeHandle, directionX: dirX, directionY: dirY, directionZ: dirZ, count, spacing,
  });
}

export function patternCircular(shapeHandle: string, axis: string, count: number) {
  return shapeOpAndTessellate('feature.add_pattern_circular', { shapeHandle, axis, count });
}

export function mirrorShape(shapeHandle: string, plane: string) {
  return shapeOpAndTessellate('feature.add_mirror', { shapeHandle, plane });
}

export function holeWizard(
  shapeHandle: string, faceIndex: number, diameter: number, holeType: string, depth?: number,
) {
  return shapeOpAndTessellate('feature.add_hole', { shapeHandle, faceIndex, diameter, holeType, depth });
}

export interface MassProperties {
  volume: number;
  surfaceArea: number;
  centerOfGravity: { x: number; y: number; z: number };
}

export interface BoundingBox {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

export function getMassProperties(shapeHandle: string) {
  return callMCPTool<MassProperties>({ tool: 'geometry.get_mass_properties', input: { shapeHandle } });
}

export function getBoundingBox(shapeHandle: string) {
  return callMCPTool<BoundingBox>({ tool: 'geometry.get_bounding_box', input: { shapeHandle } });
}

/**
 * Send a message to the AI agent endpoint.
 * Returns the agent's response including any tool calls made.
 */
export interface AgentChatResponse {
  text: string;
  toolCallRounds: number;
  toolCalls: Array<{
    id: string;
    name: string;
    input: Record<string, unknown>;
    result: unknown;
  }>;
  stopReason: string;
}

export async function sendAgentChat(
  message: string,
  documentId: string = 'default',
): Promise<AgentChatResponse> {
  return callMCPTool<AgentChatResponse>({
    tool: 'agent.chat',
    input: { message, documentId },
  });
}

const GEOMETRY_API = 'http://127.0.0.1:9876';

/**
 * Import a STEP file via direct upload to the geometry API.
 */
export async function importStepFile(
  file: File,
): Promise<{ shapeHandle: string; mesh: MeshData }> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${GEOMETRY_API}/geometry/import-step`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`Import failed: ${(err as { detail?: string }).detail}`);
  }
  const shape = (await res.json()) as { shapeHandle: string };

  const meshResult = await callMCPTool<MeshData>({
    tool: 'geometry.tessellate',
    input: { shapeHandle: shape.shapeHandle, lod: 'medium' },
  });
  return { shapeHandle: shape.shapeHandle, mesh: meshResult };
}

/**
 * Get export download URL for a shape.
 */
export function getExportUrl(shapeHandle: string, format: 'step' | 'stl' | 'dxf'): string {
  return `${GEOMETRY_API}/geometry/${shapeHandle}/export-${format}`;
}
