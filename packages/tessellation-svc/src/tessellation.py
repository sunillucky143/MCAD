"""
Tessellation Service — Doc 01 Section 4.1, Doc 02

Converts OCCT shapes to triangle meshes for rendering.
Produces vertices, normals, and indices consumable by Three.js / D3D12 / Metal.
"""

import numpy as np
import cadquery as cq
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopAbs import TopAbs_FACE
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.TopLoc import TopLoc_Location
from OCP.BRep import BRep_Tool
from OCP.gp import gp_Vec


class MeshData:
    """Triangle mesh data ready for GPU rendering."""

    def __init__(self, vertices: list[float], normals: list[float], indices: list[int]):
        self.vertices = vertices    # flat [x,y,z, x,y,z, ...]
        self.normals = normals      # flat [nx,ny,nz, nx,ny,nz, ...]
        self.indices = indices      # flat [i0,i1,i2, i0,i1,i2, ...]

    @property
    def vertex_count(self) -> int:
        return len(self.vertices) // 3

    @property
    def triangle_count(self) -> int:
        return len(self.indices) // 3


# LOD presets: tolerance values for tessellation
LOD_PRESETS = {
    "high": 0.01,
    "medium": 0.1,
    "low": 0.5,
}


class TessellationService:
    """Converts OCCT TopoDS_Shape to MeshData."""

    def tessellate(self, shape, lod: str = "medium") -> MeshData:
        """
        Tessellate an OCCT shape to triangle mesh.

        Args:
            shape: OCP TopoDS_Shape object
            lod: Level of detail - "high", "medium", or "low"

        Returns:
            MeshData with vertices, normals, and indices
        """
        tolerance = LOD_PRESETS.get(lod, 0.1)

        # Use CadQuery's tessellate which handles OCCT internally
        cq_shape = cq.Shape(shape)
        vertices_tuples, triangles = cq_shape.tessellate(tolerance)

        # Flatten vertices
        vertices: list[float] = []
        for v in vertices_tuples:
            vertices.extend([v.x, v.y, v.z])

        # Flatten indices
        indices: list[int] = []
        for tri in triangles:
            indices.extend(tri)

        # Compute normals per vertex (average of adjacent face normals)
        normals = self._compute_normals(vertices, indices)

        return MeshData(vertices=vertices, normals=normals, indices=indices)

    def tessellate_with_tolerance(self, shape, tolerance: float) -> MeshData:
        """Tessellate with explicit tolerance value."""
        cq_shape = cq.Shape(shape)
        vertices_tuples, triangles = cq_shape.tessellate(tolerance)

        vertices: list[float] = []
        for v in vertices_tuples:
            vertices.extend([v.x, v.y, v.z])

        indices: list[int] = []
        for tri in triangles:
            indices.extend(tri)

        normals = self._compute_normals(vertices, indices)

        return MeshData(vertices=vertices, normals=normals, indices=indices)

    def _compute_normals(self, vertices: list[float], indices: list[int]) -> list[float]:
        """Compute per-vertex normals by averaging adjacent triangle normals."""
        vertex_count = len(vertices) // 3
        normals = [0.0] * len(vertices)

        for i in range(0, len(indices), 3):
            i0, i1, i2 = indices[i], indices[i + 1], indices[i + 2]

            v0 = vertices[i0 * 3: i0 * 3 + 3]
            v1 = vertices[i1 * 3: i1 * 3 + 3]
            v2 = vertices[i2 * 3: i2 * 3 + 3]

            # Edge vectors
            e1 = [v1[j] - v0[j] for j in range(3)]
            e2 = [v2[j] - v0[j] for j in range(3)]

            # Cross product
            nx = e1[1] * e2[2] - e1[2] * e2[1]
            ny = e1[2] * e2[0] - e1[0] * e2[2]
            nz = e1[0] * e2[1] - e1[1] * e2[0]

            # Accumulate
            for idx in (i0, i1, i2):
                normals[idx * 3] += nx
                normals[idx * 3 + 1] += ny
                normals[idx * 3 + 2] += nz

        # Normalize
        for i in range(vertex_count):
            x, y, z = normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]
            length = (x * x + y * y + z * z) ** 0.5
            if length > 1e-10:
                normals[i * 3] = x / length
                normals[i * 3 + 1] = y / length
                normals[i * 3 + 2] = z / length

        return normals
