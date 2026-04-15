"""
Geometry Kernel API Server — Doc 02 §2, Doc 05 §1.1

FastAPI HTTP wrapper around GeometryKernel + TessellationService.
Exposes geometry operations as REST endpoints for the MCP Server to call.
"""

import sys
import os

# Add sibling packages to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'tessellation-svc', 'src'))
# constraint-solver uses package-relative imports, so add its parent dir
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'constraint-solver'))

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional
import tempfile
import os
from geometry_kernel import GeometryKernel
from tessellation import TessellationService
from src.sketch import Sketch
from src.solver import ConstraintSolver
import cadquery as cq

app = FastAPI(title="MCP-CAD Geometry Kernel API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

kernel = GeometryKernel()
tessellation = TessellationService()
solver = ConstraintSolver()
sketches: dict[str, Sketch] = {}  # sketchId -> Sketch


# --- Request/Response Models ---

class CreateBoxRequest(BaseModel):
    width: float
    height: float
    depth: float

class CreateCylinderRequest(BaseModel):
    radius: float
    height: float

class CreateSphereRequest(BaseModel):
    radius: float

class BooleanRequest(BaseModel):
    shapeA: str
    shapeB: str
    operation: str  # "union" | "subtract" | "intersect"

class FilletRequest(BaseModel):
    shapeHandle: str
    edgeIndices: list[int]
    radius: float

class ChamferRequest(BaseModel):
    shapeHandle: str
    edgeIndices: list[int]
    distance: float

class OffsetRequest(BaseModel):
    shapeHandle: str
    distance: float

class PatternLinearRequest(BaseModel):
    shapeHandle: str
    directionX: float = 1
    directionY: float = 0
    directionZ: float = 0
    count: int
    spacing: float

class PatternCircularRequest(BaseModel):
    shapeHandle: str
    axis: str = "Z"
    count: int

class MirrorRequest(BaseModel):
    shapeHandle: str
    plane: str  # "XY", "YZ", "XZ"

class HoleWizardRequest(BaseModel):
    shapeHandle: str
    faceIndex: int
    x: float = 0
    y: float = 0
    holeType: str = "through"  # "through" | "blind"
    diameter: float
    depth: float = 0  # only for blind holes

class TessellateRequest(BaseModel):
    shapeHandle: str
    lod: str = "medium"

class ShapeResponse(BaseModel):
    shapeHandle: str

class MeshResponse(BaseModel):
    vertices: list[float]
    normals: list[float]
    indices: list[int]
    vertexCount: int
    triangleCount: int

class MassPropertiesResponse(BaseModel):
    volume: float
    surfaceArea: float
    centerOfGravity: dict

class BoundingBoxResponse(BaseModel):
    min: dict
    max: dict


# --- Sketch Request/Response Models ---

class CreateSketchRequest(BaseModel):
    planeId: str = "XY"

class SketchResponse(BaseModel):
    sketchId: str

class AddLineRequest(BaseModel):
    sketchId: str
    x1: float
    y1: float
    x2: float
    y2: float

class AddRectangleRequest(BaseModel):
    sketchId: str
    x: float
    y: float
    width: float
    height: float

class AddCircleRequest(BaseModel):
    sketchId: str
    cx: float
    cy: float
    r: float

class CloseSketchRequest(BaseModel):
    sketchId: str

class ExtrudeSketchRequest(BaseModel):
    sketchId: str
    depth: float

class RevolveSketchRequest(BaseModel):
    sketchId: str
    axis: str = "Y"  # "X", "Y", or "Z"
    angle: float = 360.0  # degrees

class SweepRequest(BaseModel):
    radius: float
    startX: float = 0
    startY: float = 0
    startZ: float = 0
    endX: float = 0
    endY: float = 0
    endZ: float = 50

class LoftRequest(BaseModel):
    profiles: list[dict]  # [{"cx","cy","cz","radius","normalX","normalY","normalZ"}]

class CreateCircleWireRequest(BaseModel):
    cx: float = 0
    cy: float = 0
    cz: float = 0
    radius: float
    normalX: float = 0
    normalY: float = 0
    normalZ: float = 1

class EntityResponse(BaseModel):
    entityId: str

class RectangleResponse(BaseModel):
    entityIds: list[str]


# --- Health ---

@app.get("/health")
def health():
    return {"status": "healthy", "shapes": kernel.shape_count()}


# --- Primitive Creation ---

@app.post("/geometry/create-box", response_model=ShapeResponse)
def create_box(req: CreateBoxRequest):
    handle = kernel.create_box(req.width, req.height, req.depth)
    return ShapeResponse(shapeHandle=handle)

@app.post("/geometry/create-cylinder", response_model=ShapeResponse)
def create_cylinder(req: CreateCylinderRequest):
    handle = kernel.create_cylinder(req.radius, req.height)
    return ShapeResponse(shapeHandle=handle)

@app.post("/geometry/create-sphere", response_model=ShapeResponse)
def create_sphere(req: CreateSphereRequest):
    handle = kernel.create_sphere(req.radius)
    return ShapeResponse(shapeHandle=handle)


# --- Boolean ---

@app.post("/geometry/boolean", response_model=ShapeResponse)
def boolean_op(req: BooleanRequest):
    try:
        handle = kernel.boolean(req.shapeA, req.shapeB, req.operation)
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Modifications ---

@app.post("/geometry/fillet", response_model=ShapeResponse)
def fillet(req: FilletRequest):
    try:
        handle = kernel.fillet(req.shapeHandle, req.edgeIndices, req.radius)
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.post("/geometry/chamfer", response_model=ShapeResponse)
def chamfer(req: ChamferRequest):
    try:
        handle = kernel.chamfer(req.shapeHandle, req.edgeIndices, req.distance)
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.post("/geometry/offset", response_model=ShapeResponse)
def offset(req: OffsetRequest):
    try:
        handle = kernel.offset(req.shapeHandle, req.distance)
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- Patterns & Mirror ---

@app.post("/geometry/pattern-linear", response_model=ShapeResponse)
def pattern_linear(req: PatternLinearRequest):
    try:
        handle = kernel.pattern_linear(
            req.shapeHandle,
            direction=(req.directionX, req.directionY, req.directionZ),
            count=req.count,
            spacing=req.spacing,
        )
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/geometry/pattern-circular", response_model=ShapeResponse)
def pattern_circular(req: PatternCircularRequest):
    try:
        handle = kernel.pattern_circular(req.shapeHandle, req.axis, req.count)
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/geometry/mirror", response_model=ShapeResponse)
def mirror_shape(req: MirrorRequest):
    try:
        handle = kernel.mirror(req.shapeHandle, req.plane)
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/geometry/hole-wizard", response_model=ShapeResponse)
def hole_wizard(req: HoleWizardRequest):
    try:
        handle = kernel.hole_wizard(
            req.shapeHandle, req.faceIndex,
            req.x, req.y, req.holeType, req.diameter, req.depth,
        )
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Tessellation ---

@app.post("/geometry/tessellate", response_model=MeshResponse)
def tessellate(req: TessellateRequest):
    try:
        shape = kernel._get(req.shapeHandle)
        mesh = tessellation.tessellate(shape, req.lod)
        return MeshResponse(
            vertices=mesh.vertices,
            normals=mesh.normals,
            indices=mesh.indices,
            vertexCount=mesh.vertex_count,
            triangleCount=mesh.triangle_count,
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


# --- Query ---

@app.get("/geometry/{handle}/mass-properties", response_model=MassPropertiesResponse)
def get_mass_properties(handle: str):
    try:
        props = kernel.get_mass_properties(handle)
        return MassPropertiesResponse(**props)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.get("/geometry/{handle}/bounding-box", response_model=BoundingBoxResponse)
def get_bounding_box(handle: str):
    try:
        bbox = kernel.get_bounding_box(handle)
        return BoundingBoxResponse(**bbox)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.get("/geometry/{handle}/faces")
def get_faces(handle: str):
    try:
        return kernel.get_faces(handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.get("/geometry/{handle}/edges")
def get_edges(handle: str):
    try:
        return kernel.get_edges(handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

# --- Comprehension Pass 1: Geometry Scan (Doc 01 §7.2) ---

@app.get("/geometry/{handle}/scan")
def scan_geometry(handle: str):
    try:
        return kernel.scan_geometry(handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.get("/geometry/{handle}/multiview")
def render_multiview(handle: str, width: int = 256, height: int = 256):
    try:
        return kernel.render_multiview(handle, width=width, height=height)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.get("/geometry/{handle}/dependency-graph")
def dependency_graph(handle: str):
    try:
        return kernel.build_dependency_graph(handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


# --- Sketch Operations (Doc 03 §2.1) ---

@app.post("/sketch/create", response_model=SketchResponse)
def create_sketch(req: CreateSketchRequest):
    sketch = Sketch()
    sketches[sketch.id] = sketch
    return SketchResponse(sketchId=sketch.id)

@app.post("/sketch/add-line", response_model=EntityResponse)
def sketch_add_line(req: AddLineRequest):
    sketch = sketches.get(req.sketchId)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{req.sketchId}' not found")
    eid = sketch.add_line(req.x1, req.y1, req.x2, req.y2)
    return EntityResponse(entityId=eid)

@app.post("/sketch/add-rectangle", response_model=RectangleResponse)
def sketch_add_rectangle(req: AddRectangleRequest):
    sketch = sketches.get(req.sketchId)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{req.sketchId}' not found")
    x, y, w, h = req.x, req.y, req.width, req.height
    e1 = sketch.add_line(x, y, x + w, y)
    e2 = sketch.add_line(x + w, y, x + w, y + h)
    e3 = sketch.add_line(x + w, y + h, x, y + h)
    e4 = sketch.add_line(x, y + h, x, y)
    return RectangleResponse(entityIds=[e1, e2, e3, e4])

@app.post("/sketch/add-circle", response_model=EntityResponse)
def sketch_add_circle(req: AddCircleRequest):
    sketch = sketches.get(req.sketchId)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{req.sketchId}' not found")
    eid = sketch.add_circle(req.cx, req.cy, req.r)
    return EntityResponse(entityId=eid)

@app.get("/sketch/{sketch_id}/dof")
def sketch_get_dof(sketch_id: str):
    sketch = sketches.get(sketch_id)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{sketch_id}' not found")
    dof = solver.get_dof(sketch)
    return {"sketchId": sketch_id, "dof": dof}

@app.post("/sketch/close")
def sketch_close(req: CloseSketchRequest):
    sketch = sketches.get(req.sketchId)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{req.sketchId}' not found")
    sketch.close()
    return {"sketchId": req.sketchId, "closed": True}


# --- Extrude (Doc 03 §2.2, Doc 05 §1.1) ---

@app.post("/sketch/extrude", response_model=ShapeResponse)
def extrude_sketch(req: ExtrudeSketchRequest):
    """Extrude a closed sketch into a 3D solid."""
    sketch = sketches.get(req.sketchId)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{req.sketchId}' not found")
    if not sketch.closed:
        raise HTTPException(status_code=400, detail="Sketch must be closed before extrude")

    try:
        # Build CadQuery wire from sketch lines
        lines = [e for e in sketch.entities.values() if e.entity_type == "line"]
        circles = [e for e in sketch.entities.values() if e.entity_type == "circle"]

        if circles and len(circles) == 1 and not lines:
            # Circle profile extrude
            c = circles[0].params
            wp = cq.Workplane("XY").center(c["cx"], c["cy"]).circle(c["r"])
            result = wp.extrude(req.depth)
        elif lines:
            # Build wire from lines (assumes they form a closed loop)
            wp = cq.Workplane("XY")
            first = lines[0].params
            wp = wp.moveTo(first["x1"], first["y1"])
            for line in lines:
                p = line.params
                wp = wp.lineTo(p["x2"], p["y2"])
            wp = wp.close()
            result = wp.extrude(req.depth)
        else:
            raise HTTPException(status_code=400, detail="Sketch has no extrudable entities")

        handle = kernel._store(result.val().wrapped)
        return ShapeResponse(shapeHandle=handle)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extrude failed: {str(e)}")


# --- Revolve (Doc 02 §2.2) ---

@app.post("/sketch/revolve", response_model=ShapeResponse)
def revolve_sketch(req: RevolveSketchRequest):
    """Revolve a closed sketch around an axis by a given angle."""
    sketch = sketches.get(req.sketchId)
    if not sketch:
        raise HTTPException(status_code=404, detail=f"Sketch '{req.sketchId}' not found")
    if not sketch.closed:
        raise HTTPException(status_code=400, detail="Sketch must be closed before revolve")

    try:
        lines = [e for e in sketch.entities.values() if e.entity_type == "line"]
        if not lines:
            raise HTTPException(status_code=400, detail="Sketch has no line entities to revolve")

        line_params = [line.params for line in lines]
        handle = kernel.revolve_sketch(line_params, axis=req.axis, angle=req.angle)
        return ShapeResponse(shapeHandle=handle)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Revolve failed: {str(e)}")


# --- Sweep (Doc 02 §2.2) ---

@app.post("/geometry/sweep", response_model=ShapeResponse)
def sweep(req: SweepRequest):
    """Sweep a circle profile along a straight line path."""
    try:
        handle = kernel.sweep_circle_along_line(
            radius=req.radius,
            start=(req.startX, req.startY, req.startZ),
            end=(req.endX, req.endY, req.endZ),
        )
        return ShapeResponse(shapeHandle=handle)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Sweep failed: {str(e)}")


# --- Loft (Doc 02 §2.2) ---

@app.post("/geometry/create-circle-wire", response_model=ShapeResponse)
def create_circle_wire(req: CreateCircleWireRequest):
    """Create a circle wire profile for loft/sweep operations."""
    try:
        handle = kernel.create_circle_wire(
            cx=req.cx, cy=req.cy, cz=req.cz,
            radius=req.radius,
            normal=(req.normalX, req.normalY, req.normalZ),
        )
        return ShapeResponse(shapeHandle=handle)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Create circle wire failed: {str(e)}")

@app.post("/geometry/loft", response_model=ShapeResponse)
def loft(req: LoftRequest):
    """Loft through multiple circle profiles to create a smooth solid."""
    try:
        # Create wire handles from profile definitions
        wire_handles = []
        for p in req.profiles:
            wh = kernel.create_circle_wire(
                cx=p.get("cx", 0), cy=p.get("cy", 0), cz=p.get("cz", 0),
                radius=p["radius"],
                normal=(p.get("normalX", 0), p.get("normalY", 0), p.get("normalZ", 1)),
            )
            wire_handles.append(wh)
        handle = kernel.loft(wire_handles)
        return ShapeResponse(shapeHandle=handle)
    except (ValueError, KeyError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Loft failed: {str(e)}")


# --- Import/Export (Doc 02 §2.2) ---

@app.post("/geometry/import-step", response_model=ShapeResponse)
async def import_step(file: UploadFile = File(...)):
    """Import a STEP file and return a shape handle."""
    try:
        with tempfile.NamedTemporaryFile(suffix='.step', delete=False) as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name
        handle = kernel.import_step(tmp_path)
        os.unlink(tmp_path)
        return ShapeResponse(shapeHandle=handle)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"STEP import failed: {str(e)}")

@app.post("/geometry/import-iges", response_model=ShapeResponse)
async def import_iges(file: UploadFile = File(...)):
    """Import an IGES file and return a shape handle."""
    try:
        with tempfile.NamedTemporaryFile(suffix='.iges', delete=False) as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name
        handle = kernel.import_iges(tmp_path)
        os.unlink(tmp_path)
        return ShapeResponse(shapeHandle=handle)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"IGES import failed: {str(e)}")

@app.get("/geometry/{handle}/export-step")
def export_step(handle: str, version: str = "AP214"):
    """Export a shape as STEP file download."""
    try:
        with tempfile.NamedTemporaryFile(suffix='.step', delete=False) as tmp:
            tmp_path = tmp.name
        kernel.export_step(handle, tmp_path, version)
        return FileResponse(tmp_path, filename=f"{handle}.step",
                          media_type="application/octet-stream")
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"STEP export failed: {str(e)}")

@app.get("/geometry/{handle}/export-stl")
def export_stl(handle: str):
    """Export a shape as STL file download."""
    try:
        with tempfile.NamedTemporaryFile(suffix='.stl', delete=False) as tmp:
            tmp_path = tmp.name
        kernel.export_stl(handle, tmp_path)
        return FileResponse(tmp_path, filename=f"{handle}.stl",
                          media_type="application/octet-stream")
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"STL export failed: {str(e)}")

@app.get("/geometry/{handle}/export-dxf")
def export_dxf(handle: str):
    """Export shape edges as DXF file download."""
    try:
        with tempfile.NamedTemporaryFile(suffix='.dxf', delete=False) as tmp:
            tmp_path = tmp.name
        kernel.export_dxf(handle, tmp_path)
        return FileResponse(tmp_path, filename=f"{handle}.dxf",
                          media_type="application/octet-stream")
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"DXF export failed: {str(e)}")


# --- 2D View Projection (M1.7.2) ---

@app.get("/geometry/{handle}/project-2d")
def project_2d(handle: str, direction: str = "front", scale: float = 1.0):
    """Project a 3D shape to 2D lines via OCCT Hidden Line Removal."""
    return kernel.project_2d(handle, direction, scale)


# --- Sheet Metal Operations (M2.1) ---

class SMBaseFlangeRequest(BaseModel):
    width: float
    length: float
    thickness: float

class SMBendRequest(BaseModel):
    shapeHandle: str
    position: float
    angle: float
    radius: float
    kFactor: float
    direction: str = "up"

class SMEdgeFlangeRequest(BaseModel):
    shapeHandle: str
    edgeIndex: int
    length: float
    angle: float = 90
    bendRadius: float = 1.0
    thickness: float = 1.0

class SMHemRequest(BaseModel):
    shapeHandle: str
    edgeIndex: int
    hemType: str = "closed"
    length: float = 4.0
    gap: float = 0.0
    thickness: float = 1.0

class SMUnfoldRequest(BaseModel):
    shapeHandle: str
    bends: list[dict]
    thickness: float
    kFactor: float

class SMCutRequest(BaseModel):
    shapeHandle: str
    cutHandle: str

@app.post("/sheetmetal/base-flange", response_model=ShapeResponse)
def sm_base_flange(req: SMBaseFlangeRequest):
    try:
        handle = kernel.sm_base_flange(req.width, req.length, req.thickness)
        return ShapeResponse(shapeHandle=handle)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/sheetmetal/bend", response_model=ShapeResponse)
def sm_bend(req: SMBendRequest):
    try:
        handle = kernel.sm_bend(
            req.shapeHandle, req.position, req.angle,
            req.radius, req.kFactor, req.direction,
        )
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/sheetmetal/edge-flange", response_model=ShapeResponse)
def sm_edge_flange(req: SMEdgeFlangeRequest):
    try:
        handle = kernel.sm_edge_flange(
            req.shapeHandle, req.edgeIndex, req.length,
            req.angle, req.bendRadius, req.thickness,
        )
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/sheetmetal/hem", response_model=ShapeResponse)
def sm_hem(req: SMHemRequest):
    try:
        handle = kernel.sm_hem(
            req.shapeHandle, req.edgeIndex, req.hemType,
            req.length, req.gap, req.thickness,
        )
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/sheetmetal/unfold")
def sm_unfold(req: SMUnfoldRequest):
    try:
        return kernel.sm_unfold(
            req.shapeHandle, req.bends, req.thickness, req.kFactor,
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

@app.post("/sheetmetal/cut", response_model=ShapeResponse)
def sm_cut(req: SMCutRequest):
    try:
        handle = kernel.sm_cut(req.shapeHandle, req.cutHandle)
        return ShapeResponse(shapeHandle=handle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- Weldment Operations (M2.2) ---

class WeldSweepRequest(BaseModel):
    profileType: str
    width: float
    height: float
    thickness: float
    startX: float = 0
    startY: float = 0
    startZ: float = 0
    endX: float = 0
    endY: float = 0
    endZ: float = 0

class WeldTrimRequest(BaseModel):
    memberHandle: str
    againstHandle: str
    trimType: str = "miter"

@app.post("/weldment/sweep-profile", response_model=ShapeResponse)
def weld_sweep_profile(req: WeldSweepRequest):
    try:
        handle = kernel.weld_sweep_profile(
            req.profileType, req.width, req.height, req.thickness,
            (req.startX, req.startY, req.startZ),
            (req.endX, req.endY, req.endZ),
        )
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/weldment/trim", response_model=ShapeResponse)
def weld_trim(req: WeldTrimRequest):
    try:
        handle = kernel.weld_trim_member(
            req.memberHandle, req.againstHandle, req.trimType,
        )
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- Surfacing Operations (M2.3) ---

class SurfBoundaryRequest(BaseModel):
    edgeHandles: list[str]

class SurfNurbsRequest(BaseModel):
    controlPoints: list[list[dict]]
    degreeU: int = 3
    degreeV: int = 3
    knotsU: list[float]
    knotsV: list[float]

class SurfThickenRequest(BaseModel):
    shapeHandle: str
    thickness: float
    direction: str = "both"

class SurfTrimRequest(BaseModel):
    surfaceHandle: str
    toolHandle: str

class SurfFlattenRequest(BaseModel):
    shapeHandle: str

@app.post("/surface/boundary", response_model=ShapeResponse)
def surf_boundary(req: SurfBoundaryRequest):
    try:
        handle = kernel.surf_boundary(req.edgeHandles)
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/surface/nurbs", response_model=ShapeResponse)
def surf_nurbs(req: SurfNurbsRequest):
    try:
        handle = kernel.surf_nurbs(
            req.controlPoints, req.degreeU, req.degreeV, req.knotsU, req.knotsV,
        )
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/surface/thicken", response_model=ShapeResponse)
def surf_thicken(req: SurfThickenRequest):
    try:
        handle = kernel.surf_thicken(req.shapeHandle, req.thickness, req.direction)
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/surface/trim", response_model=ShapeResponse)
def surf_trim(req: SurfTrimRequest):
    try:
        handle = kernel.surf_trim(req.surfaceHandle, req.toolHandle)
        return ShapeResponse(shapeHandle=handle)
    except (KeyError, ValueError) as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/surface/flatten")
def surf_flatten(req: SurfFlattenRequest):
    try:
        return kernel.surf_flatten(req.shapeHandle)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


# --- Lifecycle ---

@app.delete("/geometry/{handle}")
def release_shape(handle: str):
    kernel.release(handle)
    return {"released": handle}

@app.delete("/geometry")
def clear_all():
    kernel.clear()
    return {"cleared": True}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=9876)
