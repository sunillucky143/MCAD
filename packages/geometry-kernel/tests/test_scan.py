"""Tests for M1.5.2 — Comprehension Pass 1: Geometry Scan."""
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestScanGeometry:
    def test_scan_box(self, kernel):
        h = kernel.create_box(10, 20, 30)
        report = kernel.scan_geometry(h)

        assert report["shapeHandle"] == h
        # A box has 6 faces, 12 edges, 8 vertices, 1 shell, 1 solid
        assert report["faceCount"] == 6
        assert report["edgeCount"] == 12
        assert report["vertexCount"] == 8
        assert report["shellCount"] == 1
        assert report["solidCount"] == 1

        assert report["volume"] == pytest.approx(6000.0, rel=1e-6)
        assert report["surfaceArea"] == pytest.approx(2200.0, rel=1e-6)

        env = report["envelope"]
        # CadQuery boxes are centered at the origin
        assert env["minX"] == pytest.approx(-5.0, abs=1e-3)
        assert env["maxX"] == pytest.approx(5.0, abs=1e-3)
        assert env["minY"] == pytest.approx(-10.0, abs=1e-3)
        assert env["maxY"] == pytest.approx(10.0, abs=1e-3)
        assert env["minZ"] == pytest.approx(-15.0, abs=1e-3)
        assert env["maxZ"] == pytest.approx(15.0, abs=1e-3)

        assert report["faceTypes"] == {"plane": 6}

    def test_scan_cylinder(self, kernel):
        h = kernel.create_cylinder(5, 20)
        report = kernel.scan_geometry(h)
        # A cylinder has 3 faces: 2 plane caps + 1 cylindrical side
        assert report["faceCount"] == 3
        assert report["faceTypes"].get("plane", 0) == 2
        assert report["faceTypes"].get("cylinder", 0) == 1
        assert report["solidCount"] == 1

    def test_scan_sphere(self, kernel):
        h = kernel.create_sphere(10)
        report = kernel.scan_geometry(h)
        # A sphere has 1 spherical face
        assert report["faceCount"] == 1
        assert report["faceTypes"].get("sphere", 0) == 1

    def test_scan_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.scan_geometry("nonexistent")
