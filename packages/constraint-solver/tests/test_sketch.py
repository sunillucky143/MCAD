"""Tests for M0.4 — Constraint Solver"""
import pytest
from src.sketch import Sketch
from src.solver import ConstraintSolver


class TestSketchEntities:
    """M0.4.3, M0.4.4 — Sketch data structure and entities"""

    def test_create_sketch(self):
        s = Sketch()
        assert s.id is not None
        assert s.entity_count() == 0
        assert s.closed is False

    def test_add_line(self):
        s = Sketch()
        eid = s.add_line(0, 0, 10, 0)
        assert eid in s.entities
        assert s.entities[eid].entity_type == "line"
        assert s.entities[eid].params == {"x1": 0, "y1": 0, "x2": 10, "y2": 0}
        assert s.entity_count() == 1

    def test_add_circle(self):
        s = Sketch()
        eid = s.add_circle(5, 5, 10)
        assert s.entities[eid].entity_type == "circle"
        assert s.entities[eid].params["r"] == 10

    def test_add_arc(self):
        s = Sketch()
        eid = s.add_arc(0, 0, 5, 0, 90)
        assert s.entities[eid].entity_type == "arc"
        assert s.entities[eid].params["start_angle"] == 0
        assert s.entities[eid].params["end_angle"] == 90

    def test_multiple_entities(self):
        s = Sketch()
        s.add_line(0, 0, 10, 0)
        s.add_line(10, 0, 10, 10)
        s.add_line(10, 10, 0, 10)
        s.add_line(0, 10, 0, 0)
        assert s.entity_count() == 4


class TestConstraints:
    """M0.4.5 — Constraint types"""

    def test_add_parallel_constraint(self):
        s = Sketch()
        l1 = s.add_line(0, 0, 10, 0)
        l2 = s.add_line(0, 5, 10, 5)
        cid = s.add_constraint("parallel", [l1, l2])
        assert cid in s.constraints
        assert s.constraint_count() == 1

    def test_add_coincident_constraint(self):
        s = Sketch()
        l1 = s.add_line(0, 0, 10, 0)
        l2 = s.add_line(10, 0, 10, 10)
        cid = s.add_constraint("coincident", [l1, l2])
        assert s.constraints[cid].constraint_type == "coincident"

    def test_add_distance_constraint(self):
        s = Sketch()
        l1 = s.add_line(0, 0, 10, 0)
        cid = s.add_constraint("distance", [l1], value=10.0)
        assert s.constraints[cid].value == 10.0

    def test_constraint_on_nonexistent_entity_raises(self):
        s = Sketch()
        with pytest.raises(KeyError, match="not found"):
            s.add_constraint("parallel", ["fake-id"])

    def test_remove_constraint(self):
        s = Sketch()
        l1 = s.add_line(0, 0, 10, 0)
        cid = s.add_constraint("horizontal", [l1])
        s.remove_constraint(cid)
        assert s.constraint_count() == 0


class TestDOF:
    """M0.4.6 — DOF calculation"""

    def test_unconstrained_line_has_4_dof(self):
        solver = ConstraintSolver()
        s = Sketch()
        s.add_line(0, 0, 10, 0)
        assert solver.get_dof(s) == 4

    def test_horizontal_constraint_removes_1_dof(self):
        solver = ConstraintSolver()
        s = Sketch()
        l = s.add_line(0, 0, 10, 0)
        s.add_constraint("horizontal", [l])
        assert solver.get_dof(s) == 3

    def test_fully_constrained_line_has_0_dof(self):
        solver = ConstraintSolver()
        s = Sketch()
        l = s.add_line(0, 0, 10, 0)
        s.add_constraint("fixed", [l])       # -2 DOF
        s.add_constraint("horizontal", [l])   # -1 DOF
        s.add_constraint("distance", [l], value=10.0)  # -1 DOF
        assert solver.get_dof(s) == 0

    def test_circle_has_3_dof(self):
        solver = ConstraintSolver()
        s = Sketch()
        s.add_circle(0, 0, 5)
        assert solver.get_dof(s) == 3


class TestSolve:
    """Solver results"""

    def test_solve_unconstrained(self):
        solver = ConstraintSolver()
        s = Sketch()
        s.add_line(0, 0, 10, 0)
        result = solver.solve(s)
        assert result.solved is True
        assert result.dof == 4

    def test_solve_over_constrained(self):
        solver = ConstraintSolver()
        s = Sketch()
        l = s.add_line(0, 0, 10, 0)
        # Add more constraints than DOF
        s.add_constraint("fixed", [l])
        s.add_constraint("horizontal", [l])
        s.add_constraint("distance", [l], value=10.0)
        s.add_constraint("vertical", [l])     # over-constrain
        s.add_constraint("distance", [l], value=5.0)  # conflict
        result = solver.solve(s)
        assert result.solved is False
        assert len(result.conflicts) > 0


class TestSketchClose:
    """M0.4.7 — Sketch close"""

    def test_close_sketch(self):
        solver = ConstraintSolver()
        s = Sketch()
        s.add_line(0, 0, 10, 0)
        s.add_line(10, 0, 10, 10)
        s.add_line(10, 10, 0, 10)
        s.add_line(0, 10, 0, 0)
        s.close()
        assert s.closed is True
        assert solver.validate_closed(s) is True

    def test_unclosed_sketch_not_valid(self):
        solver = ConstraintSolver()
        s = Sketch()
        s.add_line(0, 0, 10, 0)
        assert solver.validate_closed(s) is False
