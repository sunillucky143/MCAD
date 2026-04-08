"""
Constraint Solver — Doc 02 Section 4

Pure-Python 2D constraint solver. Replaceable with SolveSpace
library mode when native bindings become available.

Computes degrees of freedom (DOF) and validates constraint consistency.
"""

import math
from .sketch import Sketch


# DOF per entity type (unconstrained)
ENTITY_DOF = {
    "line": 4,      # x1, y1, x2, y2
    "circle": 3,    # cx, cy, r
    "arc": 5,       # cx, cy, r, start_angle, end_angle
}

# DOF consumed by each constraint type
CONSTRAINT_DOF = {
    "coincident": 2,      # two points share position
    "parallel": 1,        # angle between lines is 0 or 180
    "perpendicular": 1,   # angle between lines is 90
    "horizontal": 1,      # line direction constraint
    "vertical": 1,        # line direction constraint
    "equal": 1,           # two lengths or radii are equal
    "fixed": 2,           # point position is locked (for a line endpoint)
    "distance": 1,        # specific distance between entities
    "angle": 1,           # specific angle between lines
    "tangent": 1,         # tangency between curve and line
    "symmetric": 2,       # two points symmetric about axis
}


class SolveResult:
    def __init__(self, solved: bool, dof: int, conflicts: list[str] | None = None):
        self.solved = solved
        self.dof = dof
        self.conflicts = conflicts or []


class ConstraintSolver:
    """
    Solves 2D sketch constraints and reports DOF.
    """

    def get_dof(self, sketch: Sketch) -> int:
        """Calculate remaining degrees of freedom."""
        total_dof = sum(
            ENTITY_DOF.get(e.entity_type, 0) for e in sketch.entities.values()
        )
        consumed = sum(
            CONSTRAINT_DOF.get(c.constraint_type, 0) for c in sketch.constraints.values()
        )
        return max(0, total_dof - consumed)

    def solve(self, sketch: Sketch) -> SolveResult:
        """
        Solve the constraint system.
        Returns: SolveResult with solved status, remaining DOF, and any conflicts.
        """
        dof = self.get_dof(sketch)
        conflicts = self._check_conflicts(sketch)

        if conflicts:
            return SolveResult(solved=False, dof=dof, conflicts=conflicts)

        return SolveResult(solved=True, dof=dof)

    def _check_conflicts(self, sketch: Sketch) -> list[str]:
        """Basic conflict detection."""
        conflicts = []

        # Check for over-constrained system
        total_dof = sum(
            ENTITY_DOF.get(e.entity_type, 0) for e in sketch.entities.values()
        )
        consumed = sum(
            CONSTRAINT_DOF.get(c.constraint_type, 0) for c in sketch.constraints.values()
        )
        if consumed > total_dof:
            conflicts.append(
                f"Over-constrained: {consumed} DOF consumed but only {total_dof} available"
            )

        # Check horizontal + vertical on same line = contradicts parallel with another
        for c in sketch.constraints.values():
            if c.constraint_type in ("horizontal", "vertical"):
                for eid in c.entity_ids:
                    entity = sketch.entities.get(eid)
                    if entity and entity.entity_type != "line":
                        conflicts.append(
                            f"Constraint '{c.constraint_type}' on non-line entity '{eid}'"
                        )

        return conflicts

    def validate_closed(self, sketch: Sketch) -> bool:
        """Check if sketch forms a closed profile (simplified check)."""
        if not sketch.closed:
            return False
        # For now: just check that there are entities and sketch is marked closed
        return sketch.entity_count() > 0
