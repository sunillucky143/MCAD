"""
Geometry Kernel API Server — Doc 02 §2, Doc 05 §1.1

FastAPI HTTP wrapper around GeometryKernel + TessellationService.
Exposes geometry operations as REST endpoints for the MCP Server to call.
"""

import sys
import os

# Add tessellation-svc to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'tessellation-svc', 'src'))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from geometry_kernel import GeometryKernel
from tessellation import TessellationService

app = FastAPI(title="MCP-CAD Geometry Kernel API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

kernel = GeometryKernel()
tessellation = TessellationService()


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
