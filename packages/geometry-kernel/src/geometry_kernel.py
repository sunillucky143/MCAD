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

    def shape_count(self) -> int:
        return len(self._shapes)

    def release(self, handle: str) -> None:
        self._shapes.pop(handle, None)

    def clear(self) -> None:
        self._shapes.clear()
