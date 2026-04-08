"""
Sketch data structure — Doc 02 Section 4.3

Manages 2D sketch entities (lines, arcs, circles) and constraints.
Each sketch is an independent constraint system.
"""

import uuid
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class Point2D:
    x: float
    y: float


@dataclass
class SketchEntity:
    id: str
    entity_type: str  # "line" | "circle" | "arc"
    params: dict = field(default_factory=dict)


@dataclass
class Constraint:
    id: str
    constraint_type: str  # "coincident" | "parallel" | "perpendicular" | "equal" | "horizontal" | "vertical" | "fixed" | "distance" | "angle"
    entity_ids: list[str] = field(default_factory=list)
    value: Optional[float] = None


class Sketch:
    """
    Represents a 2D sketch with entities and constraints.
    """

    def __init__(self, sketch_id: Optional[str] = None):
        self.id = sketch_id or str(uuid.uuid4())
        self.entities: dict[str, SketchEntity] = {}
        self.constraints: dict[str, Constraint] = {}
        self.closed = False

    def add_line(self, x1: float, y1: float, x2: float, y2: float) -> str:
        """Add a line segment. Returns entity ID."""
        eid = str(uuid.uuid4())
        self.entities[eid] = SketchEntity(
            id=eid,
            entity_type="line",
            params={"x1": x1, "y1": y1, "x2": x2, "y2": y2},
        )
        return eid

    def add_circle(self, cx: float, cy: float, r: float) -> str:
        """Add a circle. Returns entity ID."""
        eid = str(uuid.uuid4())
        self.entities[eid] = SketchEntity(
            id=eid,
            entity_type="circle",
            params={"cx": cx, "cy": cy, "r": r},
        )
        return eid

    def add_arc(self, cx: float, cy: float, r: float, start_angle: float, end_angle: float) -> str:
        """Add an arc. Returns entity ID."""
        eid = str(uuid.uuid4())
        self.entities[eid] = SketchEntity(
            id=eid,
            entity_type="arc",
            params={"cx": cx, "cy": cy, "r": r, "start_angle": start_angle, "end_angle": end_angle},
        )
        return eid

    def add_constraint(
        self,
        constraint_type: str,
        entity_ids: list[str],
        value: Optional[float] = None,
    ) -> str:
        """Add a geometric or dimensional constraint. Returns constraint ID."""
        for eid in entity_ids:
            if eid not in self.entities:
                raise KeyError(f"Entity '{eid}' not found in sketch")
        cid = str(uuid.uuid4())
        self.constraints[cid] = Constraint(
            id=cid,
            constraint_type=constraint_type,
            entity_ids=entity_ids,
            value=value,
        )
        return cid

    def remove_constraint(self, constraint_id: str) -> None:
        if constraint_id not in self.constraints:
            raise KeyError(f"Constraint '{constraint_id}' not found")
        del self.constraints[constraint_id]

    def close(self) -> None:
        """Finalize sketch for feature operations."""
        self.closed = True

    def entity_count(self) -> int:
        return len(self.entities)

    def constraint_count(self) -> int:
        return len(self.constraints)
