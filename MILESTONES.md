
# MCP-CAD Platform - Milestone Tracker

> **Single Source of Truth** for build progress  
> Last Updated: 2026-04-17  
> Current Phase: **Phase 4 - Enterprise + Scale**  
> Total Tests: **159+** (111+ TypeScript + 48+ Python)

---

## Status Legend

| Status | Meaning |
|--------|---------|
| `[ ]` | Not Started |
| `[~]` | In Progress |
| `[x]` | Complete |
| `[!]` | Blocked |

---

## Phase 0 - Foundation (Target: Months 1-3)

**Goal**: Core infrastructure that everything else builds on

### M0.1 - Project Infrastructure
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.1.1 | Initialize monorepo with Turborepo | `[x]` | `turbo --version` runs, `turbo run build` succeeds with no packages | pending |
| M0.1.2 | Create `packages/shared-types` | `[x]` | TypeScript compiles, exports `IModule` interface | pending |
| M0.1.3 | Create `packages/event-bus` | `[x]` | Unit tests pass: publish/subscribe works (7/7) | pending |
| M0.1.4 | Create `packages/module-registry` | `[x]` | Unit tests pass: register/resolve/dependency-order (11/11) | pending |
| M0.1.5 | Setup ESLint + Prettier + TypeScript strict | `[x]` | `turbo run lint` passes with no errors | pending |
| M0.1.6 | Setup Jest for unit testing | `[x]` | `turbo run test` runs (18 tests pass) | pending |
| M0.1.7 | Create Docker Compose for local dev | `[x]` | `docker-compose up` starts PostgreSQL + Redis | pending |

### M0.2 - Geometry Kernel Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.2.1 | Setup Python environment (PythonOCC) | `[x]` | CadQuery + OCP (OCCT 7.8) installed, Python 3.13 | pending |
| M0.2.2 | Create `packages/geometry-kernel` scaffold | `[x]` | GeometryKernel class with shape cache | pending |
| M0.2.3 | Implement `createBox(w,h,d)` | `[x]` | 6 tests pass: handle, volume, bbox, faces, edges | pending |
| M0.2.4 | Implement `createCylinder(r,h)` | `[x]` | Volume = pi*r^2*h, cylindrical face detected | pending |
| M0.2.5 | Implement `createSphere(r)` | `[x]` | Volume = 4/3*pi*r^3, face detected | pending |
| M0.2.6 | Implement `extrude(sketch, depth)` | `[x]` | Extrude implemented via CadQuery | pending |
| M0.2.7 | Implement `fillet(shape, edges, r)` | `[x]` | Edge count increases, volume decreases | pending |
| M0.2.8 | Implement `boolean(a, b, op)` | `[x]` | Union/subtract/intersect volumes correct | pending |
| M0.2.9 | Implement `exportStep(shape)` | `[x]` | File created, re-import volume matches | pending |
| M0.2.10 | Implement `importStep(data)` | `[x]` | Import works, invalid file raises error | pending |

### M0.3 - Feature DAG Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.3.1 | Create `packages/feature-dag` scaffold | `[x]` | Module implements `IModule` interface | pending |
| M0.3.2 | Implement FeatureNode data structure | `[x]` | Test: create node, set params, AI/human attribution | pending |
| M0.3.3 | Implement DAG add/remove operations | `[x]` | Test: add 3, remove middle, children orphaned | pending |
| M0.3.4 | Implement topological sort for rebuild | `[x]` | Test: rebuild order respects dependencies | pending |
| M0.3.5 | Implement rollback mechanism | `[x]` | Test: rollback + undo restores state | pending |
| M0.3.6 | Integrate with geometry-kernel | `[x]` | Event bus integration, modify publishes events | pending |

### M0.4 - Constraint Solver Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.4.1 | Setup SolveSpace library bindings | `[x]` | Pure-Python solver (SolveSpace won't build on Py3.13/Win) | pending |
| M0.4.2 | Create `packages/constraint-solver` scaffold | `[x]` | Sketch + ConstraintSolver classes | pending |
| M0.4.3 | Implement Sketch data structure | `[x]` | Test: create sketch, add entities (5 tests) | pending |
| M0.4.4 | Implement add_line, add_circle, add_arc | `[x]` | Test: entities created with correct params | pending |
| M0.4.5 | Implement constraint types (coincident, parallel, etc.) | `[x]` | Test: parallel, coincident, distance, horizontal, vertical | pending |
| M0.4.6 | Implement DOF calculation | `[x]` | Test: line=4 DOF, +horizontal=3, fully constrained=0 | pending |
| M0.4.7 | Implement sketch close (profile generation) | `[x]` | Test: closed sketch validates, unclosed doesn't | pending |

### M0.5 - Tessellation Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.5.1 | Create `packages/tessellation-svc` scaffold | `[x]` | TessellationService + MeshData classes | pending |
| M0.5.2 | Implement OCCT shape to mesh conversion | `[x]` | Box produces >=12 triangles, indices in range | pending |
| M0.5.3 | Implement mesh data format (vertices, normals, indices) | `[x]` | Normals = unit vectors, same length as vertices | pending |
| M0.5.4 | Implement LOD (level of detail) control | `[x]` | High/low tolerance produces different counts | pending |

### M0.6 - MCP Server Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.6.1 | Create `packages/mcp-server` scaffold | `[x]` | MCPServer + ToolRegistry classes | pending |
| M0.6.2 | Implement tool registry | `[x]` | Register/list/filter by role (4 tests) | pending |
| M0.6.3 | Implement stdio transport | `[ ]` | Deferred to Phase 1 | |
| M0.6.4 | Implement HTTP/SSE transport | `[x]` | Express.js transport: /mcp/tools/list, /mcp/tools/call | pending |
| M0.6.5 | Implement auth middleware | `[x]` | Role-based authorization, reject unauthorized | pending |
| M0.6.6 | Implement audit middleware | `[x]` | Every tool call logged with caller/params/result | pending |
| M0.6.7 | Register geometry-kernel tools | `[x]` | 8 tools registered: create_box/cylinder/sphere, boolean, fillet, tessellate, mass_properties, bounding_box | pending |

### M0.7 - Auth Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.7.1 | Create `packages/auth-service` scaffold | `[x]` | AuthService class implements IModule | pending |
| M0.7.2 | Implement JWT generation/validation | `[x]` | Generate, validate, reject tampered (5 tests) | pending |
| M0.7.3 | Implement user login endpoint | `[x]` | Login returns token+refresh, rejects bad creds | pending |
| M0.7.4 | Implement RBAC roles | `[x]` | 5 roles with distinct permissions (6 tests) | pending |

### M0.8 - Database Setup
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.8.1 | Create PostgreSQL schema (users, documents, revisions) | `[x]` | 12 tables created, migrations run clean | pending |
| M0.8.2 | Create MCP audit log table | `[x]` | mcp_audit_log with indexes on ts, tool, doc | pending |
| M0.8.3 | Create feature_dag persistence | `[x]` | feature_dag table with JSONB storage | pending |

### M0.9 - Web App Shell
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.9.1 | Create `apps/web` with Vite + React | `[x]` | Vite build succeeds, React 19 + TS | pending |
| M0.9.2 | Implement application shell layout | `[x]` | Ribbon, FeatureTree, Viewport, Properties, StatusBar | pending |
| M0.9.3 | Setup Zustand stores (document, ui) | `[x]` | documentStore + uiStore with all state | pending |
| M0.9.4 | Implement Three.js WebGPU viewport | `[x]` | Renders test cube with lighting, grid, axes | pending |
| M0.9.5 | Implement IViewport interface | `[x]` | Viewport renders BufferGeometry from scene store | pending |
| M0.9.6 | Connect to MCP server | `[x]` | MCP client service calls tools via HTTP transport | pending |
| M0.9.7 | Implement basic feature tree UI | `[x]` | FeatureTreePanel shows features from store | pending |

### M0.10 - CI/CD Pipeline
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.10.1 | Create GitHub Actions workflow | `[x]` | CI: lint, test (TS+Python), build web app | pending |
| M0.10.2 | Create Docker build for backend services | `[ ]` | Deferred to Phase 1 | |
| M0.10.3 | Setup test coverage reporting | `[ ]` | Deferred to Phase 1 | |

---

## Phase 0 - Integration Milestone

| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.INT.1 | End-to-end: Create box via web UI | `[x]` | Click "Box" in UI → MCP call → Python geometry → tessellation → mesh in viewport | pending |
| M0.INT.2 | End-to-end: Create box via MCP tool | `[x]` | Call `geometry.create_box` via MCP HTTP, returns ShapeHandle + mesh | pending |
| M0.INT.3 | End-to-end: Extrude sketch via UI | `[x]` | Extrude button: sketch.create → add_rectangle → close → extrude → tessellate → viewport | pending |
| M0.INT.4 | End-to-end: Feature tree reflects history | `[x]` | Create features via ribbon, tree shows all in order | pending |

---

## Phase 1 - Core CAD (Target: Months 4-6)

**Goal**: SolidWorks-equivalent part modelling + AI + import/export

### M1.1 - Full Feature Set (Geometry Kernel)
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.1.1 | Implement `revolve(sketch, axis, angle)` | `[x]` | 360°=1178.1mm³, 180°=589.0mm³, X/Y/Z axes, 1008 tris | pending |
| M1.1.2 | Implement `sweep(profile, path)` | `[x]` | Sweep circle r=5 along 50mm → vol=3927.0 ✓ | 2026-04-09 |
| M1.1.3 | Implement `loft(profiles[], guides?)` | `[x]` | Loft r=10→r=5 over 30mm → vol=5497.8 ✓ | 2026-04-09 |
| M1.1.4 | Implement `offset(shape, distance)` | `[x]` | Box 10³→offset+2→14³=2744 ✓ | 2026-04-09 |
| M1.1.5 | Implement `pattern_linear(shape, dir, count, spacing)` | `[x]` | 3×box along X → vol=3000 ✓ | 2026-04-09 |
| M1.1.6 | Implement `pattern_circular(shape, axis, count)` | `[x]` | 4 around Z → vol=625 (non-sym) ✓ | 2026-04-09 |
| M1.1.7 | Implement `mirror(shape, plane)` | `[x]` | Mirror across YZ → vol=375 ✓ | 2026-04-09 |
| M1.1.8 | Implement `hole_wizard(shape, face, pos, type, size)` | `[x]` | Through-hole d=10 on 20³ box → vol=6429.2 ✓ | 2026-04-09 |
| M1.1.9 | Register M1.1 tools as MCP tools + API endpoints | `[x]` | 24 MCP tools registered, build+tests pass ✓ | 2026-04-09 |
| M1.1.10 | Add M1.1 feature buttons to web UI ribbon | `[x]` | Revolve/Sweep/Loft buttons + mcpClient functions ✓ | 2026-04-09 |

### M1.2 - Assembly Engine
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.2.1 | Create `packages/assembly-engine` scaffold | `[x]` | IModule interface, build, 20 tests pass ✓ | 2026-04-09 |
| M1.2.2 | Implement component add/remove | `[x]` | Add 3 parts, remove 1, tree correct ✓ | 2026-04-09 |
| M1.2.3 | Implement mate constraints (coincident, parallel, distance) | `[x]` | Coincident + distance mates position correctly ✓ | 2026-04-09 |
| M1.2.4 | Implement interference check | `[x]` | Detect overlapping + distant components ✓ | 2026-04-09 |
| M1.2.5 | Implement BOM extraction | `[x]` | Flat BOM: 5 parts → 3 entries with quantities ✓ | 2026-04-09 |
| M1.2.6 | Register assembly MCP tools | `[x]` | 6 assembly tools, 30 total MCP tools ✓ | 2026-04-09 |

### M1.3 - PDM Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.3.1 | Create `packages/pdm-service` scaffold | `[x]` | IModule interface, 19 tests pass ✓ | 2026-04-09 |
| M1.3.2 | Implement revision commit (serialize + store) | `[x]` | Commit creates record with SHA, label, snapshot ✓ | 2026-04-09 |
| M1.3.3 | Implement revision history + checkout | `[x]` | History ordered, checkout restores snapshot ✓ | 2026-04-09 |
| M1.3.4 | Implement diff between revisions | `[x]` | Added/removed/modified feature detection ✓ | 2026-04-09 |
| M1.3.5 | Register PDM MCP tools | `[x]` | 4 PDM tools, 34 total MCP tools ✓ | 2026-04-09 |

### M1.4 - Import Bridge
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.4.1 | Import/export API endpoints in geometry-kernel | `[x]` | 6 endpoints: import STEP/IGES, export STEP/STL/DXF ✓ | 2026-04-09 |
| M1.4.2 | Implement STEP import via geometry-kernel | `[x]` | STEP round-trip: box 15³→export→reimport→vol=3375 ✓ | 2026-04-09 |
| M1.4.3 | Implement IGES import | `[x]` | IGES import endpoint + kernel method ✓ | 2026-04-09 |
| M1.4.4 | Implement STEP/STL/DXF export | `[x]` | STL=684 bytes, DXF=1772 bytes, STEP=15504 bytes ✓ | 2026-04-09 |
| M1.4.5 | Add import/export UI (file dialog + export buttons) | `[x]` | Import button + STEP/STL export buttons ✓ | 2026-04-09 |
| M1.4.6 | Register import/export MCP tools | `[x]` | 5 tools: import.step/iges, export.step/stl/dxf, 39 total ✓ | 2026-04-09 |

### M1.5 - Comprehension Engine
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.5.1 | Create `packages/comprehension-engine` scaffold | `[x]` | Module implements IModule | |
| M1.5.2 | Implement Pass 1: geometry scan | `[x]` | Scan produces GeometryScanReport | |
| M1.5.3 | Implement Pass 2: multi-view tessellation | `[x]` | 8 rendered views as images | |
| M1.5.4 | Implement Pass 3: design intent (Claude vision) | `[x]` | Claude generates DesignIntentModel | |
| M1.5.5 | Implement Pass 4: dependency graph | `[x]` | OCCT adjacency traversal → DependencyGraph | |
| M1.5.6 | Implement Pass 5: DKD synthesis | `[x]` | Claude generates full DKD document | |
| M1.5.7 | Register comprehension MCP tools | `[x]` | comprehension.run, get_dkd, get_status | |

### M1.6 - AI Agent Loop
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.6.1 | Create `packages/ai-agent-loop` scaffold | `[x]` | Module implements IModule | |
| M1.6.2 | Implement system prompt construction (DKD injection) | `[x]` | Prompt includes tool list + DKD + safety rules | |
| M1.6.3 | Implement Claude tool-call loop | `[x]` | Claude calls MCP tools, receives results, loops | |
| M1.6.4 | Implement AI chat panel in web UI | `[x]` | User types message → AI responds + calls tools | |
| M1.6.5 | Register AI agent MCP tools | `[x]` | agent.chat, agent.get_history | |

### M1.7 - Drawing Engine
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.7.1 | Create `packages/drawing-engine` scaffold | `[x]` | Module implements IModule | |
| M1.7.2 | Implement 2D view projection (front, top, right, iso) | `[x]` | 9 tests: box/cylinder projections, bounds, scale, iso, errors ✓ | |
| M1.7.3 | Implement dimension annotations | `[x]` | 4 types (linear/angular/radius/diameter), formatting ✓ | |
| M1.7.4 | Implement drawing sheet layout | `[x]` | 7 sheet sizes, title block, view positioning + scale ✓ | |
| M1.7.5 | Register drawing MCP tools | `[x]` | 5 tools: create_sheet, create_view, add_dimension, get_sheet, list_sheets ✓ | |

### M1.8 - Windows Application *(Deferred to end of project)*
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.8.1 | Create `apps/windows` scaffold (WinUI 3) | `[ ]` | App launches with shell layout | |
| M1.8.2 | Implement Direct3D 12 viewport renderer | `[ ]` | Renders mesh from tessellation data | |
| M1.8.3 | Implement WebView2 bridge for shared UI | `[ ]` | Ribbon, feature tree, properties via web components | |
| M1.8.4 | Implement local geometry kernel (embedded Python) | `[ ]` | Offline OCCT operations without server | |

---

## Phase 2 - Domain Workbenches (Target: Months 7-9)

**Goal**: Industry-specific toolsets + PDM workflows

### M2.1 - Sheet Metal Workbench
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M2.1.1 | Create `packages/workbench-sheet-metal` scaffold | `[x]` | IModule, 21 tests, build + lint clean ✓ | |
| M2.1.2 | Implement base flange (flat sheet from sketch) | `[x]` | Volume correct, bbox correct, rejects invalid dims ✓ | |
| M2.1.3 | Implement bend operation | `[x]` | Bend changes bbox height, K-factor applied ✓ | |
| M2.1.4 | Implement edge flange | `[x]` | Flange increases volume, invalid edge rejected ✓ | |
| M2.1.5 | Implement hem (folded edge) | `[x]` | Closed/open/teardrop hem types, volume increases ✓ | |
| M2.1.6 | Implement flat pattern (unfold) | `[x]` | Bend lines + BD math verified, no-bend case correct ✓ | |
| M2.1.7 | Implement sheet metal cut (punch/notch) | `[x]` | Cut reduces volume, unknown handle raises ✓ | |
| M2.1.8 | Register sheet metal MCP tools | `[x]` | 6 tools: base_flange, bend, edge_flange, hem, unfold, cut ✓ | |

### M2.2 - Weldments Workbench
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M2.2.1 | Create `packages/workbench-weldments` scaffold | `[x]` | IModule, 21 tests, build + lint clean ✓ | |
| M2.2.2 | Implement structural profile library | `[x]` | 10 standard profiles (I/C/tube/angle), area+weight calc ✓ | |
| M2.2.3 | Implement add_profile (sweep profile along path) | `[x]` | Sweep rect-tube/round-tube/I-beam/angle, 5 Python tests ✓ | |
| M2.2.4 | Implement trim/extend at joints | `[x]` | Miter (boolean cut), cope, butt trim types ✓ | |
| M2.2.5 | Implement weld bead annotation | `[x]` | Fillet/groove/spot/plug with symbols ✓ | |
| M2.2.6 | Implement cut list generation | `[x]` | Group by profile+length, quantities, weights ✓ | |
| M2.2.7 | Register weldment MCP tools | `[x]` | 4 tools: add_profile, trim, weld_bead, cut_list ✓ | |

### M2.3 - Surfacing Workbench
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M2.3.1 | Create `packages/workbench-surfacing` scaffold | `[x]` | IModule, 18 tests, build + lint clean ✓ | |
| M2.3.2 | Implement boundary surface | `[x]` | BRepFill_Filling from edge curves ✓ | |
| M2.3.3 | Implement freeform surface (NURBS edit) | `[x]` | Geom_BSplineSurface from control point grid ✓ | |
| M2.3.4 | Implement surface thicken (to solid) | `[x]` | BRepOffsetAPI_MakeOffsetShape, 3 directions ✓ | |
| M2.3.5 | Implement surface trim/split | `[x]` | Boolean common with tool shape ✓ | |
| M2.3.6 | Implement surface flatten (approximate) | `[x]` | Approximate 2D pattern with deviation metric ✓ | |
| M2.3.7 | Register surfacing MCP tools | `[x]` | 5 tools: boundary, freeform, thicken, trim, flatten ✓ | |

### M2.4 - BOM Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M2.4.1 | Create `packages/bom-service` scaffold | `[x]` | Module implements IModule, build + lint clean ✓ | |
| M2.4.2 | Implement multi-level BOM tree | `[x]` | Assembly → hierarchical BOM with quantities at each level ✓ | |
| M2.4.3 | Implement part numbering scheme | `[x]` | Auto-assign part numbers with configurable format ✓ | |
| M2.4.4 | Implement BOM comparison (diff two revisions) | `[x]` | Detect added/removed/quantity-changed items between BOMs ✓ | |
| M2.4.5 | Implement BOM export (CSV, JSON, Excel-compatible) | `[x]` | Export BOM in multiple formats with correct data ✓ | |
| M2.4.6 | Register BOM MCP tools | `[x]` | 8 tools: create, add_item, flatten, compare, export, list, set_part_number, set_numbering_scheme ✓ | |

### M2.5 - ECO Workflow
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M2.5.1 | Create `packages/eco-workflow` scaffold | `[x]` | Module implements IModule, build + lint clean ✓ | |
| M2.5.2 | Implement ECO creation + lifecycle states | `[x]` | Draft → InReview → Approved → Released → Closed ✓ | |
| M2.5.3 | Implement approval routing | `[x]` | Route ECO to reviewers, track approve/reject per reviewer ✓ | |
| M2.5.4 | Implement revision gating | `[x]` | Block PDM release unless linked ECO is approved ✓ | |
| M2.5.5 | Implement ECO impact analysis | `[x]` | List all documents/assemblies affected by change ✓ | |
| M2.5.6 | Register ECO MCP tools | `[x]` | 7 tools: create, submit, approve, reject, impact, can_release, list ✓ | |

---

## Phase 3 — Simulation (Doc 08 §Phase 3, Doc 02 §9)

### M3.1 - Simulation Job Manager
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.1.1 | Create `packages/sim-manager` scaffold | `[x]` | Module implements IModule + ISimulationModule, build + lint clean ✓ | |
| M3.1.2 | Implement job submission + queue | `[x]` | submitJob returns JobId, jobs queued in-memory with params ✓ | |
| M3.1.3 | Implement job status tracking | `[x]` | getJobStatus returns pending/running/completed/failed/cancelled ✓ | |
| M3.1.4 | Implement job cancellation | `[x]` | cancelJob transitions running→cancelled ✓ | |
| M3.1.5 | Implement result storage + retrieval | `[x]` | getResult returns SimResult with fields + summary ✓ | |
| M3.1.6 | Register simulation MCP tools | `[x]` | 5 tools: sim.submit, sim.status, sim.result, sim.cancel, sim.list ✓ | |

### M3.2 - Mesh Generation Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.2.1 | Create `packages/mesh-generator` scaffold | `[x]` | Module implements IModule, build + lint clean ✓ | |
| M3.2.2 | Implement mesh generation from geometry | `[x]` | Generate tet4/tet10/hex8/hex20/tri3/tri6/quad4/quad8 meshes ✓ | |
| M3.2.3 | Implement mesh quality metrics | `[x]` | Compute aspect ratio, skewness, Jacobian with pass/fail ✓ | |
| M3.2.4 | Implement mesh refinement zones | `[x]` | Local refinement around specified regions/faces ✓ | |
| M3.2.5 | Implement mesh export (Gmsh, CalculiX, VTK) | `[x]` | Export in .msh, .inp, .vtk, .stl formats ✓ | |
| M3.2.6 | Register mesh MCP tools | `[x]` | 4 tools: mesh.generate, mesh.refine, mesh.quality, mesh.export ✓ | |

### M3.3 - FEA Module (Structural Analysis)
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.3.1 | Create `packages/fea-solver` scaffold | `[x]` | Module implements IModule, build + lint clean ✓ | |
| M3.3.2 | Implement material library | `[x]` | 5 standard materials (Steel×2, Aluminum, Titanium, Copper) + custom ✓ | |
| M3.3.3 | Implement boundary condition setup | `[x]` | Fixed, pinned, roller, displacement, force, pressure, temperature ✓ | |
| M3.3.4 | Implement linear static solver | `[x]` | Simplified analytical solver with convergence + reaction forces ✓ | |
| M3.3.5 | Implement result post-processing | `[x]` | Von Mises, principal stress, displacement, safety factor summaries ✓ | |
| M3.3.6 | Register FEA MCP tools | `[x]` | 6 tools: fea.setup, add_material, add_bc, solve, results, list_materials ✓ | |

### M3.4 - CFD Module (Flow Analysis)
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.4.1 | Create `packages/cfd-solver` scaffold | `[x]` | Module implements IModule, build + lint clean ✓ | |
| M3.4.2 | Implement flow domain setup | `[x]` | Fluid library (Air/Water/Oil) + inlet/outlet/wall/symmetry boundaries ✓ | |
| M3.4.3 | Implement steady-state solver | `[x]` | Simplified SIMPLE solver with Re, Cd, mass flow rate ✓ | |
| M3.4.4 | Implement result extraction | `[x]` | Velocity/pressure fields, Cd/Cl, reaction forces, residuals ✓ | |
| M3.4.5 | Register CFD MCP tools | `[x]` | 4 tools: cfd.setup, cfd.set_boundary, cfd.solve, cfd.results ✓ | |

### M3.5 - Motion Simulation
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.5.1 | Create `packages/motion-sim` scaffold | `[x]` | Module implements IModule, build + lint clean ✓ | |
| M3.5.2 | Implement kinematic joints | `[x]` | Revolute, prismatic, cylindrical, spherical, fixed joints ✓ | |
| M3.5.3 | Implement forward kinematics solver | `[x]` | Euler integration with interpolated joint inputs ✓ | |
| M3.5.4 | Implement dynamic forces + gravity | `[x]` | Forces/torques/gravity with reaction force computation ✓ | |
| M3.5.5 | Register motion MCP tools | `[x]` | 5 tools: add_body, add_joint, add_force, simulate, results ✓ | |

### M3.6 - CAM Workbench
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.6.1 | Create `packages/workbench-cam` scaffold | `[x]` | Module implements IModule, build + lint clean | 2026-04-16 |
| M3.6.2 | Implement machining setup (stock, WCS) | `[x]` | Define stock dimensions, work coordinate system, tool table | 2026-04-16 |
| M3.6.3 | Implement pocket + profile operations | `[x]` | Generate 2.5D toolpaths for pocket clearing and profile contouring | 2026-04-16 |
| M3.6.4 | Implement G-code generation | `[x]` | Export toolpaths as G-code with configurable post-processor | 2026-04-16 |
| M3.6.5 | Implement toolpath simulation | `[x]` | Material removal visualization, collision detection | 2026-04-16 |
| M3.6.6 | Register CAM MCP tools | `[x]` | cam.setup, cam.add_tool, cam.add_operation, cam.simulate, cam.export_gcode, cam.list_setups | 2026-04-16 |

### M3.7 - Electrical Workbench
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M3.7.1 | Create `packages/workbench-electrical` scaffold | `[x]` | Module implements IModule, build + lint clean | 2026-04-16 |
| M3.7.2 | Implement schematic editor (components + nets) | `[x]` | Place components, draw nets, assign footprints, DRC | 2026-04-16 |
| M3.7.3 | Implement 3D harness routing | `[x]` | Route wire bundles through 3D assembly with bend radius | 2026-04-16 |
| M3.7.4 | Implement BOM integration for electrical components | `[x]` | Electrical components appear in BOM with part numbers | 2026-04-16 |
| M3.7.5 | Register electrical MCP tools | `[x]` | electrical.add_component, electrical.create_net, electrical.route_wire, electrical.harness_flatten, electrical.run_drc, electrical.bom, electrical.export | 2026-04-16 |

---

## Phase 4 — Enterprise + Scale (Doc 08 §Phase 4)

### M4.1 - SSO / Enterprise Authentication
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M4.1.1 | Create `packages/auth-sso` scaffold | `[x]` | Module implements IModule, build + lint clean | 2026-04-16 |
| M4.1.2 | Implement SAML 2.0 provider | `[x]` | Parse SAML assertions, extract user attributes, map to UserRole | 2026-04-16 |
| M4.1.3 | Implement OIDC provider | `[x]` | Authorization code flow, token validation, refresh tokens | 2026-04-16 |
| M4.1.4 | Implement SSO session management | `[x]` | Single sign-on/out across platform, session timeout, forced re-auth | 2026-04-16 |
| M4.1.5 | Register SSO MCP tools | `[x]` | sso.configure_saml, sso.configure_oidc, sso.login, sso.process_saml, sso.process_oidc, sso.status, sso.logout, sso.providers | 2026-04-16 |

### M4.2 - ERP Integration Layer
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M4.2.1 | Create `packages/erp-integration` scaffold | `[x]` | Module implements IModule, build + lint clean | 2026-04-16 |
| M4.2.2 | Implement BOM export to ERP formats | `[x]` | Export BOM as CSV/XML/JSON for SAP, Oracle, NetSuite formats | 2026-04-16 |
| M4.2.3 | Implement part number sync | `[x]` | Bidirectional part number mapping, conflict detection | 2026-04-16 |
| M4.2.4 | Implement webhook-based change notifications | `[x]` | Push ECO/BOM changes to ERP via configurable webhooks | 2026-04-16 |
| M4.2.5 | Register ERP MCP tools | `[x]` | erp.configure, erp.export_bom, erp.sync_parts, erp.configure_webhook, erp.status | 2026-04-16 |

### M4.3 - Piping Workbench
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M4.3.1 | Create `packages/workbench-piping` scaffold | `[x]` | Module implements IModule, build + lint clean | 2026-04-17 |
| M4.3.2 | Implement pipe run creation (routes + specs) | `[x]` | Define pipe runs with diameter, schedule, material, route waypoints | 2026-04-17 |
| M4.3.3 | Implement fittings library (elbows, tees, reducers) | `[x]` | Auto-insert fittings at route bends, validate catalog specs | 2026-04-17 |
| M4.3.4 | Implement isometric drawing generation | `[x]` | Generate ISO drawings with dimensions, BOM table, weld symbols | 2026-04-17 |
| M4.3.5 | Register piping MCP tools | `[x]` | piping.create_spec, piping.add_run, piping.add_fitting, piping.iso_drawing, piping.bom | 2026-04-17 |

---

## Phase SEC — Security Architecture Refactor (TOP PRIORITY)

**Goal**: Split human and AI transport layers. Humans use REST API with JWT session auth + CSRF. AI agents use MCP endpoint with API key auth. Both share business logic but have separate auth, rate limits, and audit trails. Role is extracted from auth tokens, never from request body.

### MSEC.1 - Transport Layer Split
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MSEC.1.1 | Create REST API router (`/api/call`) for human frontend | `[x]` | `POST /api/call` accepts tool+input, returns result | |
| MSEC.1.2 | Add JWT auth middleware on `/api/*` routes | `[x]` | Requests without valid Bearer token get 401 | |
| MSEC.1.3 | Add API key auth middleware on `/mcp/*` routes | `[x]` | Requests without valid X-API-Key get 401 | |
| MSEC.1.4 | Role extracted from auth token, not request body | `[x]` | callerRole in request body is ignored, JWT/key role used | |
| MSEC.1.5 | Add login endpoint (`/api/auth/login`) | `[x]` | Email+password → JWT + refresh token | |

### MSEC.2 - CSRF + Frontend Auth Integration
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MSEC.2.1 | Add CSRF token generation + validation on `/api/*` | `[x]` | Requests without valid CSRF token get 403 | |
| MSEC.2.2 | Update web frontend to use `/api/call` with JWT auth | `[x]` | All UI tool calls use Bearer token, not `/mcp/tools/call` | |
| MSEC.2.3 | Add login page / auth flow in web app | `[x]` | User logs in → JWT stored in memory → sent on all API calls | |
| MSEC.2.4 | Tests for auth enforcement on both transports | `[x]` | Unit tests: 401 without auth, 403 wrong role, 200 with valid auth | |

---

## Phase UI — Full Workbench UI Parity

**Goal**: Every backend MCP tool has a corresponding UI control. Build the web app into a SolidWorks-class interface with workbench tabs, parameter dialogs, and result panels. Going forward, new backend features ship with UI simultaneously.

### MUI.1 - Part Workbench Completion
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.1.1 | Add Boolean operations UI (union, subtract, intersect) | `[x]` | Select 2 shapes → boolean op → result renders in viewport | 2026-04-17 |
| MUI.1.2 | Add Fillet + Chamfer buttons with radius dialog | `[x]` | Click fillet → input radius → edges rounded, mesh updates | 2026-04-17 |
| MUI.1.3 | Add Offset, Pattern Linear/Circular, Mirror buttons | `[x]` | Each tool opens parameter dialog → MCP call → result in viewport | 2026-04-17 |
| MUI.1.4 | Add Hole Wizard dialog | `[x]` | Select face → hole type/size → through/blind hole created | 2026-04-17 |
| MUI.1.5 | Add mass properties + bounding box to Properties panel | `[x]` | Select shape → panel shows volume, area, center of mass, bbox | 2026-04-17 |

### MUI.2 - Sketch Editor Panel
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.2.1 | Interactive sketch creation mode (plane selection) | `[x]` | Click "New Sketch" → pick plane → enters 2D sketch mode | 2026-04-17 |
| MUI.2.2 | Sketch entity tools (line, rectangle, circle, arc) | `[x]` | Draw entities on canvas → entities visible in 2D overlay | 2026-04-17 |
| MUI.2.3 | Constraint indicators + DOF display | `[x]` | Sketch shows constraint icons, status bar shows remaining DOF | 2026-04-17 |
| MUI.2.4 | Sketch close + extrude/revolve from sketch flow | `[x]` | Close sketch → choose extrude/revolve → parameter dialog → 3D solid | 2026-04-17 |

### MUI.3 - Assembly Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.3.1 | Assembly tree panel with add/remove component | `[ ]` | Add parts to assembly, tree shows hierarchy, remove works | |
| MUI.3.2 | Mate constraint dialog (coincident, parallel, distance) | `[ ]` | Select faces/edges → pick mate type → components positioned | |
| MUI.3.3 | Interference check button + results display | `[ ]` | Click check → highlights overlapping regions, lists pairs | |
| MUI.3.4 | Assembly BOM panel | `[ ]` | View flat/indented BOM from assembly, quantities correct | |

### MUI.4 - Drawing Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.4.1 | Sheet creation with size/orientation selector | `[ ]` | New drawing → pick A4/A3/A2/A1/Letter → sheet with title block | |
| MUI.4.2 | View projection placement (front, top, right, iso) | `[ ]` | Place standard views on sheet, views render projected geometry | |
| MUI.4.3 | Dimension annotation tools (linear, angular, radius, diameter) | `[ ]` | Click dimension type → pick geometry → dimension placed on sheet | |
| MUI.4.4 | Drawing sheet list + navigation panel | `[ ]` | Multi-sheet drawings, tab navigation between sheets | |

### MUI.5 - Sheet Metal Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.5.1 | Sheet Metal ribbon tab with all 6 tools | `[ ]` | Base Flange, Bend, Edge Flange, Hem, Unfold, Cut buttons visible | |
| MUI.5.2 | Parameter dialogs for each operation | `[ ]` | Each tool opens dialog → inputs validated → MCP call → result | |
| MUI.5.3 | Flat pattern toggle (unfold/fold view) | `[ ]` | Toggle shows unfolded sheet with bend lines | |

### MUI.6 - Weldments Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.6.1 | Weldments ribbon tab with structural tools | `[ ]` | Add Profile, Trim, Weld Bead, Cut List buttons | |
| MUI.6.2 | Profile library browser + path selection | `[ ]` | Browse I/C/tube/angle profiles → select path → sweep preview | |
| MUI.6.3 | Cut list panel | `[ ]` | Generate cut list table with profile, length, quantity, weight | |

### MUI.7 - Surfacing Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.7.1 | Surfacing ribbon tab with all 5 tools | `[ ]` | Boundary, Freeform, Thicken, Trim, Flatten buttons | |
| MUI.7.2 | NURBS control point editor overlay | `[ ]` | Freeform surface → edit control points visually → surface updates | |
| MUI.7.3 | Surface thicken dialog (direction, thickness) | `[ ]` | Select surface → set thickness/direction → solid created | |

### MUI.8 - CAM Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.8.1 | CAM ribbon tab with setup + operations | `[ ]` | Setup, Add Tool, Add Operation, Simulate, Export G-code buttons | |
| MUI.8.2 | Tool table manager panel | `[ ]` | Add/edit/remove cutting tools, display tool properties | |
| MUI.8.3 | Toolpath visualization overlay on 3D viewport | `[ ]` | Show generated toolpath lines over part geometry | |
| MUI.8.4 | G-code preview + export dialog | `[ ]` | Preview generated G-code text, download as .nc file | |

### MUI.9 - Electrical Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.9.1 | Electrical ribbon tab with schematic tools | `[ ]` | Add Component, Create Net, Add Connector, Route Wire, DRC buttons | |
| MUI.9.2 | Schematic canvas (2D component + net placement) | `[ ]` | Place components, draw nets between pins, visual schematic | |
| MUI.9.3 | 3D harness visualization in viewport | `[ ]` | Wire bundles rendered as 3D tubes along routed paths | |
| MUI.9.4 | DRC results panel + electrical BOM | `[ ]` | Run DRC → show errors/warnings list, generate electrical BOM | |

### MUI.10 - Piping Workbench UI
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.10.1 | Piping ribbon tab with spec/run/fitting tools | `[ ]` | Create Spec, Add Run, Add Fitting, ISO Drawing, BOM buttons | |
| MUI.10.2 | Pipe spec selector dialog (NPS, schedule, material) | `[ ]` | Pick from standard specs → creates pipe specification | |
| MUI.10.3 | 3D pipe route visualization in viewport | `[ ]` | Pipe runs rendered as cylinders with fittings at bends | |
| MUI.10.4 | Isometric drawing viewer panel | `[ ]` | Generate ISO → display text/graphic ISO with weld symbols | |

### MUI.11 - Simulation Hub UI (FEA + CFD + Motion + Mesh)
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.11.1 | Simulation ribbon tab with analysis type selector | `[ ]` | FEA, CFD, Motion tabs within Simulation workbench | |
| MUI.11.2 | Mesh generation controls + quality display | `[ ]` | Generate mesh → show element count, quality metrics, refinement | |
| MUI.11.3 | FEA setup panel (materials, BCs, solve, results) | `[ ]` | Assign material → set BCs → solve → color-mapped stress/disp results | |
| MUI.11.4 | CFD setup panel (domain, boundaries, solve, results) | `[ ]` | Set flow domain → boundaries → solve → velocity/pressure fields | |
| MUI.11.5 | Motion simulation panel (joints, forces, animate) | `[ ]` | Add bodies/joints → simulate → animate motion playback | |

### MUI.12 - PDM / BOM / ECO Panels
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.12.1 | PDM sidebar panel (commit, history, diff, checkout) | `[ ]` | Commit revision → view history → diff between revisions → checkout | |
| MUI.12.2 | BOM manager panel (create, add items, compare, export) | `[ ]` | Create BOM → add items → compare revisions → export CSV/JSON | |
| MUI.12.3 | ECO workflow panel (create, submit, approve, impact) | `[ ]` | Create ECO → route for approval → track status → impact analysis | |

### MUI.13 - Admin Panels (SSO + ERP)
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| MUI.13.1 | SSO configuration page (SAML + OIDC setup) | `[ ]` | Configure providers → test login → manage sessions | |
| MUI.13.2 | ERP integration page (connectors, sync, webhooks) | `[ ]` | Configure ERP → export BOM → sync part numbers → webhook status | |

---

### M4.4 - Real-Time Collaborative Editing
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M4.4.1 | Create `packages/collab-engine` scaffold | `[ ]` | Module implements IModule, build + lint clean | |
| M4.4.2 | Implement CRDT-based document model | `[ ]` | Concurrent edits merge deterministically, no data loss | |
| M4.4.3 | Implement presence awareness (cursors, selections) | `[ ]` | Real-time user cursors, selection highlights, typing indicators | |
| M4.4.4 | Implement conflict resolution for feature DAG | `[ ]` | Concurrent feature edits auto-resolve or flag for manual merge | |
| M4.4.5 | Register collaboration MCP tools | `[ ]` | collab.join_session, collab.leave, collab.presence, collab.history | |

### M4.5 - Generative Design / Topology Optimization
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M4.5.1 | Create `packages/generative-design` scaffold | `[ ]` | Module implements IModule, build + lint clean | |
| M4.5.2 | Implement design space definition | `[ ]` | Define keep/remove regions, loads, constraints, objectives | |
| M4.5.3 | Implement topology optimization solver | `[ ]` | SIMP-based density optimization, convergence within max iterations | |
| M4.5.4 | Implement AI-driven variant generation | `[ ]` | Claude generates design variants from natural language goals | |
| M4.5.5 | Register generative design MCP tools | `[ ]` | gendesign.define_space, gendesign.optimize, gendesign.variants, gendesign.compare | |

### M4.6 - Plugin Marketplace
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M4.6.1 | Create `packages/plugin-marketplace` scaffold | `[ ]` | Module implements IModule, build + lint clean | |
| M4.6.2 | Implement plugin manifest and loader | `[ ]` | Load third-party workbench modules from manifest, sandbox execution | |
| M4.6.3 | Implement plugin registry and discovery | `[ ]` | Browse, search, install/uninstall plugins, version management | |
| M4.6.4 | Implement plugin API surface (hooks + events) | `[ ]` | Plugins can register MCP tools, subscribe to events, add UI panels | |
| M4.6.5 | Register marketplace MCP tools | `[ ]` | marketplace.search, marketplace.install, marketplace.list, marketplace.remove | |

---

## Deferred Milestones

### M2.6 - macOS Application *(Deferred to end of project)*
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M2.6.1 | Create `apps/macos` scaffold (SwiftUI) | `[ ]` | App launches with shell layout | |
| M2.6.2 | Implement Metal viewport renderer | `[ ]` | Renders mesh from tessellation data | |
| M2.6.3 | Implement WKWebView bridge for shared UI | `[ ]` | Ribbon, feature tree, properties via web components | |
| M2.6.4 | Implement offline mode (local OCCT + SQLite) | `[ ]` | Offline geometry operations without server | |

---

## Execution Log Reference

All build activities are logged to: `execution_logs/YYYY-MM-DD.md`

Log format:
```
## HH:MM - [MILESTONE_ID] Action Description
- Command: `command executed`
- Result: success/failure
- Output: relevant output
- Next: what to do next
```

---

## Commit Convention

Every commit must reference a milestone:

```
[M0.2.3] Implement createBox in geometry-kernel

- Added createBox(w,h,d) method to GeometryKernel class
- Returns ShapeHandle with UUID
- Unit tests pass: volume calculation correct

Test: npm run test -- geometry-kernel
```

---

## How to Update This Document

1. When starting a task: Change `[ ]` to `[~]`
2. When task passes tests: Change `[~]` to `[x]` and add commit hash
3. When blocked: Change to `[!]` and add note in execution log
4. Always update "Last Updated" date at top

---

## Current Focus

**Next Milestone**: MUI.3 — Assembly Workbench UI

**Blockers**: None

**Notes**: Phases 0–3 COMPLETE. Phase 4 through M4.3 COMPLETE. **Phase SEC COMPLETE** — transport split with JWT+CSRF for humans, API key for AI agents, 12 security tests passing. **Phase UI in progress** — MUI.1 (Part) and MUI.2 (Sketch) complete. Next: MUI.3 (Assembly) through MUI.13 (Admin).

---

## Phase 0 Progress Summary

| Section | Status | Tests |
|---------|--------|-------|
| M0.1 Project Infrastructure | 7/7 complete | 18 TS |
| M0.2 Geometry Kernel | 10/10 complete | 19 Python |
| M0.3 Feature DAG | 6/6 complete | 15 TS |
| M0.4 Constraint Solver | 7/7 complete | 18 Python |
| M0.5 Tessellation Service | 4/4 complete | 11 Python |
| M0.6 MCP Server | 6/7 complete (1 deferred) | 11 TS |
| M0.7 Auth Service | 4/4 complete | 14 TS |
| M0.8 Database | 3/3 complete | 12 tables |
| M0.9 Web App | 7/7 complete | Vite build |
| M0.10 CI/CD | 1/3 complete (2 deferred) | CI workflow |
| **Integration** | **4/4 complete** | **E2E verified** |
