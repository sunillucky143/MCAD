"""Tests for M1.5.5 — Comprehension Pass 4: Dependency graph."""
import pytest
from src.geometry_kernel import GeometryKernel


@pytest.fixture
def kernel():
    k = GeometryKernel()
    yield k
    k.clear()


class TestDependencyGraph:
    def test_box_has_six_nodes_and_twelve_edges(self, kernel):
        """A box has 6 faces; each of its 12 edges joins exactly 2 faces."""
        h = kernel.create_box(10, 20, 30)
        graph = kernel.build_dependency_graph(h)

        assert graph["nodes"] == [0, 1, 2, 3, 4, 4 + 1]  # [0..5]
        assert len(graph["edges"]) == 12
        for e in graph["edges"]:
            assert 0 <= e["from"] < 6
            assert 0 <= e["to"] < 6
            assert e["from"] < e["to"]  # canonicalized
            # A box has no tangent (smooth) joins — all edges are sharp
            assert e["kind"] == "adjacent"

    def test_adjacency_is_unique_per_face_pair(self, kernel):
        h = kernel.create_box(10, 10, 10)
        graph = kernel.build_dependency_graph(h)
        pairs = {(e["from"], e["to"]) for e in graph["edges"]}
        assert len(pairs) == len(graph["edges"])  # no duplicates

    def test_filleted_box_reports_tangent_joins(self, kernel):
        """Filleting a box edge creates smoothly-tangent face joins."""
        box = kernel.create_box(20, 20, 20)
        filleted = kernel.fillet(box, [0, 1, 2, 3], 2.0)
        graph = kernel.build_dependency_graph(filleted)

        assert len(graph["nodes"]) > 6  # fillet splits faces
        kinds = {e["kind"] for e in graph["edges"]}
        assert "tangent" in kinds, f"expected at least one tangent join, got {kinds}"

    def test_cylinder_graph(self, kernel):
        """A cylinder has 3 faces: side + 2 caps, and 2 face pairs (side↔caps)."""
        h = kernel.create_cylinder(5, 20)
        graph = kernel.build_dependency_graph(h)
        assert len(graph["nodes"]) == 3
        assert len(graph["edges"]) == 2

    def test_unknown_handle_raises(self, kernel):
        with pytest.raises(KeyError):
            kernel.build_dependency_graph("nonexistent")
