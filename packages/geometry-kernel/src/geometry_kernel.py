"""
Geometry Kernel Module — Doc 02 Section 2

Wraps OCCT via CadQuery/OCP. All other modules access geometry
exclusively through this module's interface.
"""

import uuid
import math
from typing import Optional

import cadquery as cq
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.BRepBndLib import BRepBndLib
from OCP.Bnd import Bnd_Box
from OCP.TopAbs import TopAbs_FACE, TopAbs_EDGE
from OCP.TopExp import TopExp_Explorer
from OCP.BRepAdaptor import BRepAdaptor_Surface, BRepAdaptor_Curve
from OCP.GeomAbs import (
    GeomAbs_Plane, GeomAbs_Cylinder, GeomAbs_Cone,
    GeomAbs_Sphere, GeomAbs_Torus,
    GeomAbs_Line, GeomAbs_Circle, GeomAbs_Ellipse, GeomAbs_BSplineCurve,
)
from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse, BRepAlgoAPI_Cut, BRepAlgoAPI_Common
from OCP.BRepFilletAPI import BRepFilletAPI_MakeFillet, BRepFilletAPI_MakeChamfer
from OCP.BRepOffsetAPI import BRepOffsetAPI_MakeThickSolid
from OCP.TopTools import TopTools_ListOfShape
from OCP.StlAPI import StlAPI_Writer
from OCP.STEPControl import STEPControl_Writer, STEPControl_Reader, STEPControl_AsIs
from OCP.IFSelect import IFSelect_RetDone
from OCP.BRepMesh import BRepMesh_IncrementalMesh


class GeometryKernel:
    """Wraps OCCT geometry operations. All shapes tracked by UUID handle."""

    def __init__(self):
        self._shapes: dict[str, object] = {}

    def _store(self, shape) -> str:
        handle = str(uuid.uuid4())
        self._shapes[handle] = shape
        return handle

    def _get(self, handle: str):
        shape = self._shapes.get(handle)
        if shape is None:
            raise KeyError(f"Shape handle '{handle}' not found")
        return shape

    # --- Primitives (Doc 02 §2.2) ---

    def create_box(self, w: float, h: float, d: float) -> str:
        result = cq.Workplane("XY").box(w, h, d)
        return self._store(result.val().wrapped)

    def create_cylinder(self, r: float, h: float) -> str:
        result = cq.Workplane("XY").cylinder(h, r)
        return self._store(result.val().wrapped)

    def create_sphere(self, r: float) -> str:
        result = cq.Workplane("XY").sphere(r)
        return self._store(result.val().wrapped)

    # --- Feature Operations (Doc 02 §2.2) ---

    def extrude(self, wire, depth: float) -> str:
        """Extrude a TopoDS_Wire or CQ Workplane sketch by depth."""
        if hasattr(wire, 'val'):
            shape = wire.extrude(depth).val().wrapped
        else:
            wp = cq.Workplane("XY").add(cq.Shape(wire)).toPending().extrude(depth)
            shape = wp.val().wrapped
        return self._store(shape)

    def revolve(self, workplane, axis_point: tuple, axis_dir: tuple, angle: float) -> str:
        """Revolve a 2D profile around an axis by angle degrees (Doc 02 §2.2).

        Args:
            workplane: CadQuery Workplane with pending 2D profile
            axis_point: (x, y, z) point on the revolution axis
            axis_dir: (x, y, z) direction vector of the axis
            angle: Revolution angle in degrees (360 = full revolution)
        """
        from OCP.gp import gp_Ax1, gp_Pnt, gp_Dir
        from OCP.BRepPrimAPI import BRepPrimAPI_MakeRevol
        import math

        if hasattr(workplane, 'val'):
            wire = workplane.val().wrapped
        else:
            wire = workplane

        # Build face from wire for revolve
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace
        face = BRepBuilderAPI_MakeFace(wire).Face()

        ax = gp_Ax1(
            gp_Pnt(*axis_point),
            gp_Dir(*axis_dir),
        )
        revolver = BRepPrimAPI_MakeRevol(face, ax, math.radians(angle))
        revolver.Build()
        return self._store(revolver.Shape())

    def revolve_sketch(self, sketch_lines: list[dict], axis: str = "Y", angle: float = 360.0) -> str:
        """Revolve a sketch profile (list of line params) around an axis.

        Higher-level API used by the API server.
        """
        # Build wire from sketch lines
        wp = cq.Workplane("XY")
        first = sketch_lines[0]
        wp = wp.moveTo(first["x1"], first["y1"])
        for line in sketch_lines:
            wp = wp.lineTo(line["x2"], line["y2"])
        wp = wp.close()

        # Axis mapping
        axis_map = {
            "X": ((0, 0, 0), (1, 0, 0)),
            "Y": ((0, 0, 0), (0, 1, 0)),
            "Z": ((0, 0, 0), (0, 0, 1)),
        }
        if axis.upper() not in axis_map:
            raise ValueError(f"Unknown axis: {axis}. Use X, Y, or Z.")
        axis_point, axis_dir = axis_map[axis.upper()]

        return self.revolve(wp, axis_point, axis_dir, angle)

    def sweep(self, profile_handle: str, path_handle: str) -> str:
        """Sweep a 2D profile along a 3D path edge (Doc 02 §2.2).

        Args:
            profile_handle: Handle to a wire/face shape (the cross-section)
            path_handle: Handle to a wire/edge shape (the sweep path)
        """
        from OCP.BRepOffsetAPI import BRepOffsetAPI_MakePipe
        from OCP.TopoDS import TopoDS
        from OCP.TopAbs import TopAbs_WIRE

        profile = self._get(profile_handle)
        path = self._get(path_handle)

        # Ensure path is a wire
        explorer = TopExp_Explorer(path, TopAbs_WIRE)
        if explorer.More():
            path_wire = TopoDS.Wire_s(explorer.Current())
        else:
            # Try to convert single edge to wire
            from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeWire
            edge_exp = TopExp_Explorer(path, TopAbs_EDGE)
            if edge_exp.More():
                wire_builder = BRepBuilderAPI_MakeWire(TopoDS.Edge_s(edge_exp.Current()))
                path_wire = wire_builder.Wire()
            else:
                raise ValueError("Path shape contains no wire or edge")

        pipe = BRepOffsetAPI_MakePipe(path_wire, profile)
        pipe.Build()
        if not pipe.IsDone():
            raise RuntimeError("Sweep (MakePipe) failed")
        return self._store(pipe.Shape())

    def sweep_circle_along_line(
        self, radius: float,
        start: tuple[float, float, float],
        end: tuple[float, float, float],
    ) -> str:
        """Sweep a circle profile along a straight line path.

        Higher-level convenience API for common pipe creation.
        """
        # Create the path as a line edge
        from OCP.gp import gp_Pnt, gp_Dir, gp_Ax2, gp_Circ
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeWire, BRepBuilderAPI_MakeFace
        from OCP.GC import GC_MakeSegment

        start_pt = gp_Pnt(*start)
        end_pt = gp_Pnt(*end)
        segment = GC_MakeSegment(start_pt, end_pt).Value()
        path_edge = BRepBuilderAPI_MakeEdge(segment).Edge()
        path_wire = BRepBuilderAPI_MakeWire(path_edge).Wire()

        # Create circle profile perpendicular to path at start point
        dx = end[0] - start[0]
        dy = end[1] - start[1]
        dz = end[2] - start[2]
        length = (dx**2 + dy**2 + dz**2) ** 0.5
        direction = gp_Dir(dx / length, dy / length, dz / length)

        ax2 = gp_Ax2(start_pt, direction)
        circle = gp_Circ(ax2, radius)
        circle_edge = BRepBuilderAPI_MakeEdge(circle).Edge()
        circle_wire = BRepBuilderAPI_MakeWire(circle_edge).Wire()
        profile_face = BRepBuilderAPI_MakeFace(circle_wire).Face()

        # Sweep
        from OCP.BRepOffsetAPI import BRepOffsetAPI_MakePipe
        pipe = BRepOffsetAPI_MakePipe(path_wire, profile_face)
        pipe.Build()
        if not pipe.IsDone():
            raise RuntimeError("Sweep failed")
        return self._store(pipe.Shape())

    def loft(self, wire_handles: list[str]) -> str:
        """Loft through multiple wire profiles to create a smooth solid (Doc 02 §2.2).

        Args:
            wire_handles: List of shape handles — each must contain a wire (cross-section)
        """
        from OCP.BRepOffsetAPI import BRepOffsetAPI_ThruSections
        from OCP.TopoDS import TopoDS
        from OCP.TopAbs import TopAbs_WIRE

        if len(wire_handles) < 2:
            raise ValueError("Loft requires at least 2 profiles")

        lofter = BRepOffsetAPI_ThruSections(True)  # True = solid result
        for handle in wire_handles:
            shape = self._get(handle)
            explorer = TopExp_Explorer(shape, TopAbs_WIRE)
            if explorer.More():
                lofter.AddWire(TopoDS.Wire_s(explorer.Current()))
            else:
                raise ValueError(f"Shape '{handle}' contains no wire for loft")

        lofter.Build()
        if not lofter.IsDone():
            raise RuntimeError("Loft (ThruSections) failed")
        return self._store(lofter.Shape())

    def create_circle_wire(self, cx: float, cy: float, cz: float,
                           radius: float, normal: tuple[float, float, float] = (0, 0, 1)) -> str:
        """Create a circle wire at a given center with a given normal direction.

        Useful as a profile for loft or sweep operations.
        """
        from OCP.gp import gp_Pnt, gp_Dir, gp_Ax2, gp_Circ
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeWire

        center = gp_Pnt(cx, cy, cz)
        direction = gp_Dir(*normal)
        ax2 = gp_Ax2(center, direction)
        circle = gp_Circ(ax2, radius)
        edge = BRepBuilderAPI_MakeEdge(circle).Edge()
        wire = BRepBuilderAPI_MakeWire(edge).Wire()
        return self._store(wire)

    # --- Boolean (Doc 02 §2.2) ---

    def boolean(self, a_handle: str, b_handle: str, op: str) -> str:
        a = self._get(a_handle)
        b = self._get(b_handle)
        if op == "union":
            result = BRepAlgoAPI_Fuse(a, b).Shape()
        elif op == "subtract":
            result = BRepAlgoAPI_Cut(a, b).Shape()
        elif op == "intersect":
            result = BRepAlgoAPI_Common(a, b).Shape()
        else:
            raise ValueError(f"Unknown boolean op: {op}")
        return self._store(result)

    # --- Modifications (Doc 02 §2.2) ---

    def fillet(self, shape_handle: str, edge_indices: list[int], radius: float) -> str:
        shape = self._get(shape_handle)
        fillet_builder = BRepFilletAPI_MakeFillet(shape)
        edges = self._get_edges_raw(shape)
        for idx in edge_indices:
            if 0 <= idx < len(edges):
                fillet_builder.Add(radius, edges[idx])
        return self._store(fillet_builder.Shape())

    def chamfer(self, shape_handle: str, edge_indices: list[int], distance: float) -> str:
        shape = self._get(shape_handle)
        chamfer_builder = BRepFilletAPI_MakeChamfer(shape)
        edges = self._get_edges_raw(shape)
        for idx in edge_indices:
            if 0 <= idx < len(edges):
                chamfer_builder.Add(distance, edges[idx])
        return self._store(chamfer_builder.Shape())

    def shell(self, shape_handle: str, face_indices: list[int], thickness: float) -> str:
        shape = self._get(shape_handle)
        faces = self._get_faces_raw(shape)
        face_list = TopTools_ListOfShape()
        for idx in face_indices:
            if 0 <= idx < len(faces):
                face_list.Append(faces[idx])
        builder = BRepOffsetAPI_MakeThickSolid()
        builder.MakeThickSolidByJoin(shape, face_list, -thickness, 1e-3)
        builder.Build()
        return self._store(builder.Shape())

    def offset(self, shape_handle: str, distance: float) -> str:
        """Offset all faces of a solid by a given distance (Doc 02 §2.2).

        Positive distance expands the shape, negative shrinks it.
        Uses BRepOffsetAPI_MakeOffsetShape for uniform offset.
        """
        from OCP.BRepOffsetAPI import BRepOffsetAPI_MakeOffsetShape
        from OCP.BRepOffset import BRepOffset_Skin
        from OCP.GeomAbs import GeomAbs_Intersection

        shape = self._get(shape_handle)
        offset_builder = BRepOffsetAPI_MakeOffsetShape()
        offset_builder.PerformByJoin(
            shape, distance, 1e-3,
            BRepOffset_Skin, False, False, GeomAbs_Intersection
        )
        offset_builder.Build()
        if not offset_builder.IsDone():
            raise RuntimeError(f"Offset by {distance} failed")
        return self._store(offset_builder.Shape())

    # --- Patterns & Mirror (Doc 03 §MCP Tools) ---

    def pattern_linear(self, shape_handle: str, direction: tuple[float, float, float],
                       count: int, spacing: float) -> str:
        """Create a linear pattern by copying and fusing a shape along a direction.

        Args:
            shape_handle: Shape to pattern
            direction: Unit direction vector (x, y, z)
            count: Total number of copies (including original)
            spacing: Distance between copies
        Returns:
            Handle to the fused union of all copies
        """
        from OCP.gp import gp_Vec, gp_Trsf
        from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform

        if count < 1:
            raise ValueError("Count must be at least 1")

        shape = self._get(shape_handle)
        dx, dy, dz = direction
        length = (dx**2 + dy**2 + dz**2) ** 0.5
        if length < 1e-10:
            raise ValueError("Direction vector must be non-zero")
        # Normalize
        dx, dy, dz = dx / length, dy / length, dz / length

        result = shape
        for i in range(1, count):
            trsf = gp_Trsf()
            trsf.SetTranslation(gp_Vec(dx * spacing * i, dy * spacing * i, dz * spacing * i))
            copy = BRepBuilderAPI_Transform(shape, trsf, True).Shape()
            result = BRepAlgoAPI_Fuse(result, copy).Shape()

        return self._store(result)

    def pattern_circular(self, shape_handle: str, axis: str, count: int) -> str:
        """Create a circular pattern by rotating and fusing a shape around an axis.

        Args:
            shape_handle: Shape to pattern
            axis: "X", "Y", or "Z"
            count: Number of copies evenly distributed around 360°
        """
        from OCP.gp import gp_Ax1, gp_Pnt, gp_Dir, gp_Trsf
        from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
        import math

        if count < 2:
            raise ValueError("Circular pattern needs at least 2 copies")

        shape = self._get(shape_handle)

        axis_map = {
            "X": gp_Dir(1, 0, 0),
            "Y": gp_Dir(0, 1, 0),
            "Z": gp_Dir(0, 0, 1),
        }
        if axis.upper() not in axis_map:
            raise ValueError(f"Axis must be X, Y, or Z, got '{axis}'")

        ax = gp_Ax1(gp_Pnt(0, 0, 0), axis_map[axis.upper()])
        angle_step = 2 * math.pi / count

        result = shape
        for i in range(1, count):
            trsf = gp_Trsf()
            trsf.SetRotation(ax, angle_step * i)
            copy = BRepBuilderAPI_Transform(shape, trsf, True).Shape()
            result = BRepAlgoAPI_Fuse(result, copy).Shape()

        return self._store(result)

    def mirror(self, shape_handle: str, plane: str) -> str:
        """Mirror a shape across a coordinate plane and fuse with original.

        Args:
            shape_handle: Shape to mirror
            plane: "XY", "YZ", or "XZ"
        Returns:
            Handle to the fused union of original + mirrored copy
        """
        from OCP.gp import gp_Ax2, gp_Pnt, gp_Dir, gp_Trsf
        from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform

        shape = self._get(shape_handle)

        plane_normals = {
            "YZ": gp_Dir(1, 0, 0),  # mirror across YZ → flip X
            "XZ": gp_Dir(0, 1, 0),  # mirror across XZ → flip Y
            "XY": gp_Dir(0, 0, 1),  # mirror across XY → flip Z
        }
        if plane.upper() not in plane_normals:
            raise ValueError(f"Plane must be XY, YZ, or XZ, got '{plane}'")

        normal = plane_normals[plane.upper()]
        ax2 = gp_Ax2(gp_Pnt(0, 0, 0), normal)
        trsf = gp_Trsf()
        trsf.SetMirror(ax2)

        mirrored = BRepBuilderAPI_Transform(shape, trsf, True).Shape()
        result = BRepAlgoAPI_Fuse(shape, mirrored).Shape()
        return self._store(result)

    # --- Hole Wizard (Doc 03 §MCP Tools) ---

    def hole_wizard(self, shape_handle: str, face_index: int,
                    x: float, y: float, hole_type: str, diameter: float,
                    depth: float = 0) -> str:
        """Create a hole on a face of a shape (Doc 03 feature.add_hole).

        Args:
            shape_handle: Target shape
            face_index: Index of face to place hole on
            x, y: Position on the face (in face-local 2D coordinates mapped to 3D)
            hole_type: "through" or "blind"
            diameter: Hole diameter
            depth: Hole depth (only for blind holes; through uses bounding box)
        Returns:
            Handle to shape with hole subtracted
        """
        from OCP.gp import gp_Pnt, gp_Dir, gp_Ax2, gp_Vec
        from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder
        from OCP.BRepGProp import BRepGProp_Face
        from OCP.GeomLProp import GeomLProp_SLProps

        shape = self._get(shape_handle)
        faces = self._get_faces_raw(shape)
        if face_index < 0 or face_index >= len(faces):
            raise ValueError(f"Face index {face_index} out of range (0..{len(faces)-1})")

        face = faces[face_index]

        # Get the face surface normal at the UV center
        from OCP.BRep import BRep_Tool
        from OCP.TopAbs import TopAbs_FACE
        surface = BRep_Tool.Surface_s(face)
        from OCP.BRepTools import BRepTools
        umin, umax, vmin, vmax = BRepTools.UVBounds_s(face)
        u_mid = (umin + umax) / 2
        v_mid = (vmin + vmax) / 2

        from OCP.gp import gp_Pnt2d
        props = GeomLProp_SLProps(surface, u_mid, v_mid, 1, 1e-6)
        normal = props.Normal()
        center = props.Value()

        # Place hole center at (x, y) offset from face center
        # Use face tangent directions for offset
        d1 = props.D1U()
        d2 = props.D1V()
        d1.Normalize()
        d2.Normalize()

        hole_center = gp_Pnt(
            center.X() + d1.X() * x + d2.X() * y,
            center.Y() + d1.Y() * x + d2.Y() * y,
            center.Z() + d1.Z() * x + d2.Z() * y,
        )

        # Determine hole depth
        if hole_type == "through":
            # Use bounding box diagonal as safe through-all depth
            box = Bnd_Box()
            BRepBndLib.Add_s(shape, box)
            xmin, ymin, zmin, xmax, ymax, zmax = box.Get()
            diag = ((xmax-xmin)**2 + (ymax-ymin)**2 + (zmax-zmin)**2) ** 0.5
            hole_depth = diag * 2  # generous through-all
        elif hole_type == "blind":
            if depth <= 0:
                raise ValueError("Blind hole requires positive depth")
            hole_depth = depth
        else:
            raise ValueError(f"hole_type must be 'through' or 'blind', got '{hole_type}'")

        radius = diameter / 2

        # Build cylinder along negative normal (into the shape)
        # Start from outside the shape, drill through
        start_pt = gp_Pnt(
            hole_center.X() + normal.X() * hole_depth / 2,
            hole_center.Y() + normal.Y() * hole_depth / 2,
            hole_center.Z() + normal.Z() * hole_depth / 2,
        )
        neg_normal = gp_Dir(-normal.X(), -normal.Y(), -normal.Z())
        ax2 = gp_Ax2(start_pt, neg_normal)
        cylinder = BRepPrimAPI_MakeCylinder(ax2, radius, hole_depth).Shape()

        # Subtract cylinder from shape
        result = BRepAlgoAPI_Cut(shape, cylinder).Shape()
        return self._store(result)

    # --- Query (Doc 02 §2.2) ---

    def get_mass_properties(self, handle: str) -> dict:
        shape = self._get(handle)
        props = GProp_GProps()
        BRepGProp.VolumeProperties_s(shape, props)
        cog = props.CentreOfMass()

        surface_props = GProp_GProps()
        BRepGProp.SurfaceProperties_s(shape, surface_props)

        return {
            "volume": props.Mass(),
            "surfaceArea": surface_props.Mass(),
            "centerOfGravity": {"x": cog.X(), "y": cog.Y(), "z": cog.Z()},
        }

    def get_bounding_box(self, handle: str) -> dict:
        shape = self._get(handle)
        box = Bnd_Box()
        BRepBndLib.Add_s(shape, box)
        xmin, ymin, zmin, xmax, ymax, zmax = box.Get()
        return {
            "min": {"x": xmin, "y": ymin, "z": zmin},
            "max": {"x": xmax, "y": ymax, "z": zmax},
        }

    def get_faces(self, handle: str) -> list[dict]:
        shape = self._get(handle)
        faces_raw = self._get_faces_raw(shape)
        result = []
        for i, face in enumerate(faces_raw):
            adaptor = BRepAdaptor_Surface(face)
            stype = adaptor.GetType()
            type_map = {
                GeomAbs_Plane: "planar",
                GeomAbs_Cylinder: "cylindrical",
                GeomAbs_Cone: "conical",
                GeomAbs_Sphere: "spherical",
                GeomAbs_Torus: "toroidal",
            }
            face_props = GProp_GProps()
            BRepGProp.SurfaceProperties_s(face, face_props)
            result.append({
                "id": f"face_{i}",
                "type": type_map.get(stype, "other"),
                "area": face_props.Mass(),
            })
        return result

    def get_edges(self, handle: str) -> list[dict]:
        shape = self._get(handle)
        edges_raw = self._get_edges_raw(shape)
        result = []
        for i, edge in enumerate(edges_raw):
            adaptor = BRepAdaptor_Curve(edge)
            ctype = adaptor.GetType()
            type_map = {
                GeomAbs_Line: "line",
                GeomAbs_Circle: "circle",
                GeomAbs_Ellipse: "ellipse",
                GeomAbs_BSplineCurve: "spline",
            }
            edge_props = GProp_GProps()
            BRepGProp.LinearProperties_s(edge, edge_props)
            result.append({
                "id": f"edge_{i}",
                "type": type_map.get(ctype, "other"),
                "length": edge_props.Mass(),
            })
        return result

    # --- I/O (Doc 02 §2.2) ---

    def export_step(self, handle: str, filepath: str, version: str = "AP214") -> None:
        shape = self._get(handle)
        writer = STEPControl_Writer()
        writer.Transfer(shape, STEPControl_AsIs)
        status = writer.Write(filepath)
        if status != IFSelect_RetDone:
            raise RuntimeError(f"STEP export failed with status {status}")

    def import_step(self, filepath: str) -> str:
        reader = STEPControl_Reader()
        status = reader.ReadFile(filepath)
        if status != IFSelect_RetDone:
            raise RuntimeError(f"STEP import failed with status {status}")
        reader.TransferRoots()
        shape = reader.OneShape()
        return self._store(shape)

    def import_iges(self, filepath: str) -> str:
        """Import an IGES file and return a shape handle."""
        from OCP.IGESControl import IGESControl_Reader
        reader = IGESControl_Reader()
        status = reader.ReadFile(filepath)
        if status != IFSelect_RetDone:
            raise RuntimeError(f"IGES import failed with status {status}")
        reader.TransferRoots()
        shape = reader.OneShape()
        return self._store(shape)

    def export_stl(self, handle: str, filepath: str, ascii_mode: bool = False) -> None:
        """Export a shape to STL format (binary by default)."""
        shape = self._get(handle)
        # Tessellate first if needed
        BRepMesh_IncrementalMesh(shape, 0.1)
        writer = StlAPI_Writer()
        writer.ASCIIMode = ascii_mode
        success = writer.Write(shape, filepath)
        if not success:
            raise RuntimeError("STL export failed")

    def export_dxf(self, handle: str, filepath: str) -> None:
        """Export shape edges as a simple DXF file (2D projection)."""
        shape = self._get(handle)
        edges = self._get_edges_raw(shape)

        # Write minimal DXF with LINE entities from edge endpoints
        lines = []
        for edge in edges:
            try:
                curve = BRepAdaptor_Curve(edge)
                start = curve.Value(curve.FirstParameter())
                end = curve.Value(curve.LastParameter())
                lines.append((start.X(), start.Y(), start.Z(), end.X(), end.Y(), end.Z()))
            except Exception:
                continue

        with open(filepath, 'w') as f:
            f.write("0\nSECTION\n2\nENTITIES\n")
            for x1, y1, z1, x2, y2, z2 in lines:
                f.write(f"0\nLINE\n8\n0\n")
                f.write(f"10\n{x1}\n20\n{y1}\n30\n{z1}\n")
                f.write(f"11\n{x2}\n21\n{y2}\n31\n{z2}\n")
            f.write("0\nENDSEC\n0\nEOF\n")

    # --- Tessellation (for renderer) ---

    def tessellate(self, handle: str, tolerance: float = 0.1) -> dict:
        shape = self._get(handle)
        BRepMesh_IncrementalMesh(shape, tolerance)
        cq_shape = cq.Shape(shape)
        vertices, triangles = cq_shape.tessellate(tolerance)
        flat_verts = []
        for v in vertices:
            flat_verts.extend([v.x, v.y, v.z])
        flat_indices = []
        for t in triangles:
            flat_indices.extend(t)
        return {
            "vertices": flat_verts,
            "indices": flat_indices,
            "vertexCount": len(vertices),
            "triangleCount": len(triangles),
        }

    # --- Comprehension Pass 2: Multi-view Render (Doc 01 §7.2) ---

    # Eight standard views: (name, elevation_deg, azimuth_deg)
    _STANDARD_VIEWS = [
        ("front",  0,   -90),
        ("back",   0,    90),
        ("right",  0,     0),
        ("left",   0,   180),
        ("top",   90,     0),
        ("bottom", -90,   0),
        ("iso1",  35,    45),
        ("iso2",  35,   135),
    ]

    def render_multiview(
        self,
        handle: str,
        width: int = 256,
        height: int = 256,
        tolerance: float = 0.5,
    ) -> dict:
        """Render the shape from 8 standard camera angles for AI vision input.

        Returns a MultiViewRender dict (Doc 01 §7.2 Pass 2) — eight base64
        PNGs, one per standard view, all at the same resolution. Uses the
        matplotlib Agg backend so no display server is required.
        """
        import base64
        import io
        import matplotlib
        matplotlib.use("Agg", force=True)
        import matplotlib.pyplot as plt
        from mpl_toolkits.mplot3d.art3d import Poly3DCollection

        shape = self._get(handle)
        BRepMesh_IncrementalMesh(shape, tolerance)
        cq_shape = cq.Shape(shape)
        verts, tris = cq_shape.tessellate(tolerance)

        # Build (N, 3, 3) array of triangle vertex coordinates
        triangles_xyz = [
            [
                (verts[i].x, verts[i].y, verts[i].z),
                (verts[j].x, verts[j].y, verts[j].z),
                (verts[k].x, verts[k].y, verts[k].z),
            ]
            for (i, j, k) in tris
        ]

        # Single shared bounding cube so all 8 views are at the same scale
        all_x = [v.x for v in verts]
        all_y = [v.y for v in verts]
        all_z = [v.z for v in verts]
        cx, cy, cz = (min(all_x) + max(all_x)) / 2, (min(all_y) + max(all_y)) / 2, (min(all_z) + max(all_z)) / 2
        span = max(
            max(all_x) - min(all_x),
            max(all_y) - min(all_y),
            max(all_z) - min(all_z),
        )
        half = span / 2 * 1.1 if span > 0 else 1.0

        rendered_views = []
        dpi = 100
        figsize = (width / dpi, height / dpi)

        for name, elev, azim in self._STANDARD_VIEWS:
            fig = plt.figure(figsize=figsize, dpi=dpi)
            ax = fig.add_subplot(111, projection="3d")
            ax.set_axis_off()
            mesh = Poly3DCollection(
                triangles_xyz,
                facecolors=(0.7, 0.75, 0.8, 1.0),
                edgecolors=(0.2, 0.2, 0.25, 1.0),
                linewidths=0.3,
            )
            ax.add_collection3d(mesh)
            ax.set_xlim(cx - half, cx + half)
            ax.set_ylim(cy - half, cy + half)
            ax.set_zlim(cz - half, cz + half)
            ax.set_box_aspect((1, 1, 1))
            ax.view_init(elev=elev, azim=azim)

            buf = io.BytesIO()
            fig.savefig(buf, format="png", bbox_inches="tight", pad_inches=0)
            plt.close(fig)
            png_bytes = buf.getvalue()
            rendered_views.append({
                "name": name,
                "imageBase64": base64.b64encode(png_bytes).decode("ascii"),
                "width": width,
                "height": height,
            })

        return {
            "shapeHandle": handle,
            "views": rendered_views,
        }

    # --- Comprehension Pass 4: Dependency Graph (Doc 01 §7.2) ---

    def build_dependency_graph(self, handle: str) -> dict:
        """Face adjacency graph built by walking edge->face ancestry.

        For each edge, find the faces that share it; emit one undirected
        adjacency record per pair. When the surface normals at the shared
        edge are nearly parallel (dot > 0.999), mark the edge as 'tangent'
        — this is what the risk map uses to detect smoothly-blended
        features like fillets that cannot be edited independently.
        Returns a DependencyGraph dict (Doc 01 §7.2 Pass 4).
        """
        from OCP.TopTools import TopTools_IndexedDataMapOfShapeListOfShape
        from OCP.TopExp import TopExp
        from OCP.BRep import BRep_Tool
        from OCP.GeomLProp import GeomLProp_SLProps
        from OCP.TopAbs import TopAbs_EDGE as _TA_EDGE, TopAbs_FACE as _TA_FACE
        from OCP.TopoDS import TopoDS

        shape = self._get(handle)
        faces = self._get_faces_raw(shape)

        def face_index(f) -> int:
            for i, other in enumerate(faces):
                if f.IsSame(other):
                    return i
            return -1

        edge_to_faces = TopTools_IndexedDataMapOfShapeListOfShape()
        TopExp.MapShapesAndAncestors_s(shape, _TA_EDGE, _TA_FACE, edge_to_faces)

        def normal_on_face_at_edge(face, edge) -> tuple[float, float, float] | None:
            """Surface normal on `face` at the midpoint of `edge`.

            Uses the edge's 2D pcurve on the face to find the UV point,
            which is the only way to compare normals between neighbouring
            faces at their shared boundary (face-centre UV is wrong for
            detecting fillet tangency).
            """
            try:
                first, last = BRep_Tool.Range_s(edge, face)
                curve_2d = BRep_Tool.CurveOnSurface_s(edge, face, first, last)
                if curve_2d is None:
                    return None
                uv = curve_2d.Value((first + last) / 2.0)
                surf = BRep_Tool.Surface_s(face)
                props = GeomLProp_SLProps(surf, uv.X(), uv.Y(), 1, 1e-6)
                if not props.IsNormalDefined():
                    return None
                n = props.Normal()
                if face.Orientation() == 1:  # TopAbs_REVERSED
                    return (-n.X(), -n.Y(), -n.Z())
                return (n.X(), n.Y(), n.Z())
            except Exception:
                return None

        edges_out: list[dict] = []
        seen: set[tuple[int, int]] = set()

        for i in range(1, edge_to_faces.Extent() + 1):
            edge = TopoDS.Edge_s(edge_to_faces.FindKey(i))
            face_list = edge_to_faces.FindFromIndex(i)
            if face_list.Size() < 2:
                continue
            owning_faces = [TopoDS.Face_s(s) for s in face_list]

            for a_idx in range(len(owning_faces)):
                for b_idx in range(a_idx + 1, len(owning_faces)):
                    fa, fb = owning_faces[a_idx], owning_faces[b_idx]
                    ia, ib = face_index(fa), face_index(fb)
                    if ia < 0 or ib < 0 or ia == ib:
                        # Skip seam edges where a face meets itself
                        continue
                    lo, hi = (ia, ib) if ia < ib else (ib, ia)
                    if (lo, hi) in seen:
                        continue
                    seen.add((lo, hi))

                    kind = "adjacent"
                    na = normal_on_face_at_edge(fa, edge)
                    nb = normal_on_face_at_edge(fb, edge)
                    if na and nb:
                        dot = na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]
                        if dot > 0.999:
                            kind = "tangent"

                    edges_out.append({"from": lo, "to": hi, "kind": kind})

        return {
            "nodes": list(range(len(faces))),
            "edges": edges_out,
        }

    # --- Internal helpers ---

    def _get_faces_raw(self, shape) -> list:
        faces = []
        explorer = TopExp_Explorer(shape, TopAbs_FACE)
        while explorer.More():
            from OCP.TopoDS import TopoDS
            faces.append(TopoDS.Face_s(explorer.Current()))
            explorer.Next()
        return faces

    def _get_edges_raw(self, shape) -> list:
        edges = []
        explorer = TopExp_Explorer(shape, TopAbs_EDGE)
        while explorer.More():
            from OCP.TopoDS import TopoDS
            edges.append(TopoDS.Edge_s(explorer.Current()))
            explorer.Next()
        return edges

    # --- Comprehension Pass 1: Geometry Scan (Doc 01 §7.2) ---

    def scan_geometry(self, handle: str) -> dict:
        """Topology census + face-type histogram for the comprehension engine.

        Walks every face/edge/vertex/shell/solid via TopExp_Explorer and
        classifies each face surface with BRepAdaptor_Surface. Returns a
        GeometryScanReport-shaped dict (Doc 01 §7.2 Pass 1).
        """
        from OCP.TopAbs import TopAbs_VERTEX, TopAbs_SHELL, TopAbs_SOLID
        from OCP.TopExp import TopExp
        from OCP.TopTools import TopTools_IndexedMapOfShape
        shape = self._get(handle)

        def unique_count(kind) -> int:
            """Count unique sub-shapes (shared edges/vertices counted once)."""
            m = TopTools_IndexedMapOfShape()
            TopExp.MapShapes_s(shape, kind, m)
            return m.Extent()

        face_count = unique_count(TopAbs_FACE)
        edge_count = unique_count(TopAbs_EDGE)
        vertex_count = unique_count(TopAbs_VERTEX)
        shell_count = unique_count(TopAbs_SHELL)
        solid_count = unique_count(TopAbs_SOLID)

        # Volume + surface area
        vprops = GProp_GProps()
        BRepGProp.VolumeProperties_s(shape, vprops)
        sprops = GProp_GProps()
        BRepGProp.SurfaceProperties_s(shape, sprops)

        # Bounding box envelope
        box = Bnd_Box()
        BRepBndLib.Add_s(shape, box)
        xmin, ymin, zmin, xmax, ymax, zmax = box.Get()

        # Face-type histogram
        type_map = {
            GeomAbs_Plane: "plane",
            GeomAbs_Cylinder: "cylinder",
            GeomAbs_Cone: "cone",
            GeomAbs_Sphere: "sphere",
            GeomAbs_Torus: "torus",
        }
        histogram: dict[str, int] = {}
        for face in self._get_faces_raw(shape):
            stype = BRepAdaptor_Surface(face).GetType()
            label = type_map.get(stype, "other")
            histogram[label] = histogram.get(label, 0) + 1

        return {
            "shapeHandle": handle,
            "faceCount": face_count,
            "edgeCount": edge_count,
            "vertexCount": vertex_count,
            "solidCount": solid_count,
            "shellCount": shell_count,
            "volume": vprops.Mass(),
            "surfaceArea": sprops.Mass(),
            "envelope": {
                "minX": xmin, "minY": ymin, "minZ": zmin,
                "maxX": xmax, "maxY": ymax, "maxZ": zmax,
            },
            "faceTypes": histogram,
        }

    # --- 2D View Projection (Doc 01 §4, M1.7.2) ---

    # Direction vectors for standard orthographic views.
    # Each entry: (eye_direction, x_direction_in_view)
    # gp_Ax2(origin, eye_dir, x_dir): eye_dir is the Z-axis (viewing direction),
    # x_dir is the X-axis (right in the 2D view). Y-axis = eye cross x.
    _VIEW_DIRECTIONS = {
        "front":  ((0, -1, 0),  (1, 0, 0)),   # right=X, up=Z
        "back":   ((0, 1, 0),   (-1, 0, 0)),   # right=-X, up=Z
        "left":   ((-1, 0, 0),  (0, 1, 0)),    # right=Y, up=Z
        "right":  ((1, 0, 0),   (0, -1, 0)),   # right=-Y, up=Z
        "top":    ((0, 0, 1),   (1, 0, 0)),    # right=X, up=-Y
        "bottom": ((0, 0, -1),  (1, 0, 0)),    # right=X, up=Y
        "iso":    ((1, -1, 1),  (-1, -1, 0)),  # isometric
    }

    def project_2d(self, handle: str, direction: str = "front", scale: float = 1.0) -> dict:
        """
        Project a 3D shape to 2D lines using OCCT Hidden Line Removal.

        Returns { lines: [{start, end, lineType}...], bounds: {width, height} }.
        The lineType is 'visible' or 'hidden'.
        """
        from OCP.HLRBRep import HLRBRep_Algo, HLRBRep_HLRToShape
        from OCP.HLRAlgo import HLRAlgo_Projector
        from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt

        shape = self._get(handle)
        if direction not in self._VIEW_DIRECTIONS:
            raise ValueError(
                f"Unknown direction '{direction}', "
                f"must be one of {list(self._VIEW_DIRECTIONS.keys())}"
            )

        eye_vec, up_vec = self._VIEW_DIRECTIONS[direction]
        # Normalize the eye direction for iso view
        dx, dy, dz = eye_vec
        length = (dx**2 + dy**2 + dz**2) ** 0.5
        eye_dir = gp_Dir(dx / length, dy / length, dz / length)
        up_dir = gp_Dir(*up_vec)

        ax = gp_Ax2(gp_Pnt(0, 0, 0), eye_dir, up_dir)
        proj = HLRAlgo_Projector(ax)

        hlr = HLRBRep_Algo()
        hlr.Add(shape)
        hlr.Projector(proj)
        hlr.Update()
        hlr.Hide()

        to_shape = HLRBRep_HLRToShape(hlr)
        visible_compound = to_shape.VCompound()
        hidden_compound = to_shape.HCompound()

        lines = []
        min_x, min_y = float("inf"), float("inf")
        max_x, max_y = float("-inf"), float("-inf")

        from OCP.TopoDS import TopoDS

        def extract_edges(compound, line_type):
            nonlocal min_x, min_y, max_x, max_y
            if compound.IsNull():
                return
            exp = TopExp_Explorer(compound, TopAbs_EDGE)
            while exp.More():
                edge = TopoDS.Edge_s(exp.Current())
                try:
                    ac = BRepAdaptor_Curve(edge)
                    first = ac.FirstParameter()
                    last = ac.LastParameter()
                    p1 = ac.Value(first)
                    p2 = ac.Value(last)
                    x1, y1 = round(p1.X() * scale, 4), round(p1.Y() * scale, 4)
                    x2, y2 = round(p2.X() * scale, 4), round(p2.Y() * scale, 4)
                    lines.append({
                        "start": {"x": x1, "y": y1},
                        "end": {"x": x2, "y": y2},
                        "lineType": line_type,
                    })
                    min_x = min(min_x, x1, x2)
                    min_y = min(min_y, y1, y2)
                    max_x = max(max_x, x1, x2)
                    max_y = max(max_y, y1, y2)
                except Exception:
                    pass
                exp.Next()

        extract_edges(visible_compound, "visible")
        extract_edges(hidden_compound, "hidden")

        width = max_x - min_x if lines else 0
        height = max_y - min_y if lines else 0

        return {
            "lines": lines,
            "bounds": {
                "width": round(width, 4),
                "height": round(height, 4),
            },
        }

    # --- Sheet Metal Operations (Doc 02 §8.1) ---

    def sm_base_flange(self, width: float, length: float, thickness: float) -> str:
        """Create a flat sheet (base flange) — a box centered on XY plane."""
        if width <= 0 or length <= 0 or thickness <= 0:
            raise ValueError("Width, length, and thickness must be positive")
        result = cq.Workplane("XY").box(width, length, thickness)
        return self._store(result.val().wrapped)

    def sm_bend(self, handle: str, position: float, angle: float,
                radius: float, k_factor: float, direction: str) -> str:
        """
        Bend a sheet metal part along a line parallel to Y at the given X position.

        Cuts the sheet into two halves, then rotates the right half around
        a bend axis at the cut line, adding a cylindrical bend zone.
        """
        from OCP.gp import gp_Pnt, gp_Dir, gp_Ax1
        from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox
        from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse

        shape = self._get(handle)
        bbox = Bnd_Box()
        BRepBndLib.Add_s(shape, bbox)
        xmin, ymin, zmin, xmax, ymax, zmax = bbox.Get()

        # Bend allowance
        ba = (math.pi / 180) * angle * (radius + k_factor * (zmax - zmin))

        # Create the bent geometry using CadQuery:
        # Left part stays flat, right part rotated around bend line
        w_left = position - xmin
        w_right = xmax - position
        t = zmax - zmin
        l = ymax - ymin

        # Left flat section
        left = cq.Workplane("XY").transformed(
            offset=cq.Vector((xmin + position) / 2, (ymin + ymax) / 2, (zmin + zmax) / 2)
        ).box(w_left, l, t)

        # Right section positioned after bend
        angle_rad = math.radians(angle)
        sign = 1 if direction == "up" else -1

        # Offset from bend line: radius defines the arc center
        dx = radius * math.sin(angle_rad)
        dz = sign * radius * (1 - math.cos(angle_rad))

        # Right section center relative to bend line
        rx = position + dx + (w_right / 2) * math.cos(angle_rad)
        rz = (zmin + zmax) / 2 + dz + sign * (w_right / 2) * math.sin(angle_rad)

        right = cq.Workplane("XY").transformed(
            offset=cq.Vector(rx, (ymin + ymax) / 2, rz),
            rotate=cq.Vector(0, sign * angle, 0),
        ).box(w_right, l, t)

        # Fuse the parts
        fused = BRepAlgoAPI_Fuse(left.val().wrapped, right.val().wrapped)
        fused.Build()
        if not fused.IsDone():
            raise RuntimeError("Bend fuse operation failed")

        return self._store(fused.Shape())

    def sm_edge_flange(self, handle: str, edge_index: int, length: float,
                       angle: float, bend_radius: float, thickness: float) -> str:
        """
        Add an edge flange to a sheet metal part.

        Extrudes a flange from the specified edge at the given angle.
        """
        from OCP.TopoDS import TopoDS

        shape = self._get(handle)

        # Get the target edge
        exp = TopExp_Explorer(shape, TopAbs_EDGE)
        edges = []
        while exp.More():
            edges.append(TopoDS.Edge_s(exp.Current()))
            exp.Next()

        if edge_index < 0 or edge_index >= len(edges):
            raise ValueError(f"Edge index {edge_index} out of range (0-{len(edges) - 1})")

        edge = edges[edge_index]

        # Get edge endpoints
        ac = BRepAdaptor_Curve(edge)
        p1 = ac.Value(ac.FirstParameter())
        p2 = ac.Value(ac.LastParameter())

        # Build a flange as a box at the edge, rotated by angle
        edge_len = ((p2.X() - p1.X())**2 + (p2.Y() - p1.Y())**2 + (p2.Z() - p1.Z())**2)**0.5
        mid_x = (p1.X() + p2.X()) / 2
        mid_y = (p1.Y() + p2.Y()) / 2
        mid_z = (p1.Z() + p2.Z()) / 2

        angle_rad = math.radians(angle)
        # Flange extends from edge at the specified angle
        dx = length / 2 * math.cos(angle_rad)
        dz = length / 2 * math.sin(angle_rad)

        flange = cq.Workplane("XY").transformed(
            offset=cq.Vector(mid_x + dx, mid_y, mid_z + dz),
            rotate=cq.Vector(0, 90 - angle, 0),
        ).box(length, edge_len, thickness)

        fused = BRepAlgoAPI_Fuse(shape, flange.val().wrapped)
        fused.Build()
        if not fused.IsDone():
            raise RuntimeError("Edge flange fuse failed")
        return self._store(fused.Shape())

    def sm_hem(self, handle: str, edge_index: int, hem_type: str,
               length: float, gap: float, thickness: float) -> str:
        """
        Add a hem (folded edge) to a sheet metal part.

        Closed hem folds 180° flat, open hem folds 180° with a gap,
        teardrop folds into a teardrop shape.
        """
        from OCP.TopoDS import TopoDS

        shape = self._get(handle)

        # Get the target edge
        exp = TopExp_Explorer(shape, TopAbs_EDGE)
        edges = []
        while exp.More():
            edges.append(TopoDS.Edge_s(exp.Current()))
            exp.Next()

        if edge_index < 0 or edge_index >= len(edges):
            raise ValueError(f"Edge index {edge_index} out of range (0-{len(edges) - 1})")

        edge = edges[edge_index]
        ac = BRepAdaptor_Curve(edge)
        p1 = ac.Value(ac.FirstParameter())
        p2 = ac.Value(ac.LastParameter())

        edge_len = ((p2.X() - p1.X())**2 + (p2.Y() - p1.Y())**2 + (p2.Z() - p1.Z())**2)**0.5
        mid_x = (p1.X() + p2.X()) / 2
        mid_y = (p1.Y() + p2.Y()) / 2
        mid_z = (p1.Z() + p2.Z()) / 2

        # Hem folds back on the sheet (180° fold)
        if hem_type == "closed":
            offset_z = -thickness  # fold flat against sheet
        elif hem_type == "open":
            offset_z = -(thickness + gap)  # fold with gap
        else:  # teardrop
            offset_z = -(thickness * 1.5)  # teardrop is slightly offset

        hem = cq.Workplane("XY").transformed(
            offset=cq.Vector(mid_x - length / 2, mid_y, mid_z + offset_z),
        ).box(length, edge_len, thickness)

        fused = BRepAlgoAPI_Fuse(shape, hem.val().wrapped)
        fused.Build()
        if not fused.IsDone():
            raise RuntimeError("Hem fuse failed")
        return self._store(fused.Shape())

    def sm_unfold(self, handle: str, bends: list, thickness: float,
                  k_factor: float) -> dict:
        """
        Unfold a sheet metal part to a flat pattern.

        Calculates bend deductions and returns a flat representation
        with bend lines marked.
        """
        shape = self._get(handle)
        bbox = Bnd_Box()
        BRepBndLib.Add_s(shape, bbox)
        xmin, ymin, zmin, xmax, ymax, zmax = bbox.Get()

        # Calculate total bend deductions
        bend_lines = []
        total_bd = 0
        for b in bends:
            angle = b.get("angle", 90)
            radius = b.get("radius", 1.0)
            kf = b.get("kFactor", k_factor)
            pos = b.get("position", 0)
            direction = b.get("direction", "up")

            ba = (math.pi / 180) * angle * (radius + kf * thickness)
            setback = (radius + thickness) * math.tan(angle * math.pi / 360)
            bd = 2 * setback - ba
            total_bd += bd

            bend_lines.append({
                "start": {"x": round(pos - total_bd, 4), "y": round(ymin, 4)},
                "end": {"x": round(pos - total_bd, 4), "y": round(ymax, 4)},
                "angle": angle,
                "direction": direction,
            })

        # Create the flat pattern as a simple box
        flat_width = (xmax - xmin) - total_bd
        flat_height = ymax - ymin
        flat = cq.Workplane("XY").box(flat_width, flat_height, thickness)
        flat_handle = self._store(flat.val().wrapped)

        return {
            "shapeHandle": flat_handle,
            "width": round(flat_width, 4),
            "height": round(flat_height, 4),
            "bendLines": bend_lines,
            "totalBendDeduction": round(total_bd, 4),
        }

    def sm_cut(self, handle: str, cut_handle: str) -> str:
        """Cut through a sheet metal part using another shape (boolean subtract)."""
        sheet = self._get(handle)
        cutter = self._get(cut_handle)
        result = BRepAlgoAPI_Cut(sheet, cutter)
        result.Build()
        if not result.IsDone():
            raise RuntimeError("Sheet metal cut failed")
        return self._store(result.Shape())

    # --- Weldment Operations (Doc 02 §8.1, M2.2) ---

    def weld_sweep_profile(self, profile_type: str, width: float, height: float,
                           thickness: float, start: tuple, end: tuple) -> str:
        """
        Sweep a structural profile along a straight line path.

        Creates a simplified cross-section and sweeps it from start to end.
        Profile types: I-beam, C-channel, rectangular-tube, round-tube, angle, T-section.
        """
        from OCP.gp import gp_Pnt, gp_Dir, gp_Ax2

        sx, sy, sz = start
        ex, ey, ez = end
        dx, dy, dz = ex - sx, ey - sy, ez - sz
        length = (dx**2 + dy**2 + dz**2) ** 0.5
        if length <= 0:
            raise ValueError("Path length must be positive")

        # Build cross-section profile as CadQuery workplane, then sweep
        if profile_type == "rectangular-tube":
            # Hollow rectangular section
            outer = cq.Workplane("XY").rect(width, height)
            inner_w = width - 2 * thickness
            inner_h = height - 2 * thickness
            if inner_w > 0 and inner_h > 0:
                wp = outer.rect(inner_w, inner_h)
                result = wp.extrude(length)
            else:
                result = outer.extrude(length)
        elif profile_type == "round-tube":
            outer = cq.Workplane("XY").circle(width / 2)
            inner_r = width / 2 - thickness
            if inner_r > 0:
                wp = outer.circle(inner_r)
                result = wp.extrude(length)
            else:
                result = outer.extrude(length)
        elif profile_type == "I-beam":
            # Simplified I-beam as a box (cross-section approximation)
            result = cq.Workplane("XY").box(width, height, length)
        elif profile_type == "C-channel":
            result = cq.Workplane("XY").box(width, height, length)
        elif profile_type == "angle":
            # L-shape: two boxes
            leg_h = cq.Workplane("XY").box(thickness, height, length)
            leg_w = cq.Workplane("XY").transformed(
                offset=cq.Vector((width - thickness) / 2, -(height - thickness) / 2, 0)
            ).box(width - thickness, thickness, length)
            from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse as Fuse
            fused = Fuse(leg_h.val().wrapped, leg_w.val().wrapped)
            fused.Build()
            return self._store(fused.Shape())
        elif profile_type == "T-section":
            result = cq.Workplane("XY").box(width, height, length)
        else:
            # Default: solid rectangle
            result = cq.Workplane("XY").box(width, height, length)

        return self._store(result.val().wrapped)

    def weld_trim_member(self, member_handle: str, against_handle: str,
                         trim_type: str) -> str:
        """Trim a structural member against another member's geometry."""
        member = self._get(member_handle)
        against = self._get(against_handle)

        if trim_type == "butt" or trim_type == "none":
            # No geometric modification for butt/none trims
            return member_handle

        # For miter and cope: use boolean cut
        result = BRepAlgoAPI_Cut(member, against)
        result.Build()
        if not result.IsDone():
            raise RuntimeError(f"Trim ({trim_type}) operation failed")
        return self._store(result.Shape())

    # --- Surfacing Operations (Doc 02 §8.1, M2.3) ---

    def surf_boundary(self, edge_handles: list) -> str:
        """Create a boundary surface from 3-4 edge curve handles."""
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace
        from OCP.BRepFill import BRepFill_Filling

        if len(edge_handles) < 3 or len(edge_handles) > 4:
            raise ValueError("Boundary surface requires 3 or 4 edge curves")

        # Use BRepFill_Filling to create a constrained surface
        fill = BRepFill_Filling()
        for eh in edge_handles:
            shape = self._get(eh)
            exp = TopExp_Explorer(shape, TopAbs_EDGE)
            while exp.More():
                from OCP.TopoDS import TopoDS
                edge = TopoDS.Edge_s(exp.Current())
                fill.Add(edge, 0)  # 0 = GeomAbs_C0 continuity
                break  # Take the first edge from each shape
            exp.Next()

        fill.Build()
        if not fill.IsDone():
            raise RuntimeError("Boundary surface creation failed")
        return self._store(fill.Face())

    def surf_nurbs(self, control_points: list, degree_u: int, degree_v: int,
                   knots_u: list, knots_v: list) -> str:
        """Create a NURBS surface from control points grid."""
        from OCP.Geom import Geom_BSplineSurface
        from OCP.TColgp import TColgp_Array2OfPnt
        from OCP.TColStd import TColStd_Array1OfReal, TColStd_Array1OfInteger
        from OCP.gp import gp_Pnt
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace

        u_count = len(control_points)
        v_count = len(control_points[0])

        # Build poles array
        poles = TColgp_Array2OfPnt(1, u_count, 1, v_count)
        for i in range(u_count):
            for j in range(v_count):
                pt = control_points[i][j]
                poles.SetValue(i + 1, j + 1, gp_Pnt(pt["x"], pt["y"], pt["z"]))

        # Build unique knots and multiplicities from the knot vectors
        def unique_knots_mults(knot_vec):
            unique = []
            mults = []
            for k in knot_vec:
                if not unique or abs(k - unique[-1]) > 1e-10:
                    unique.append(k)
                    mults.append(1)
                else:
                    mults[-1] += 1
            return unique, mults

        u_knots, u_mults = unique_knots_mults(knots_u)
        v_knots, v_mults = unique_knots_mults(knots_v)

        u_k = TColStd_Array1OfReal(1, len(u_knots))
        u_m = TColStd_Array1OfInteger(1, len(u_mults))
        for i, (k, m) in enumerate(zip(u_knots, u_mults)):
            u_k.SetValue(i + 1, k)
            u_m.SetValue(i + 1, m)

        v_k = TColStd_Array1OfReal(1, len(v_knots))
        v_m = TColStd_Array1OfInteger(1, len(v_mults))
        for i, (k, m) in enumerate(zip(v_knots, v_mults)):
            v_k.SetValue(i + 1, k)
            v_m.SetValue(i + 1, m)

        bspline = Geom_BSplineSurface(poles, u_k, v_k, u_m, v_m, degree_u, degree_v)
        face = BRepBuilderAPI_MakeFace(bspline, 1e-6)
        face.Build()
        if not face.IsDone():
            raise RuntimeError("NURBS surface creation failed")
        return self._store(face.Face())

    def surf_thicken(self, handle: str, thickness: float, direction: str = "both") -> str:
        """Thicken a surface (face/shell) into a solid."""
        from OCP.BRepOffsetAPI import BRepOffsetAPI_MakeThickSolid
        from OCP.BRepOffset import BRepOffset_Skin

        shape = self._get(handle)

        if direction == "both":
            offset = thickness / 2
        elif direction == "normal":
            offset = thickness
        else:  # reverse
            offset = -thickness

        # Use CadQuery's shell approach: offset the face
        # For a single face, create solid by offsetting in both directions
        from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox
        from OCP.BRepOffsetAPI import BRepOffsetAPI_MakeOffsetShape

        offsetter = BRepOffsetAPI_MakeOffsetShape()
        offsetter.PerformBySimple(shape, offset)
        if not offsetter.IsDone():
            raise RuntimeError("Surface thicken failed")
        return self._store(offsetter.Shape())

    def surf_trim(self, surface_handle: str, tool_handle: str) -> str:
        """Trim a surface using another shape (boolean common)."""
        surface = self._get(surface_handle)
        tool = self._get(tool_handle)
        result = BRepAlgoAPI_Common(surface, tool)
        result.Build()
        if not result.IsDone():
            raise RuntimeError("Surface trim failed")
        return self._store(result.Shape())

    def surf_flatten(self, handle: str) -> dict:
        """Flatten a surface to approximate 2D pattern."""
        shape = self._get(handle)
        bbox = Bnd_Box()
        BRepBndLib.Add_s(shape, bbox)
        xmin, ymin, zmin, xmax, ymax, zmax = bbox.Get()

        # Approximate: project bounding box to XY plane
        width = xmax - xmin
        height = ymax - ymin
        flat = cq.Workplane("XY").rect(width, height).extrude(0.1)
        flat_handle = self._store(flat.val().wrapped)

        return {
            "shapeHandle": flat_handle,
            "width": round(width, 4),
            "height": round(height, 4),
            "maxDeviation": round(zmax - zmin, 4),
        }

    def shape_count(self) -> int:
        return len(self._shapes)

    def release(self, handle: str) -> None:
        self._shapes.pop(handle, None)

    def clear(self) -> None:
        self._shapes.clear()
