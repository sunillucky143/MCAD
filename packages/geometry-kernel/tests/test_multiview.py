"""Tests for M1.5.3 — Comprehension Pass 2: Multi-view render."""
import base64
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


EXPECTED_VIEWS = {"front", "back", "left", "right", "top", "bottom", "iso1", "iso2"}


class TestMultiView:
    def test_renders_eight_views(self, kernel):
        h = kernel.create_box(20, 20, 20)
        result = kernel.render_multiview(h, width=128, height=128)

        assert result["shapeHandle"] == h
        assert len(result["views"]) == 8
        names = {v["name"] for v in result["views"]}
        assert names == EXPECTED_VIEWS

    def test_views_have_decodable_png_payloads(self, kernel):
        h = kernel.create_cylinder(8, 30)
        result = kernel.render_multiview(h, width=96, height=96)

        for v in result["views"]:
            assert v["width"] == 96
            assert v["height"] == 96
            png_bytes = base64.b64decode(v["imageBase64"])
            # PNG magic header
            assert png_bytes[:8] == b"\x89PNG\r\n\x1a\n"
            # Non-trivial image (not blank)
            assert len(png_bytes) > 200

    def test_views_differ_per_angle(self, kernel):
        """A non-symmetric shape must produce visibly different views."""
        h = kernel.create_box(40, 5, 10)
        result = kernel.render_multiview(h, width=128, height=128)

        payloads = [v["imageBase64"] for v in result["views"]]
        # All eight views must be distinct (no two identical encodings)
        assert len(set(payloads)) == 8

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.render_multiview("nonexistent")
