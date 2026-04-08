"""Tests for M0.2.7, M0.2.8 — Fillet and Boolean"""
import math
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestFillet:
    """M0.2.7 — fillet(shape, edges, radius)"""

    def test_fillet_changes_edge_count(self, kernel):
        box = kernel.create_box(20, 20, 20)
        original_edges = len(kernel.get_edges(box))
        filleted = kernel.fillet(box, [0, 1], 2.0)
        new_edges = len(kernel.get_edges(filleted))
        # Filleting edges adds new edges
        assert new_edges > original_edges

    def test_fillet_preserves_approximate_volume(self, kernel):
        box = kernel.create_box(20, 20, 20)
        original_vol = kernel.get_mass_properties(box)["volume"]
        filleted = kernel.fillet(box, [0], 2.0)
        new_vol = kernel.get_mass_properties(filleted)["volume"]
        # Fillet removes material, volume should decrease slightly
        assert new_vol < original_vol
        assert new_vol > original_vol * 0.9


class TestBoolean:
    """M0.2.8 — boolean(a, b, op)"""

    def test_union_volume(self, kernel):
        a = kernel.create_box(10, 10, 10)
        b = kernel.create_box(10, 10, 10)
        result = kernel.boolean(a, b, "union")
        props = kernel.get_mass_properties(result)
        # Two overlapping boxes at origin: union = same as one box
        assert abs(props["volume"] - 1000.0) < 10.0

    def test_subtract_reduces_volume(self, kernel):
        a = kernel.create_box(20, 20, 20)
        b = kernel.create_box(10, 10, 10)
        vol_a = kernel.get_mass_properties(a)["volume"]
        result = kernel.boolean(a, b, "subtract")
        vol_result = kernel.get_mass_properties(result)["volume"]
        assert vol_result < vol_a

    def test_intersect_volume(self, kernel):
        a = kernel.create_box(10, 10, 10)
        b = kernel.create_box(10, 10, 10)
        result = kernel.boolean(a, b, "intersect")
        props = kernel.get_mass_properties(result)
        # Two identical boxes at origin: intersect = same box
        assert abs(props["volume"] - 1000.0) < 10.0

    def test_invalid_op_raises(self, kernel):
        a = kernel.create_box(10, 10, 10)
        b = kernel.create_box(10, 10, 10)
        with pytest.raises(ValueError, match="Unknown boolean op"):
            kernel.boolean(a, b, "xor")
