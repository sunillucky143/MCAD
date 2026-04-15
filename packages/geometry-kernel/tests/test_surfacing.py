"""Tests for M2.3 — Surfacing kernel operations."""
import math
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestNurbsSurface:
    def test_creates_nurbs_surface(self, kernel):
        """Create a 4x4 NURBS surface."""
        pts = []
        for u in range(4):
            row = []
            for v in range(4):
                row.append({"x": u * 10.0, "y": v * 10.0, "z": math.sin(u + v) * 5.0})
            pts.append(row)

        # Uniform knot vectors for degree 3, 4 control points: [0,0,0,0,1,1,1,1]
        knots_u = [0, 0, 0, 0, 1, 1, 1, 1]
        knots_v = [0, 0, 0, 0, 1, 1, 1, 1]
        h = kernel.surf_nurbs(pts, 3, 3, knots_u, knots_v)
        assert h is not None
        # It's a face, so it should have surface area > 0
        props = kernel.get_mass_properties(h)
        assert props["surfaceArea"] > 0

    def test_creates_simple_2x2_nurbs(self, kernel):
        """Create a minimal 2x2 bilinear surface."""
        pts = [
            [{"x": 0, "y": 0, "z": 0}, {"x": 10, "y": 0, "z": 0}],
            [{"x": 0, "y": 10, "z": 0}, {"x": 10, "y": 10, "z": 5}],
        ]
        knots_u = [0, 0, 1, 1]
        knots_v = [0, 0, 1, 1]
        h = kernel.surf_nurbs(pts, 1, 1, knots_u, knots_v)
        assert h is not None


class TestSurfThicken:
    def test_thicken_creates_solid(self, kernel):
        """Thicken a box face should produce a solid."""
        # Create a flat face via a very thin box
        box = kernel.create_box(50, 50, 0.01)
        h = kernel.surf_thicken(box, 5.0, "both")
        props = kernel.get_mass_properties(h)
        assert props["volume"] > 0

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.surf_thicken("bogus", 1.0)


class TestSurfTrim:
    def test_trim_reduces_shape(self, kernel):
        """Trimming (boolean common) with a smaller box."""
        big = kernel.create_box(100, 100, 10)
        small = kernel.create_box(50, 50, 10)
        trimmed = kernel.surf_trim(big, small)
        vol_big = kernel.get_mass_properties(big)["volume"]
        vol_trimmed = kernel.get_mass_properties(trimmed)["volume"]
        assert vol_trimmed < vol_big
        assert vol_trimmed > 0

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.surf_trim("bogus", "also_bogus")


class TestSurfFlatten:
    def test_flatten_returns_pattern(self, kernel):
        box = kernel.create_box(80, 60, 20)
        result = kernel.surf_flatten(box)
        assert "shapeHandle" in result
        assert result["width"] > 0
        assert result["height"] > 0
        assert "maxDeviation" in result

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.surf_flatten("bogus")
