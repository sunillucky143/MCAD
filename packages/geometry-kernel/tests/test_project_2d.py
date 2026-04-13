"""Tests for M1.7.2 — 2D view projection via OCCT HLR."""
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestProject2D:
    def test_box_front_view_has_visible_and_hidden_edges(self, kernel):
        """A box front view should have 4 visible + 4 hidden edges."""
        h = kernel.create_box(10, 20, 30)
        result = kernel.project_2d(h, "front")
        visible = [l for l in result["lines"] if l["lineType"] == "visible"]
        hidden = [l for l in result["lines"] if l["lineType"] == "hidden"]
        assert len(visible) == 4
        assert len(hidden) == 4

    def test_box_front_view_bounds_match_xz(self, kernel):
        """Front view of box(10,20,30): projected width=10 (X), height=30 (Z)."""
        h = kernel.create_box(10, 20, 30)
        result = kernel.project_2d(h, "front")
        # CadQuery boxes are centered at origin, so extent is the full dim
        assert abs(result["bounds"]["width"] - 10) < 0.01
        assert abs(result["bounds"]["height"] - 30) < 0.01

    def test_box_top_view_bounds_match_xy(self, kernel):
        """Top view of box(10,20,30): projected width=10 (X), height=20 (Y)."""
        h = kernel.create_box(10, 20, 30)
        result = kernel.project_2d(h, "top")
        assert abs(result["bounds"]["width"] - 10) < 0.01
        assert abs(result["bounds"]["height"] - 20) < 0.01

    def test_box_right_view_bounds_match_yz(self, kernel):
        """Right view of box(10,20,30): projected width=20 (Y), height=30 (Z)."""
        h = kernel.create_box(10, 20, 30)
        result = kernel.project_2d(h, "right")
        assert abs(result["bounds"]["width"] - 20) < 0.01
        assert abs(result["bounds"]["height"] - 30) < 0.01

    def test_scale_doubles_bounds(self, kernel):
        """Scale=2 should double the projected dimensions."""
        h = kernel.create_box(10, 20, 30)
        result = kernel.project_2d(h, "front", scale=2.0)
        assert abs(result["bounds"]["width"] - 20) < 0.01
        assert abs(result["bounds"]["height"] - 60) < 0.01

    def test_iso_view_produces_lines(self, kernel):
        """Iso view should produce projected lines (more than front due to visibility)."""
        h = kernel.create_box(10, 20, 30)
        result = kernel.project_2d(h, "iso")
        assert len(result["lines"]) > 0
        assert result["bounds"]["width"] > 0
        assert result["bounds"]["height"] > 0

    def test_cylinder_front_view(self, kernel):
        """A cylinder front view should have some visible edges."""
        h = kernel.create_cylinder(5, 20)
        result = kernel.project_2d(h, "front")
        visible = [l for l in result["lines"] if l["lineType"] == "visible"]
        assert len(visible) > 0

    def test_unknown_direction_raises(self, kernel):
        h = kernel.create_box(10, 10, 10)
        with pytest.raises(ValueError, match="Unknown direction"):
            kernel.project_2d(h, "diagonal")

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.project_2d("nonexistent", "front")
