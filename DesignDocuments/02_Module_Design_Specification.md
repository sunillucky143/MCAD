__MCP\-CAD Platform__

Module Design Specification

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Module System Overview

This document specifies the internal design of every module in the MCP\-CAD Platform\. Each module section covers: purpose, interface contract, internal architecture, MCP tools exposed, events produced and consumed, and scaling considerations\.

All modules follow the Module Interface Contract defined in the Master Architecture document\. Modules are registered at startup, resolved via the Module Registry, and communicate only through published interfaces and the Event Bus\.

## 1\.1 Module Lifecycle

1. Module registers with Module Registry — provides id, version, dependencies, config schema
2. Registry resolves dependency graph — circular dependencies cause startup failure
3. Modules initialize in dependency order — leaf modules first
4. Health check loop begins — module reports Healthy / Degraded / Failed
5. Module registers its MCP tools with the MCP Server
6. Module subscribes to Event Bus topics it consumes
7. Module is ready to receive tool calls and events
8. On shutdown: unsubscribe events → drain in\-flight requests → deregister MCP tools → call shutdown\(\)

# 2\. Geometry Kernel Module

## 2\.1 Purpose

Provides all B\-Rep geometry operations: creation, modification, boolean operations, fillets, offsets, surface operations, and STEP/IGES/BREP import\-export\. Wraps OCCT via PythonOCC\. All other modules access geometry exclusively through this module's interface — no direct OCCT calls elsewhere\.

## 2\.2 Interface Contract

interface IGeometryModule extends IModule \{

  // Primitives

  createBox\(w,h,d: mm\): ShapeHandle

  createCylinder\(r,h: mm\): ShapeHandle

  createSphere\(r: mm\): ShapeHandle

  // Feature operations

  extrude\(sketch: SketchHandle, depth: mm, direction?: Vec3\): ShapeHandle

  revolve\(sketch: SketchHandle, axis: Axis, angle: deg\): ShapeHandle

  sweep\(profile: SketchHandle, path: EdgeHandle\): ShapeHandle

  loft\(profiles: SketchHandle\[\], guides?: EdgeHandle\[\]\): ShapeHandle

  // Modifications

  fillet\(shape: ShapeHandle, edges: EdgeId\[\], radius: mm\): ShapeHandle

  chamfer\(shape: ShapeHandle, edges: EdgeId\[\], dist: mm\): ShapeHandle

  shell\(shape: ShapeHandle, faces: FaceId\[\], thickness: mm\): ShapeHandle

  offset\(shape: ShapeHandle, distance: mm\): ShapeHandle

  // Boolean

  union\(a: ShapeHandle, b: ShapeHandle\): ShapeHandle

  subtract\(a: ShapeHandle, b: ShapeHandle\): ShapeHandle

  intersect\(a: ShapeHandle, b: ShapeHandle\): ShapeHandle

  // Direct modelling \(for imported dumb geometry\)

  moveFace\(shape: ShapeHandle, face: FaceId, delta: Vec3\): ShapeHandle

  replaceFace\(shape: ShapeHandle, face: FaceId, newFace: FaceHandle\): ShapeHandle

  // Query

  getMassProperties\(shape: ShapeHandle\): MassProperties

  getBoundingBox\(shape: ShapeHandle\): BoundingBox

  getFaces\(shape: ShapeHandle\): FaceDescriptor\[\]

  getEdges\(shape: ShapeHandle\): EdgeDescriptor\[\]

  // I/O

  importStep\(data: Buffer\): ShapeHandle

  exportStep\(shape: ShapeHandle, version: "AP214"|"AP242"\): Buffer

  importIges\(data: Buffer\): ShapeHandle

  exportBRep\(shape: ShapeHandle\): Buffer

\}

## 2\.3 Internal Architecture

- Python process using PythonOCC bindings to OCCT 7\.7
- ShapeHandle: UUID mapping to OCCT TopoDS\_Shape objects stored in an in\-process shape cache
- Shape cache uses LRU eviction with configurable size limit \(default 2GB\)
- All operations are synchronous within the module; external calls use async Python wrappers
- Thread safety: OCCT is not thread\-safe — all geometry operations run on a single dedicated thread with a queue

## 2\.4 Events Produced

- geometry\.shape\_created \{ shapeId, operation, params \}
- geometry\.shape\_modified \{ shapeId, operation, previousShapeId \}
- geometry\.rebuild\_complete \{ affectedShapeIds\[\] \}

# 3\. Feature DAG Module

## 3\.1 Purpose

Manages the ordered parametric feature history\. Every design operation is stored as a FeatureNode in a directed acyclic graph \(DAG\)\. Supports rollback, reorder, suppress/unsuppress, and pattern operations\. This module owns the "undo/redo" history and parametric propagation logic\.

## 3\.2 Internal Architecture

- TypeScript module using a custom DAG implementation \(no external graph library dependency\)
- DAG stored in\-memory as adjacency lists \+ node map; serialized to PostgreSQL for persistence
- Rebuild engine: when a node changes, topological sort determines rebuild order of downstream nodes
- Each rebuild calls the Geometry Kernel module for the actual computation
- Rollback: maintains a stack of DAG snapshots \(configurable depth, default 50 states\)

## 3\.3 MCP Tools

__Tool__

__Parameters__

__Returns__

feature\.list

documentId

FeatureNode\[\]

feature\.get

featureId

FeatureNode \+ params

feature\.modify

featureId, paramName, value

RebuildResult

feature\.suppress

featureId, suppressed: bool

RebuildResult

feature\.rollback

featureId \(roll back to before this\)

RebuildResult

feature\.reorder

featureId, newPosition

RebuildResult

feature\.add\_extrude

sketchId, depth, direction

FeatureNode

feature\.add\_fillet

shapeId, edgeIds, radius

FeatureNode

feature\.add\_pattern

featureId, direction, count, spacing

FeatureNode

# 4\. Constraint Solver Module

## 4\.1 Purpose

Manages 2D sketch geometry and constraints \(coincident, parallel, perpendicular, equal, tangent, fixed, symmetric, dimensional\)\. Uses SolveSpace constraint solver in library mode\. Also manages 3D assembly mates through the same solver\.

## 4\.2 SolveSpace Integration

- SolveSpace compiled as a shared library \(\.so / \.dll / \.dylib\) — no GUI dependency
- Python ctypes bindings to SolveSpace C API
- Each sketch is an independent constraint system; assembly mates are a combined system
- Solver outputs: fully\-constrained \(OK\), under\-constrained \(DOF count\), over\-constrained \(conflicting constraints list\)

## 4\.3 MCP Tools

__Tool__

__Description__

sketch\.create

Create sketch on planar face or work plane

sketch\.add\_line

Add line entity

sketch\.add\_arc

Add arc entity \(center, start, end\)

sketch\.add\_circle

Add circle entity

sketch\.add\_constraint

Add geometric or dimensional constraint

sketch\.get\_dof

Return degrees of freedom remaining

sketch\.solve

Trigger solver, return result

sketch\.close

Finalize sketch for feature operations

assembly\.add\_mate

Add coincident / parallel / angle / distance mate

assembly\.get\_dof

Return assembly degrees of freedom

# 5\. Assembly Engine Module

## 5\.1 Purpose

Manages part and subassembly placement, mate relationships, interference checking, explosion views, and bill of materials extraction\. Works in conjunction with the Constraint Solver for mate DOF resolution\.

## 5\.2 MCP Tools

__Tool__

__Description__

assembly\.add\_component

Insert a part or subassembly into the assembly

assembly\.remove\_component

Remove component \(with dependency check\)

assembly\.add\_mate

Add a mate constraint between two components

assembly\.check\_interference

Run full interference / collision check

assembly\.get\_bom

Return multi\-level BOM as structured JSON

assembly\.explode

Generate explosion view with step distances

assembly\.get\_tree

Return full assembly hierarchy

assembly\.rebuild

Force rebuild of all mate constraints

# 6\. MCP Server Module

## 6\.1 Purpose

Implements the Model Context Protocol server\. Manages tool registration, connection lifecycle, authentication, middleware chain execution, and streaming responses\. This module is the primary interface between AI agents and all other modules\.

## 6\.2 Transport Support

- stdio transport: for local CLI\-based agent connections
- HTTP/SSE transport: for web\-based AI agent connections \(primary for Claude\.ai integration\)
- WebSocket transport: for persistent AI agent sessions with event streaming

## 6\.3 Tool Registration

// Each module calls this at startup:

mcpServer\.registerTool\(\{

  name: "feature\.modify",

  description: "Modify a parameter on any feature in the feature tree",

  inputSchema: \{ featureId: "string", paramName: "string", value: "number|string" \},

  requiresDKD: true,      // comprehension gate

  requiredRole: \["Designer", "Engineer", "AIAgent"\],

  handler: featureModule\.modify,

  moduleId: "feature\-dag",

  version: "1\.0\.0",

\}\);

# 7\. AI Agent Loop Module

## 7\.1 Purpose

Manages the Claude agent lifecycle: session creation, system prompt construction \(including DKD injection\), multi\-step tool call orchestration, error recovery, and result synthesis\. Enforces safety policies including critical zone confirmation and rate limiting\.

## 7\.2 System Prompt Construction

Every Claude session for a loaded document receives this system prompt structure:

1. Platform role statement: Claude is an AI design engineer with full access to the MCP\-CAD Platform
2. Tool list: all available MCP tools for the current document and user role
3. DKD injection: the full Design Knowledge Document for the current document
4. Safety rules: critical zones requiring confirmation, rate limits, rollback instructions
5. Design context: current active workbench, recent change history, open simulation jobs

## 7\.3 Agent Loop Flow

while \(sessionActive\) \{

  userMessage = await receiveUserMessage\(\)

  messages\.push\(\{ role: "user", content: userMessage \}\)

  response = await claude\.messages\.create\(\{

    model: "claude\-sonnet\-4\-6",

    system: buildSystemPrompt\(document, dkd, tools, role\),

    messages,

    tools: mcpServer\.getAvailableTools\(userRole\),

    max\_tokens: 4096,

  \}\)

  for \(block of response\.content\) \{

    if \(block\.type === "tool\_use"\) \{

      result = await mcpServer\.callTool\(block\.name, block\.input\)

      messages\.push\(toolResultMessage\(block\.id, result\)\)

      // loop continues — Claude sees result and decides next action

    \}

  \}

  if \(response\.stop\_reason === "end\_turn"\) break

\}

# 8\. Workbench Modules

## 8\.1 Workbench Module Pattern

Every workbench is an independent module that extends the document model with domain\-specific operations\. Workbenches register additional MCP tools and workbench\-specific event handlers\. Only the active workbench's tools are presented to the AI at any time\.

__Workbench__

__Key MCP Tools__

__Underlying Technology__

Sheet Metal

sheetmetal\.bend, sheetmetal\.flange, sheetmetal\.unfold, sheetmetal\.flat\_pattern

FreeCAD SheetMetal WB \+ OCCT

Weldments

weldment\.add\_profile, weldment\.trim, weldment\.add\_weld\_bead, weldment\.cut\_list

Custom OCCT workbench

Surfacing

surface\.loft, surface\.boundary, surface\.freeform, surface\.flatten, surface\.thicken

OCCT advanced surface API

Electrical

electrical\.route\_wire, electrical\.add\_connector, electrical\.harness\_flatten

KiCad Python API \+ OCCT

Piping

piping\.add\_run, piping\.add\_fitting, piping\.iso\_drawing

Custom OCCT workbench

CAM

cam\.setup, cam\.add\_op\_pocket, cam\.add\_op\_profile, cam\.simulate, cam\.export\_gcode

FreeCAD Path \+ OpenCAMLib

# 9\. Simulation Modules

## 9\.1 Simulation Architecture

Simulation modules run as separate microservices behind a job queue\. This allows them to scale independently, run on GPU/HPC nodes, and execute long jobs without blocking the main platform\. All simulation modules share the same job submission interface\.

interface ISimulationModule \{

  submitJob\(params: SimJobParams\): Promise<JobId>

  getJobStatus\(jobId: JobId\): Promise<JobStatus>

  getResult\(jobId: JobId\): Promise<SimResultHandle>

  cancelJob\(jobId: JobId\): Promise<void>

\}

## 9\.2 FEA Module \(CalculiX\)

- Receives STEP geometry \+ material \+ boundary conditions from job queue
- Generates mesh using Gmsh module
- Writes CalculiX \.inp file, executes ccx solver in isolated container
- Parses \.frd result file, converts to platform SimResult format
- Stores result in object storage, publishes sim\.completed event with result URL
- Results accessible as MCP resources: mcp://doc/\{id\}/sim/\{jobId\}/stress, /displacement, /safety\_factor

## 9\.3 CFD Module \(OpenFOAM\)

- Receives watertight STEP geometry, flow conditions, boundary definitions
- Runs snappyHexMesh for domain meshing, blockMesh for background mesh
- Executes simpleFoam \(steady\) or pimpleFoam \(transient\) solver
- Converts results to VTK format for in\-platform visualization
- Optional FSI coupling via preCICE with FEA module for fluid\-structure interaction

# 10\. PDM Service Module

## 10\.1 Architecture

- TypeScript service wrapping Gitea API for Git LFS operations
- PostgreSQL for revision metadata, approval state, access control
- Every document has a corresponding Git repository in Gitea
- Check\-in = git commit \+ LFS push \+ PostgreSQL revision record
- Branching: design variants = git branches; merge = feature branch merge with conflict resolution

## 10\.2 Revision Record Schema

interface RevisionRecord \{

  id: string

  documentId: string

  revisionLabel: string        // "Rev A", "Rev B", "v1\.2\.0"

  commitSha: string            // Git commit SHA

  authorId: string

  authorType: "human" | "ai"

  changeDescription: string    // human or AI\-generated changelog

  status: "WIP"|"InReview"|"Released"|"Obsolete"

  approverIds: string\[\]

  releasedAt: ISO8601 | null

  ecoId: string | null         // linked ECO if change\-driven

  dkdSnapshotId: string        // DKD at time of commit

\}

