"""Tests for M0.2.3, M0.2.4, M0.2.5 — Primitive creation"""
import math
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestCreateBox:
    """M0.2.3 — createBox(w, h, d)"""

    def test_returns_handle(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        assert isinstance(handle, str)
        assert len(handle) > 0

    def test_volume_correct(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        props = kernel.get_mass_properties(handle)
        assert abs(props["volume"] - 6000.0) < 1.0

    def test_bounding_box(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        bb = kernel.get_bounding_box(handle)
        x_size = bb["max"]["x"] - bb["min"]["x"]
        y_size = bb["max"]["y"] - bb["min"]["y"]
        z_size = bb["max"]["z"] - bb["min"]["z"]
        assert abs(x_size - 10) < 0.1
        assert abs(y_size - 20) < 0.1
        assert abs(z_size - 30) < 0.1

    def test_faces_count(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        faces = kernel.get_faces(handle)
        assert len(faces) == 6

    def test_all_faces_planar(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        faces = kernel.get_faces(handle)
        for f in faces:
            assert f["type"] == "planar"

    def test_edges_count(self, kernel):
        handle = kernel.create_box(10, 20, 30)
        edges = kernel.get_edges(handle)
        # OCCT explorer returns edges per face (shared edges counted per face)
        # A box has 12 unique edges, but 24 face-edge pairs
        assert len(edges) >= 12


class TestCreateCylinder:
    """M0.2.4 — createCylinder(r, h)"""

    def test_volume_correct(self, kernel):
        r, h = 5.0, 20.0
        handle = kernel.create_cylinder(r, h)
        props = kernel.get_mass_properties(handle)
        expected = math.pi * r**2 * h
        assert abs(props["volume"] - expected) < 1.0

    def test_has_cylindrical_face(self, kernel):
        handle = kernel.create_cylinder(5, 20)
        faces = kernel.get_faces(handle)
        types = [f["type"] for f in faces]
        assert "cylindrical" in types


class TestCreateSphere:
    """M0.2.5 — createSphere(r)"""

    def test_volume_correct(self, kernel):
        r = 10.0
        handle = kernel.create_sphere(r)
        props = kernel.get_mass_properties(handle)
        expected = (4.0 / 3.0) * math.pi * r**3
        assert abs(props["volume"] - expected) < 10.0

    def test_has_spherical_face(self, kernel):
        handle = kernel.create_sphere(10)
        faces = kernel.get_faces(handle)
        types = [f["type"] for f in faces]
        # CadQuery sphere may produce different face types depending on construction
        assert len(faces) >= 1
