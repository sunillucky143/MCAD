/**
 * MCP Client Service — Doc 04 §2.3, Doc 05 §1.1
 *
 * Client-side service for calling MCP tools via HTTP transport.
 */

const MCP_BASE = 'http://127.0.0.1:3001';

export interface MCPToolCallRequest {
  tool: string;
  input: Record<string, unknown>;
  callerType?: 'human' | 'ai';
  callerRole?: string;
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
  const res = await fetch(`${MCP_BASE}/mcp/tools/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error?: string }).error || `MCP call failed: ${res.status}`);
  }

  const data = await res.json();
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
  const res = await fetch(`${MCP_BASE}/mcp/tools/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tool: 'agent.chat',
      input: { message, documentId },
      callerType: 'human',
      callerRole: 'Engineer',
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error?: string }).error || `Agent chat failed: ${res.status}`);
  }

  const data = await res.json();
  return data.result as AgentChatResponse;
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
