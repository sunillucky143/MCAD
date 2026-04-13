
# MCP-CAD Platform - Milestone Tracker

> **Single Source of Truth** for build progress  
> Last Updated: 2026-04-09  
> Current Phase: **Phase 1 - Core CAD**  
> Total Tests: **106** (58 TypeScript + 48 Python)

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

### M1.8 - Windows Application
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M1.8.1 | Create `apps/windows` scaffold (WinUI 3) | `[ ]` | App launches with shell layout | |
| M1.8.2 | Implement Direct3D 12 viewport renderer | `[ ]` | Renders mesh from tessellation data | |
| M1.8.3 | Implement WebView2 bridge for shared UI | `[ ]` | Ribbon, feature tree, properties via web components | |
| M1.8.4 | Implement local geometry kernel (embedded Python) | `[ ]` | Offline OCCT operations without server | |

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

**Next Milestone**: M1.1.1 — Implement revolve(sketch, axis, angle)

**Blockers**: None

**Notes**: Phase 0 COMPLETE (4/4 integration milestones). Phase 1 detailed with 45 milestones across 8 sections. Starting with M1.1 (Full Feature Set) — extending geometry kernel with revolve, sweep, loft, pattern, mirror, hole wizard. 15 MCP tools, 106 tests passing.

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
