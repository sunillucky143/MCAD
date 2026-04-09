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
