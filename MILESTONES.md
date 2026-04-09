
# MCP-CAD Platform - Milestone Tracker

> **Single Source of Truth** for build progress  
> Last Updated: 2026-04-09  
> Current Phase: **Phase 0 - Foundation (Integration)**  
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
| M0.INT.3 | End-to-end: Extrude sketch via UI | `[ ]` | Draw rectangle, extrude, solid appears | |
| M0.INT.4 | End-to-end: Feature tree reflects history | `[x]` | Create features via ribbon, tree shows all in order | pending |

---

## Phase 1 - Core CAD (Target: Months 4-6)

*Milestones to be detailed after Phase 0 completion*

### M1.1 - Full Feature Set
- [ ] Sweep, loft, shell, pattern, mirror, hole wizard

### M1.2 - Assembly Engine
- [ ] Mates, interference check, BOM

### M1.3 - PDM Service
- [ ] Git LFS integration, revision history

### M1.4 - Import Bridge
- [ ] STEP, IGES, DXF import

### M1.5 - Comprehension Engine
- [ ] 5-pass DKD pipeline

### M1.6 - AI Agent Loop
- [ ] Claude integration with DKD

### M1.7 - Drawing Engine
- [ ] 2D views, dimensions

### M1.8 - Windows Application
- [ ] WinUI 3 + Direct3D 12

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

**Next Milestone**: M0.INT.3 - End-to-end: Extrude sketch via UI

**Blockers**: None

**Notes**: Phase 0 Integration nearly complete. 3/4 integration milestones done. Full end-to-end flow verified: Web UI → MCP HTTP → Python Geometry Kernel → Tessellation → Three.js viewport. 8 geometry MCP tools registered. 106 tests passing (58 TS + 48 Python). Next: sketch extrude flow (M0.INT.3), then Phase 1.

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
| **Integration** | **3/4 complete** | **E2E verified** |
