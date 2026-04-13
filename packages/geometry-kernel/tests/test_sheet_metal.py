"""Tests for M2.1 — Sheet Metal kernel operations."""
import math
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestBaseFlange:
    def test_creates_flat_sheet(self, kernel):
        """Base flange should create a box with correct volume."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        props = kernel.get_mass_properties(h)
        assert abs(props["volume"] - 100 * 50 * 1.0) < 1.0

    def test_custom_thickness(self, kernel):
        h = kernel.sm_base_flange(80, 40, 2.5)
        props = kernel.get_mass_properties(h)
        assert abs(props["volume"] - 80 * 40 * 2.5) < 1.0

    def test_rejects_zero_dims(self, kernel):
        with pytest.raises(ValueError, match="positive"):
            kernel.sm_base_flange(0, 50, 1.0)
        with pytest.raises(ValueError, match="positive"):
            kernel.sm_base_flange(100, 0, 1.0)
        with pytest.raises(ValueError, match="positive"):
            kernel.sm_base_flange(100, 50, 0)

    def test_bounding_box(self, kernel):
        """Base flange 100×50×1 should have correct bbox."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        bbox = kernel.get_bounding_box(h)
        w = bbox["max"]["x"] - bbox["min"]["x"]
        l = bbox["max"]["y"] - bbox["min"]["y"]
        t = bbox["max"]["z"] - bbox["min"]["z"]
        assert abs(w - 100) < 0.01
        assert abs(l - 50) < 0.01
        assert abs(t - 1.0) < 0.01


class TestBend:
    def test_bend_produces_shape(self, kernel):
        """Bending a sheet should produce a valid shape."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        bent = kernel.sm_bend(h, 50, 90, 1.0, 0.44, "up")
        props = kernel.get_mass_properties(bent)
        assert props["volume"] > 0

    def test_bend_changes_bbox(self, kernel):
        """A 90° upward bend should increase the bounding box height."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        bbox_flat = kernel.get_bounding_box(h)
        flat_height = bbox_flat["max"]["z"] - bbox_flat["min"]["z"]

        bent = kernel.sm_bend(h, 50, 90, 1.0, 0.44, "up")
        bbox_bent = kernel.get_bounding_box(bent)
        bent_height = bbox_bent["max"]["z"] - bbox_bent["min"]["z"]

        # After bending upward, the height should increase
        assert bent_height > flat_height


class TestEdgeFlange:
    def test_adds_flange(self, kernel):
        """Edge flange should increase volume."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        vol_before = kernel.get_mass_properties(h)["volume"]
        flanged = kernel.sm_edge_flange(h, 0, 20, 90, 1.0, 1.0)
        vol_after = kernel.get_mass_properties(flanged)["volume"]
        assert vol_after > vol_before

    def test_invalid_edge_index(self, kernel):
        h = kernel.sm_base_flange(100, 50, 1.0)
        with pytest.raises(ValueError, match="Edge index"):
            kernel.sm_edge_flange(h, 999, 20, 90, 1.0, 1.0)


class TestHem:
    def test_closed_hem_increases_volume(self, kernel):
        """Closed hem should add material."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        vol_before = kernel.get_mass_properties(h)["volume"]
        hemmed = kernel.sm_hem(h, 0, "closed", 4.0, 0, 1.0)
        vol_after = kernel.get_mass_properties(hemmed)["volume"]
        assert vol_after > vol_before

    def test_open_hem(self, kernel):
        h = kernel.sm_base_flange(100, 50, 1.0)
        hemmed = kernel.sm_hem(h, 0, "open", 4.0, 1.0, 1.0)
        props = kernel.get_mass_properties(hemmed)
        assert props["volume"] > 0

    def test_teardrop_hem(self, kernel):
        h = kernel.sm_base_flange(100, 50, 1.0)
        hemmed = kernel.sm_hem(h, 0, "teardrop", 4.0, 0, 1.0)
        props = kernel.get_mass_properties(hemmed)
        assert props["volume"] > 0


class TestUnfold:
    def test_unfold_returns_flat_pattern(self, kernel):
        """Unfold should return flat pattern with bend lines."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        bends = [
            {"angle": 90, "radius": 1.0, "kFactor": 0.44, "position": 30, "direction": "up"},
            {"angle": 45, "radius": 1.0, "kFactor": 0.44, "position": 70, "direction": "down"},
        ]
        result = kernel.sm_unfold(h, bends, 1.0, 0.44)
        assert "shapeHandle" in result
        assert result["width"] > 0
        assert result["height"] > 0
        assert len(result["bendLines"]) == 2
        assert result["totalBendDeduction"] > 0

    def test_unfold_bend_deduction_math(self, kernel):
        """Verify bend deduction calculation matches formula."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        bends = [
            {"angle": 90, "radius": 1.0, "kFactor": 0.44, "position": 50, "direction": "up"},
        ]
        result = kernel.sm_unfold(h, bends, 1.0, 0.44)

        # BA = π/180 × 90 × (1 + 0.44 × 1) = π/2 × 1.44 ≈ 2.2619
        ba = (math.pi / 180) * 90 * (1.0 + 0.44 * 1.0)
        # setback = (1+1) × tan(45°) = 2
        setback = (1.0 + 1.0) * math.tan(90 * math.pi / 360)
        bd = 2 * setback - ba
        assert abs(result["totalBendDeduction"] - bd) < 0.01

    def test_unfold_no_bends(self, kernel):
        """Unfold with no bends should return full flat size."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        result = kernel.sm_unfold(h, [], 1.0, 0.44)
        assert abs(result["width"] - 100) < 0.1
        assert abs(result["height"] - 50) < 0.1
        assert result["totalBendDeduction"] == 0


class TestCut:
    def test_cut_reduces_volume(self, kernel):
        """Cutting should reduce volume."""
        h = kernel.sm_base_flange(100, 50, 1.0)
        vol_before = kernel.get_mass_properties(h)["volume"]
        # Create a small box as the cutter
        cutter = kernel.create_box(10, 10, 5)
        cut = kernel.sm_cut(h, cutter)
        vol_after = kernel.get_mass_properties(cut)["volume"]
        assert vol_after < vol_before

    def test_cut_unknown_handle(self, kernel):
        with pytest.raises(KeyError):
            kernel.sm_cut("bogus", "also_bogus")
