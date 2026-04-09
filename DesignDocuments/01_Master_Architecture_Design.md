__MCP\-CAD Platform__

Master Architecture Design Document

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Executive Summary

The MCP\-CAD Platform is a next\-generation, AI\-native computer\-aided design system that delivers full SolidWorks\-equivalent functionality across three deployment targets — Web Application, Windows Native Application, and macOS Native Application — from a single shared core\. Every component of the platform is exposed as a Model Context Protocol \(MCP\) resource or tool, enabling AI agents \(Claude or any MCP\-capable model\) to read, modify, simulate, and document designs using natural language, while human engineers use the same code paths through a traditional graphical interface\.

The platform is built on a modular, loosely\-coupled architecture where every layer communicates through defined contracts \(interfaces\), making individual modules independently replaceable, testable, and scalable\. No module has direct knowledge of another module's internals\.

## 1\.1 Core Design Principles

- Modular\-first: every capability is an independently deployable module with a versioned interface contract
- MCP\-native: every user action is also an MCP tool call — no separate AI API
- Single document model: one shared in\-memory state — no file round\-tripping between subsystems
- Platform\-native rendering: web uses WebGPU/Three\.js; Windows uses Direct3D 12; macOS uses Metal
- Comprehension\-before\-action: AI must produce a Design Knowledge Document before any write operation on imported files
- Loosely coupled: modules communicate via event bus and typed interfaces only
- Horizontally scalable: simulation and rendering are stateless compute workers that scale independently

## 1\.2 The Three Deployment Targets

All three clients share 100% of the business logic, document model, MCP server, and solver engines\. Only the rendering layer, file system layer, and native OS integrations differ\.

__Target__

__Rendering__

__File System__

__Native Advantage__

Web App

WebGPU / Three\.js r128

Browser File System API

Zero install, collaboration, cross\-platform

Windows App

Direct3D 12 / WinUI 3

NTFS \+ Win32 shell integration

GPU perf, large assemblies, offline, PDM vault

macOS App

Metal / SwiftUI

APFS \+ Finder integration

GPU perf, Retina display, Apple Silicon SIMD

# 2\. System Context and Boundaries

## 2\.1 System Context Diagram \(C4 Level 1\)

The following describes the top\-level system context\. External actors and systems that interact with the MCP\-CAD Platform:

__Actor / System__

__Type__

__Interaction__

Engineer / Designer

Human user

Uses UI \(web/Windows/macOS\) to design, simulate, document

Claude / LLM Agent

AI system

Calls MCP tools to read/write the design document

SolidWorks / AutoCAD

External CAD

Source of imported files \(STEP, DXF, SLDPRT\)

ERP / PLM System

Enterprise system

Consumes BOM and revision data via REST API

CNC / 3D Printer

Manufacturing

Receives G\-code and STL output from CAM module

Supplier Portal

External system

Receives STEP/PDF drawings via export pipeline

Git / Version Control

Infrastructure

PDM storage backend for file versioning \(Git LFS\)

PostgreSQL

Infrastructure

Metadata, BOM, user/role, workflow state store

Object Storage \(S3\)

Infrastructure

Large file storage for simulation results, renders

## 2\.2 What Is In Scope

- Parametric 3D solid modelling \(part and assembly\)
- 2D sketching with full constraint solving
- Domain workbenches: sheet metal, weldments, surfacing, electrical routing, piping, CAM
- Integrated simulation: FEA \(structural, thermal, fatigue\), CFD, motion analysis
- 2D drawings with GD&T, tolerancing, BOM tables
- Product Data Management: versioning, access control, ECO workflows, BOM management
- File import from any CAD format with AI comprehension pass
- File export to all neutral and manufacturing formats
- MCP server exposing all above as AI\-callable tools and resources
- Natural language AI interface for design creation, modification, and analysis

## 2\.3 What Is Out of Scope \(v1\.0\)

- Generative design / topology optimization \(planned v2\.0\)
- Real\-time multi\-user collaborative editing \(planned v1\.5\)
- AR/VR viewport \(planned v2\.0\)
- Native mobile apps \(iOS, Android\)

# 3\. Key Architectural Decisions

## ADR\-001: Modular Monolith Core with Microservice Simulation

__  Decision__

The core platform \(geometry kernel, feature DAG, assembly engine, UI shell\) runs as a modular monolith — all modules in one process, communicating via in\-process interfaces\. Simulation solvers \(CalculiX, OpenFOAM, Code\_Aster\) run as separate microservices accessible via a job queue\.

__  Rationale__

- The geometry kernel requires sub\-millisecond communication between modules — network latency would destroy UX
- Simulation is CPU\-intensive, long\-running, and stateless — ideal for separate scaling
- Modular monolith allows full module replacement without distributed coordination overhead
- Single process = single shared memory document model, no serialization between core modules

__  Consequences__

- Core modules must define strict interface contracts \(TypeScript interfaces / Python ABCs\)
- No module may import another module's internals — only its published interface
- Simulation results are returned asynchronously via job queue and stored in object storage

## ADR\-002: MCP as the Universal API Contract

__  Decision__

Every operation that a human can perform via the UI must also be exposed as an MCP tool or resource\. The UI calls the same underlying service methods as the MCP server\. There is no "AI\-only" API\.

__  Rationale__

- Guarantees AI parity with human capabilities — AI can never be "locked out" of a feature
- All operations are inherently auditable — MCP calls are logged identically to UI actions
- Enables automated testing: any user workflow can be scripted as MCP tool calls
- Future\-proof: new LLMs or agent frameworks plug in by implementing MCP client

## ADR\-003: OCCT as the Single Geometry Kernel

__  Decision__

Open CASCADE Technology \(OCCT\) is the exclusive geometry kernel\. No other B\-Rep library is used\. CadQuery wraps OCCT for scripting\. All modules access geometry only through the Geometry Module interface, never directly to OCCT APIs\.

__  Rationale__

- OCCT is the most complete open\-source B\-Rep kernel — NURBS, booleans, fillets, offsets, STEP I/O
- Proven in production CAD tools \(FreeCAD, Salome, Gmsh\)
- Abstracting behind an interface allows future kernel swap without touching other modules

## ADR\-004: Platform\-Native Rendering per Target

__  Decision__

Web uses Three\.js / WebGPU\. Windows uses Direct3D 12 via WinUI 3\. macOS uses Metal via SwiftUI\. All three receive identical tessellated mesh data from the OCCT Tessellation Service\. The Render Module interface is the same; only implementations differ\.

__  Rationale__

- Web\-only rendering \(WebGL/WebGPU\) is insufficient for large assemblies on desktop — Direct3D 12 and Metal provide 3\-5x performance advantage for complex scenes
- Apple Silicon Neural Engine and SIMD units give Metal\-based rendering measurable advantage on M\-series Macs
- Electron \(cross\-platform web wrapper\) was rejected: its WebView GPU path loses native driver optimizations
- Tauri was considered but rejected: WGPU \(its GPU layer\) adds abstraction overhead vs direct Metal/D3D

## ADR\-005: Comprehension Gate on All Imported Files

__  Decision__

No AI write\-action MCP tool may execute against a document that has not completed the 5\-pass Comprehension Engine and produced a validated Design Knowledge Document \(DKD\)\. The MCP server enforces this at the middleware layer\.

__  Rationale__

- Prevents blind AI modifications that break assembly mates, violate tolerances, or destroy load paths
- DKD provides the dependency map needed for safe change propagation
- Forces AI to demonstrate understanding to the user before acting — builds trust

## ADR\-006: Git LFS \+ PostgreSQL for PDM

__  Decision__

File versioning uses Git LFS\. Metadata \(BOM, properties, revision status, access control, workflow state\) uses PostgreSQL\. No proprietary PDM vault format\.

__  Rationale__

- Git provides proven, auditable, distributed version control with branching and merging
- Git LFS handles large binary files \(OCCT native format, simulation results\) without bloating history
- PostgreSQL gives full relational query power over BOM, part numbers, and approval states
- Avoids vendor lock\-in of proprietary PDM formats

# 4\. Module Architecture

## 4\.1 Module Registry

Every module registers itself in the Module Registry at startup, declaring its interface version, dependencies, and health endpoint\. No module communicates with another except through the registry\-resolved interface\.

__Module ID__

__Responsibility__

__Language__

__Replaceability__

geometry\-kernel

B\-Rep operations via OCCT

Python \(PythonOCC\)

Full — swap kernel behind interface

feature\-dag

Ordered parametric history tree

TypeScript

Full

constraint\-solver

2D/3D DOF solving

C\+\+ \(SolveSpace\)

Full

assembly\-engine

Mates, collision, BOM

Python \+ OCCT

Full

tessellation\-svc

OCCT → mesh for renderer

Python

Full

render\-web

Three\.js / WebGPU viewport

TypeScript

Web\-only

render\-windows

Direct3D 12 viewport

C\+\+ / WinUI 3

Windows\-only

render\-macos

Metal viewport

Swift / SwiftUI

macOS\-only

mcp\-server

MCP protocol \+ tool registry

TypeScript

Full

ai\-agent\-loop

Claude integration \+ agent orchestration

TypeScript

Full — swap LLM

import\-bridge

Format parsing \+ entity recognition

Python

Full

comprehension\-engine

5\-pass DKD generation

Python \+ Claude API

Full

workbench\-sheetmetal

Sheet metal operations

Python

Independent WB

workbench\-weldments

Weldment profiles \+ cut list

Python

Independent WB

workbench\-surfacing

Advanced surface operations

Python

Independent WB

workbench\-electrical

KiCad bridge \+ 3D routing

Python \+ KiCad API

Independent WB

workbench\-piping

Pipe runs \+ isometrics

Python

Independent WB

workbench\-cam

Toolpath generation \+ G\-code

Python \+ OpenCAMLib

Independent WB

sim\-fea

CalculiX / Code\_Aster FEA

Python \(microservice\)

Independent solver

sim\-cfd

OpenFOAM CFD

Python \(microservice\)

Independent solver

sim\-motion

Kinematic / dynamic motion

Python

Independent solver

sim\-mesh

Gmsh mesh generation

Python

Independent solver

drawing\-engine

TechDraw\-based 2D drawings

Python \+ FreeCAD

Full

pdm\-service

Git LFS \+ PostgreSQL PDM

TypeScript

Full

bom\-service

BOM generation \+ management

TypeScript

Full

eco\-workflow

ECO \+ approval routing

TypeScript

Full

file\-export

STEP, STL, DXF, G\-code output

Python

Full

auth\-service

User auth \+ RBAC

TypeScript

Full

event\-bus

In\-process event pub/sub

TypeScript

Core infrastructure

storage\-service

S3\-compatible object storage

TypeScript

Full — swap backend

## 4\.2 Module Interface Contract \(Standard Pattern\)

Every module must implement this interface\. The Module Registry validates conformance at startup\.

interface IModule \{

  readonly id: string;              // e\.g\. "geometry\-kernel"

  readonly version: string;         // semver e\.g\. "1\.2\.0"

  readonly dependencies: string\[\];  // module IDs this module needs

  initialize\(config: ModuleConfig\): Promise<void>;

  health\(\): Promise<HealthStatus>;

  shutdown\(\): Promise<void>;

\}

interface IGeometryModule extends IModule \{

  createBox\(w: number, h: number, d: number\): ShapeHandle;

  extrude\(profile: SketchHandle, depth: number\): ShapeHandle;

  fillet\(shape: ShapeHandle, edges: EdgeId\[\], radius: number\): ShapeHandle;

  boolean\(a: ShapeHandle, b: ShapeHandle, op: BoolOp\): ShapeHandle;

  exportStep\(shape: ShapeHandle\): Buffer;

  // \.\.\. full geometry contract defined in geometry\-kernel/src/IGeometryModule\.ts

\}

*ⓘ  Rule: No module may import types from another module's src/\. All shared types live in @mcp\-cad/shared\-types package\.*

## 4\.3 Event Bus Architecture

Modules communicate asynchronously via the Event Bus\. This eliminates direct coupling between modules and enables features like undo/redo, audit logging, and real\-time UI updates without tight dependencies\.

__Event__

__Producer__

__Consumers__

__Payload__

feature\.added

feature\-dag

geometry\-kernel, tessellation\-svc, mcp\-server

FeatureNode

feature\.modified

feature\-dag

geometry\-kernel, tessellation\-svc, drawing\-engine

FeatureId, Params

geometry\.rebuilt

geometry\-kernel

tessellation\-svc, constraint\-solver, sim\-mesh

ShapeHandle\[\]

mesh\.ready

tessellation\-svc

render\-web, render\-windows, render\-macos

MeshData

sim\.completed

sim\-fea / sim\-cfd

mcp\-server, render\-\*, pdm\-service

SimResultHandle

assembly\.rebuilt

assembly\-engine

drawing\-engine, bom\-service, constraint\-solver

AssemblyTree

dkd\.completed

comprehension\-engine

mcp\-server \(unlocks write tools\)

DKDHandle

pdm\.committed

pdm\-service

eco\-workflow, bom\-service, audit\-log

RevisionRecord

mcp\.tool\_called

mcp\-server

audit\-log, ai\-agent\-loop

ToolCallRecord

# 5\. Data Architecture

## 5\.1 The Document Object Model

Every open design is a CADDocument — the single shared in\-memory object that all modules read and write\. It is the backbone of the "no file round\-tripping" guarantee\.

interface CADDocument \{

  id: string;                       // UUID

  metadata: DocumentMetadata;

  featureDAG: FeatureDAG;           // owned by feature\-dag module

  geometryCache: GeometryCache;     // owned by geometry\-kernel module

  assemblyTree: AssemblyTree;       // owned by assembly\-engine module

  sketchBank: SketchBank;           // owned by constraint\-solver module

  dkd: DesignKnowledgeDocument | null;  // set after comprehension pass

  simResults: Map<string, SimResult>;   // keyed by sim run ID

  activeWorkbench: WorkbenchId;

  isDirty: boolean;

\}

## 5\.2 Feature DAG Node Schema

interface FeatureNode \{

  id: string;                 // UUID — stable MCP resource address

  type: FeatureType;          // Extrude | Revolve | Fillet | Pattern | \.\.\.

  params: Record<string, ParametricValue>;

  parentIds: string\[\];        // depends on these features

  childIds: string\[\];         // these features depend on this

  suppressed: boolean;

  createdBy: "human" | "ai";  // attribution

  createdAt: ISO8601;

  changeHistory: ChangeRecord\[\];

\}

## 5\.3 PostgreSQL Schema Overview

__Table__

__Purpose__

__Key Columns__

documents

Document registry

id, name, owner\_id, created\_at, pdm\_repo\_path

revisions

PDM revision history

id, document\_id, rev\_label, commit\_sha, author\_id, status

parts

Part master data

id, part\_number, name, material, unit\_cost, supplier\_id

bom\_items

Bill of materials entries

id, assembly\_id, part\_id, quantity, position, revision\_id

users

User accounts

id, email, display\_name, role, org\_id

roles

RBAC roles

id, name, permissions \(JSONB\)

eco\_orders

Engineering Change Orders

id, document\_id, description, status, approver\_ids

dkd\_store

Design Knowledge Documents

id, document\_id, revision\_id, dkd\_json, confidence\_scores

mcp\_audit\_log

All MCP tool calls

id, document\_id, tool\_name, params, caller\_type, result, ts

sim\_jobs

Simulation job queue

id, document\_id, solver, status, result\_url, started\_at

workbench\_state

Per\-document workbench state

id, document\_id, workbench\_id, state\_json

# 6\. MCP Server Architecture

## 6\.1 MCP Tool Registry

The MCP Server maintains a tool registry\. Every module registers its tools at startup\. Tools are namespaced by module ID\. The AI agent receives the full tool list when it connects\.

__MCP Tool__

__Module__

__Description__

__Requires DKD?__

sketch\.create

constraint\-solver

Create a new 2D sketch on a face or plane

No \(native\)

sketch\.add\_line

constraint\-solver

Add a line to the active sketch

No

sketch\.add\_constraint

constraint\-solver

Add geometric or dimensional constraint

No

feature\.extrude

feature\-dag

Extrude a sketch profile

No \(native\)

feature\.fillet

feature\-dag

Add fillet to selected edges

No

feature\.modify

feature\-dag

Change a parameter on any feature

Yes \(imported\)

feature\.suppress

feature\-dag

Suppress a feature \(non\-destructive\)

No

feature\.rollback

feature\-dag

Roll back history to a specific feature

No

assembly\.add\_mate

assembly\-engine

Add a constraint mate between components

Yes \(imported\)

assembly\.check\_interference

assembly\-engine

Run interference / collision check

No

assembly\.get\_bom

bom\-service

Return structured bill of materials

No

sim\.run\_fea

sim\-fea

Submit FEA job \(async, returns job ID\)

No

sim\.get\_result

sim\-fea

Read result of completed FEA job

No

sim\.run\_cfd

sim\-cfd

Submit CFD job \(async\)

No

drawing\.create\_view

drawing\-engine

Create an orthographic drawing view

No

drawing\.add\_dimension

drawing\-engine

Add dimension annotation

No

pdm\.commit

pdm\-service

Commit current state as a new revision

No

pdm\.diff

pdm\-service

Compare two revisions

No

pdm\.get\_history

pdm\-service

Return revision history

No

import\.load\_file

import\-bridge

Import a foreign CAD file \(triggers comprehension\)

N/A

dkd\.get

comprehension\-engine

Read the DKD for the current document

N/A

export\.step

file\-export

Export geometry as STEP

No

export\.stl

file\-export

Export geometry as STL

No

export\.gcode

workbench\-cam

Generate G\-code \(requires CAM setup\)

No

## 6\.2 MCP Middleware Stack

Every MCP tool call passes through this middleware chain before reaching the module handler:

1. AuthMiddleware — validates API key or session token, resolves user \+ role
2. DocumentContextMiddleware — resolves document ID, loads CADDocument into request context
3. ComprehensionGateMiddleware — for write tools marked "Requires DKD", blocks if DKD absent or low confidence
4. RateLimitMiddleware — per\-user and per\-document rate limits to prevent runaway agent loops
5. AuditMiddleware — writes every call to mcp\_audit\_log before and after execution
6. ChangeTrackingMiddleware — wraps write operations in a changeset for undo/redo support
7. ToolHandler — the actual module method
8. EventPublishMiddleware — publishes relevant domain events to the Event Bus post\-execution

# 7\. Import Bridge and Comprehension Engine

## 7\.1 Supported Import Formats

__Format__

__Extension__

__Parser__

__Parametric Recovery__

STEP AP214/242

\.step \.stp

OCCT XDE reader

Feature names from XDE metadata

IGES

\.igs \.iges

OCCT IGES reader

Geometry only \(dumb B\-Rep\)

Native BREP

\.brep

OCCT BREP reader

Full \(if exported from our platform\)

DXF / DWG

\.dxf \.dwg

ezdxf \+ LibreCAD

2D sketch entities, layers preserved

STL / 3MF

\.stl \.3mf

OCCT mesh reader

Mesh → B\-Rep via surface reconstruction

IFC \(BIM\)

\.ifc

ifcopenshell

IFC entity tree → assembly structure

OBJ / FBX

\.obj \.fbx

OCCT / Open3D

Mesh only — no parametric recovery

SolidWorks \(via STEP\)

\.sldprt \.sldasm

User exports to STEP first \(v1\.0\)

XDE metadata partial recovery

FreeCAD native

\.FCStd

FreeCAD Python API

Full feature tree preserved

CadQuery script

\.py

CadQuery executor

Full parametric — script IS the history

## 7\.2 The 5\-Pass Comprehension Engine

Every imported document passes through exactly 5 sequential passes before any AI write action is permitted\.

__Pass__

__Name__

__Method__

__Output__

1

Geometry scan

OCCT topology walker — face/edge/vertex/volume census

GeometryScanReport JSON

2

Multi\-view visual render

8 rendered views → Claude vision API

VisualDescription text

3

Semantic intent inference

Claude cross\-references scan \+ visual \+ metadata

DesignIntentModel JSON

4

Dependency \+ risk map

OCCT adjacency traversal \+ feature DAG analysis

DependencyGraph JSON

5

DKD synthesis

Claude writes structured DKD from passes 1\-4

DKD stored at mcp://doc/\{id\}/dkd

## 7\.3 DKD Schema

interface DesignKnowledgeDocument \{

  documentId: string;

  generatedAt: ISO8601;

  identity: \{

    inferredPurpose: string;

    sourceFormat: string;

    parametricFidelity: "full" | "partial" | "dumb";

    materialInferred: string | null;

    envelopeMm: BoundingBox;

  \};

  featureInventory: FeatureSummary\[\];  // AI\-labelled feature list

  dependencyGraph: DependencyEdge\[\];   // change risk map

  criticalZones: CriticalZone\[\];       // load\-bearing, interface features

  unknowns: UnknownItem\[\];             // items Claude will ask user about

  confidenceScores: \{

    geometryUnderstood: number;        // 0\-1

    intentRecovered: number;           // 0\-1

    overallConfidence: number;         // 0\-1

  \};

  claudeStatement: string;             // plain English summary shown to user

\}

# 8\. Scalability Architecture

## 8\.1 Scaling Dimensions

__Component__

__Scaling Strategy__

__Bottleneck Addressed__

Core platform \(web\)

Horizontal pod scaling \(Kubernetes\)

Concurrent user sessions

MCP Server

Stateless — scale horizontally behind load balancer

Concurrent AI agent connections

Geometry kernel

In\-process \(cannot distribute — shared memory model\)

Not a bottleneck for single document

Tessellation service

Separate worker pool — stateless, scale independently

Large assembly rendering throughput

sim\-fea \(CalculiX\)

Job queue \(Redis\) \+ worker pool — each job is isolated

Simulation throughput

sim\-cfd \(OpenFOAM\)

Job queue \+ HPC cluster integration \(optional\)

Large CFD jobs

PostgreSQL

Read replicas for BOM/history queries; primary for writes

Read\-heavy metadata queries

PDM \(Git LFS\)

Gitea self\-hosted or GitHub Enterprise — standard scaling

File versioning throughput

Object storage

S3\-compatible \(MinIO self\-hosted or AWS S3\)

Simulation result storage

Event bus

In\-process for core; Redis Pub/Sub for cross\-service

Event fanout at scale

AI comprehension

Async job queue — comprehension pass is non\-blocking

Large file import throughput

## 8\.2 Performance Targets

__Operation__

__Target__

__Measurement Method__

3D viewport first render \(web, <500 faces\)

< 200ms

Time from geometry\.rebuilt event to first paint

3D viewport first render \(Windows/macOS, <10k faces\)

< 80ms

Native frame time

Feature rebuild \(single extrude change\)

< 100ms

feature\.modified → geometry\.rebuilt latency

Feature rebuild \(large assembly, 1000\+ parts\)

< 2s

Same path, measured at 1000\-part benchmark

FEA submission to result available \(simple part\)

< 30s

sim\.run\_fea → sim\.completed latency

STEP import \(10MB file\)

< 5s

import\.load\_file → geometry available

Comprehension pass \(typical part\)

< 20s

import\.load\_file → dkd\.completed

MCP tool call round\-trip \(read\)

< 50ms

Tool call to response, p99

MCP tool call round\-trip \(write \+ rebuild\)

< 500ms

Same, p99 for simple features

DXF export \(full drawing set\)

< 3s

export\.dxf → file available

# 9\. Security Architecture

## 9\.1 Authentication and Authorization

- Authentication: JWT tokens \(15min expiry\) \+ refresh tokens \(7 days\), OAuth2 support for enterprise SSO
- RBAC: roles \(Viewer, Designer, Engineer, Admin, AIAgent\) with permission sets stored in PostgreSQL
- MCP agent tokens: separate token type with explicit tool\-level permissions — an AI agent can be restricted to read\-only or specific document access
- All tokens are signed with RS256; public keys rotated every 30 days

## 9\.2 AI Action Safety Controls

- Comprehension gate: no write MCP tool executes without completed DKD
- Critical zone protection: features flagged as critical in DKD require user confirmation before AI modification
- Rate limiting: AI agents are rate\-limited per token and per document to prevent runaway loops
- Full audit trail: every MCP call \(human and AI\) is logged immutably to mcp\_audit\_log with tool name, parameters, result, and caller identity
- Rollback always available: every AI write is wrapped in a changeset and can be rolled back in one call

## 9\.3 Data Security

- All data encrypted at rest \(AES\-256\) in PostgreSQL and object storage
- All network traffic over TLS 1\.3
- Document access controlled at document level — users can only load documents their role permits
- Simulation workers run in isolated containers with no network access except job queue
- Secrets management via HashiCorp Vault or AWS Secrets Manager — no secrets in environment variables

# 10\. Deployment Architecture

## 10\.1 Web Application Deployment

- Frontend: React \+ TypeScript SPA, deployed to CDN \(CloudFront / Vercel\)
- Backend: Kubernetes cluster \(EKS / GKE / self\-hosted\), minimum 3 replicas per service
- Database: PostgreSQL 15 with read replicas, daily backups to S3
- PDM: Gitea or GitHub Enterprise, self\-hosted for data sovereignty option
- Simulation workers: separate node pool with GPU instances for large FEA/CFD
- Object storage: MinIO \(self\-hosted\) or S3 \(cloud\)

## 10\.2 Windows Application Deployment

- Distribution: MSIX package via Microsoft Store or enterprise SCCM/Intune deployment
- Update mechanism: Windows Package Manager \(winget\) or built\-in auto\-updater with delta packages
- Backend connection: connects to same REST/MCP backend as web; all business logic is server\-side
- Offline mode: local OCCT process, local SQLite for metadata cache, sync to server on reconnect
- Direct3D 12 required: Windows 10 1903\+ minimum, Windows 11 recommended

## 10\.3 macOS Application Deployment

- Distribution: Mac App Store \(sandboxed\) or direct DMG distribution \(notarized\)
- Update mechanism: Sparkle framework for auto\-update on direct distribution; App Store for managed
- Backend connection: same as Windows — all business logic server\-side
- Offline mode: same as Windows but using local SQLite \+ macOS file coordination
- Metal required: macOS 12 \(Monterey\) minimum; Apple Silicon builds are universal binary
- Retina / ProMotion: render loop runs at display native refresh rate \(up to 120Hz on ProMotion displays\)

## 10\.4 Infrastructure as Code

- All infrastructure defined in Terraform — fully reproducible environments
- Kubernetes manifests in Helm charts — parameterized per environment \(dev/staging/prod\)
- CI/CD: GitHub Actions — build, test, package, deploy on merge to main
- Monitoring: Prometheus \+ Grafana for metrics; OpenTelemetry for distributed tracing; Loki for logs
- Alerting: PagerDuty integration for P1/P2 incidents \(SLA: 99\.9% uptime for web, 5\-min RTO\)

# 11\. Complete Technology Stack

__Layer__

__Technology__

__Version__

__License__

Geometry kernel

Open CASCADE Technology \(OCCT\)

7\.7\+

LGPL 2\.1

OCCT Python wrapper

PythonOCC / OCC

7\.7\+

LGPL 2\.1

Parametric scripting

CadQuery

2\.x

Apache 2\.0

Constraint solver

SolveSpace \(library mode\)

3\.x

GPL 3\.0

FEA solver

CalculiX

2\.21\+

GPL 2\.0

Multiphysics FEA

Code\_Aster

16\+

GPL 3\.0

CFD solver

OpenFOAM

v2312\+

GPL 3\.0

FSI coupling

preCICE

3\.x

LGPL 3\.0

Mesh generation

Gmsh

4\.x

GPL 2\+

CAM toolpath

OpenCAMLib

latest

LGPL 2\.1

DXF/DWG parsing

ezdxf

1\.x

MIT

IFC parsing

ifcopenshell

0\.7\+

LGPL 3\.0

Web rendering

Three\.js

r155\+

MIT

Windows rendering

Direct3D 12 / WinUI 3

Win10\+

Microsoft

macOS rendering

Metal / MetalKit / SwiftUI

macOS 12\+

Apple

Frontend framework

React 18 \+ TypeScript 5

Latest

MIT

State management

Zustand

4\.x

MIT

Backend framework

FastAPI \(Python\) \+ Hono \(TS\)

Latest

MIT

MCP SDK

Anthropic MCP TypeScript SDK

Latest

MIT

AI provider

Anthropic Claude API

claude\-sonnet\-4\-6

Commercial

Database

PostgreSQL

15\+

PostgreSQL License

Cache / Queue

Redis

7\+

BSD

Object storage

MinIO / AWS S3

Latest

AGPL / Commercial

PDM versioning

Git \+ Git LFS

Latest

GPL 2\.0 / MIT

PDM hosting

Gitea \(self\-hosted\)

1\.21\+

MIT

Container runtime

Docker \+ Kubernetes

Latest

Apache 2\.0

IaC

Terraform

1\.6\+

BUSL 1\.1

CI/CD

GitHub Actions

N/A

Commercial

Observability

Prometheus \+ Grafana \+ Loki

Latest

Apache 2\.0

Tracing

OpenTelemetry \+ Jaeger

Latest

Apache 2\.0

Secrets

HashiCorp Vault

1\.15\+

BUSL 1\.1

# 12\. Architectural Risks and Mitigations

__Risk__

__Impact__

__Probability__

__Mitigation__

OCCT performance with 10k\+ part assemblies

High

Medium

Lazy loading, level\-of\-detail tessellation, selective rebuild

CalculiX/OpenFOAM setup complexity for cloud workers

Medium

High

Pre\-built Docker images with all solvers; job isolation via containers

Claude API latency for comprehension pass

Medium

Low

Async pass — non\-blocking UI; progress shown to user; caching DKDs per file hash

Git LFS storage costs at enterprise scale

Medium

Medium

Configurable retention policy; binary delta compression; CDN for large file access

Direct3D 12 / Metal renderer parity maintenance

High

Medium

Shared tessellation service output — renderers only differ in GPU API calls, not scene logic

MCP spec evolution breaking existing tools

High

Low

Version\-pin MCP SDK; abstract behind internal ToolGateway interface; integration tests

GPL license propagation from SolveSpace / CalculiX

High

Medium

Legal review; GPL components isolated to separate processes; LGPL alternatives evaluated

AI agent runaway loops causing document corruption

High

Low

Rate limiting, comprehension gate, changeset rollback, human\-in\-the\-loop confirmation for critical zones

