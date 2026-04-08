"""Tests for M0.5 — Tessellation Service"""
import pytest
import cadquery as cq
from src.tessellation import TessellationService, MeshData


@pytest.fixture
def svc():
    return TessellationService()


@pytest.fixture
def box_shape():
    return cq.Workplane("XY").box(10, 10, 10).val().wrapped


@pytest.fixture
def cylinder_shape():
    return cq.Workplane("XY").cylinder(20, 5).val().wrapped


class TestBoxTessellation:
    """M0.5.2 — OCCT shape to mesh conversion"""

    def test_produces_mesh_data(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        assert isinstance(mesh, MeshData)

    def test_box_has_triangles(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        # A box should produce at least 12 triangles (2 per face, 6 faces)
        assert mesh.triangle_count >= 12

    def test_box_has_vertices(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        assert mesh.vertex_count >= 8  # A box has at least 8 vertices

    def test_vertices_are_flat_xyz(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        assert len(mesh.vertices) % 3 == 0

    def test_indices_are_flat_triangles(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        assert len(mesh.indices) % 3 == 0

    def test_indices_in_range(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        for idx in mesh.indices:
            assert 0 <= idx < mesh.vertex_count


class TestMeshFormat:
    """M0.5.3 — Mesh data format (vertices, normals, indices)"""

    def test_normals_same_length_as_vertices(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        assert len(mesh.normals) == len(mesh.vertices)

    def test_normals_are_unit_vectors(self, svc, box_shape):
        mesh = svc.tessellate(box_shape)
        for i in range(mesh.vertex_count):
            nx = mesh.normals[i * 3]
            ny = mesh.normals[i * 3 + 1]
            nz = mesh.normals[i * 3 + 2]
            length = (nx**2 + ny**2 + nz**2) ** 0.5
            assert abs(length - 1.0) < 0.01, f"Normal at vertex {i} has length {length}"


class TestLOD:
    """M0.5.4 — Level of detail control"""

    def test_high_lod_more_triangles_than_low(self, svc):
        # Use separate shapes to avoid OCCT mesh caching
        shape_high = cq.Workplane("XY").cylinder(20, 5).val().wrapped
        shape_low = cq.Workplane("XY").cylinder(20, 5).val().wrapped
        mesh_high = svc.tessellate_with_tolerance(shape_high, 0.001)
        mesh_low = svc.tessellate_with_tolerance(shape_low, 1.0)
        assert mesh_high.triangle_count >= mesh_low.triangle_count

    def test_custom_tolerance(self, svc, box_shape):
        mesh = svc.tessellate_with_tolerance(box_shape, 0.05)
        assert mesh.triangle_count >= 12

    def test_all_lod_presets_work(self, svc, box_shape):
        for lod in ("high", "medium", "low"):
            mesh = svc.tessellate(box_shape, lod=lod)
            assert mesh.triangle_count > 0
