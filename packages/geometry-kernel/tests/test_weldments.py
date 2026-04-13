"""Tests for M2.2 — Weldment kernel operations."""
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestSweepProfile:
    def test_rectangular_tube(self, kernel):
        """Sweep rectangular tube along 1000mm path."""
        h = kernel.weld_sweep_profile(
            "rectangular-tube", 50, 30, 3, (0, 0, 0), (1000, 0, 0)
        )
        props = kernel.get_mass_properties(h)
        assert props["volume"] > 0

    def test_round_tube(self, kernel):
        h = kernel.weld_sweep_profile(
            "round-tube", 48.3, 48.3, 3.2, (0, 0, 0), (0, 0, 2000)
        )
        props = kernel.get_mass_properties(h)
        assert props["volume"] > 0

    def test_i_beam(self, kernel):
        h = kernel.weld_sweep_profile(
            "I-beam", 100, 148, 4.3, (0, 0, 0), (3000, 0, 0)
        )
        props = kernel.get_mass_properties(h)
        assert props["volume"] > 0

    def test_angle_profile(self, kernel):
        h = kernel.weld_sweep_profile(
            "angle", 50, 50, 5, (0, 0, 0), (1000, 0, 0)
        )
        props = kernel.get_mass_properties(h)
        assert props["volume"] > 0

    def test_rejects_zero_length(self, kernel):
        with pytest.raises(ValueError, match="positive"):
            kernel.weld_sweep_profile(
                "rectangular-tube", 50, 30, 3, (0, 0, 0), (0, 0, 0)
            )


class TestTrimMember:
    def test_miter_trim_reduces_volume(self, kernel):
        """Miter trim (boolean cut) should reduce or maintain volume."""
        # Create a large member and a smaller cutter that overlaps
        m1 = kernel.create_box(100, 50, 50)
        m2 = kernel.create_box(20, 20, 20)  # overlaps at center
        vol_before = kernel.get_mass_properties(m1)["volume"]
        trimmed = kernel.weld_trim_member(m1, m2, "miter")
        vol_after = kernel.get_mass_properties(trimmed)["volume"]
        assert vol_after < vol_before

    def test_butt_trim_returns_same(self, kernel):
        """Butt trim should return the original handle."""
        m1 = kernel.weld_sweep_profile(
            "rectangular-tube", 50, 50, 3, (0, 0, 0), (1000, 0, 0)
        )
        m2 = kernel.weld_sweep_profile(
            "rectangular-tube", 50, 50, 3, (1000, 0, 0), (1000, 1000, 0)
        )
        result = kernel.weld_trim_member(m1, m2, "butt")
        assert result == m1  # same handle, no modification

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.weld_trim_member("bogus", "also_bogus", "miter")
