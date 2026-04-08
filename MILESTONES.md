# MCP-CAD Platform - Milestone Tracker

> **Single Source of Truth** for build progress  
> Last Updated: 2026-04-08  
> Current Phase: **Phase 0 - Foundation**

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
| M0.2.1 | Setup Python environment (PythonOCC) | `[ ]` | `python -c "from OCC.Core.BRepPrimAPI import *"` works | |
| M0.2.2 | Create `packages/geometry-kernel` scaffold | `[ ]` | Module implements `IModule` interface | |
| M0.2.3 | Implement `createBox(w,h,d)` | `[ ]` | Test: creates box, returns ShapeHandle, mass props correct | |
| M0.2.4 | Implement `createCylinder(r,h)` | `[ ]` | Test: creates cylinder, volume = pi*r^2*h | |
| M0.2.5 | Implement `createSphere(r)` | `[ ]` | Test: creates sphere, volume = 4/3*pi*r^3 | |
| M0.2.6 | Implement `extrude(sketch, depth)` | `[ ]` | Test: extrudes a square sketch to a box | |
| M0.2.7 | Implement `fillet(shape, edges, r)` | `[ ]` | Test: filleted box has correct edge count | |
| M0.2.8 | Implement `boolean(a, b, op)` | `[ ]` | Test: union/subtract/intersect produce correct volumes | |
| M0.2.9 | Implement `exportStep(shape)` | `[ ]` | Test: exported STEP file is valid (re-import works) | |
| M0.2.10 | Implement `importStep(data)` | `[ ]` | Test: import STEP file, geometry matches | |

### M0.3 - Feature DAG Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.3.1 | Create `packages/feature-dag` scaffold | `[ ]` | Module implements `IModule` interface | |
| M0.3.2 | Implement FeatureNode data structure | `[ ]` | Test: create node, set params, serialize/deserialize | |
| M0.3.3 | Implement DAG add/remove operations | `[ ]` | Test: add 3 features, remove middle, children orphaned | |
| M0.3.4 | Implement topological sort for rebuild | `[ ]` | Test: rebuild order respects dependencies | |
| M0.3.5 | Implement rollback mechanism | `[ ]` | Test: rollback to state N, later features gone | |
| M0.3.6 | Integrate with geometry-kernel | `[ ]` | Test: add extrude feature, geometry rebuilds | |

### M0.4 - Constraint Solver Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.4.1 | Setup SolveSpace library bindings | `[ ]` | `python -c "import slvs"` or equivalent works | |
| M0.4.2 | Create `packages/constraint-solver` scaffold | `[ ]` | Module implements `IModule` interface | |
| M0.4.3 | Implement Sketch data structure | `[ ]` | Test: create sketch, add entities | |
| M0.4.4 | Implement add_line, add_circle, add_arc | `[ ]` | Test: entities created with correct params | |
| M0.4.5 | Implement constraint types (coincident, parallel, etc.) | `[ ]` | Test: constrain 2 lines parallel, solver succeeds | |
| M0.4.6 | Implement DOF calculation | `[ ]` | Test: unconstrained line = 4 DOF, fully constrained = 0 | |
| M0.4.7 | Implement sketch close (profile generation) | `[ ]` | Test: closed sketch produces valid wire for extrude | |

### M0.5 - Tessellation Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.5.1 | Create `packages/tessellation-svc` scaffold | `[ ]` | Module implements `IModule` interface | |
| M0.5.2 | Implement OCCT shape to mesh conversion | `[ ]` | Test: box tessellates to triangles (12 faces) | |
| M0.5.3 | Implement mesh data format (vertices, normals, indices) | `[ ]` | Test: mesh data valid for Three.js consumption | |
| M0.5.4 | Implement LOD (level of detail) control | `[ ]` | Test: high/low LOD produces different triangle counts | |

### M0.6 - MCP Server Module
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.6.1 | Create `packages/mcp-server` scaffold | `[ ]` | Module implements `IModule` interface | |
| M0.6.2 | Implement tool registry | `[ ]` | Test: register tool, list tools returns it | |
| M0.6.3 | Implement stdio transport | `[ ]` | Test: MCP client connects via stdio | |
| M0.6.4 | Implement HTTP/SSE transport | `[ ]` | Test: MCP client connects via HTTP | |
| M0.6.5 | Implement auth middleware | `[ ]` | Test: invalid token rejected, valid token passes | |
| M0.6.6 | Implement audit middleware | `[ ]` | Test: tool call logged to database | |
| M0.6.7 | Register geometry-kernel tools | `[ ]` | Test: `feature.add_extrude` callable via MCP | |

### M0.7 - Auth Service
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.7.1 | Create `packages/auth-service` scaffold | `[ ]` | Module implements `IModule` interface | |
| M0.7.2 | Implement JWT generation/validation | `[ ]` | Test: generate token, validate token, expiry works | |
| M0.7.3 | Implement user login endpoint | `[ ]` | Test: POST /auth/login with valid creds returns JWT | |
| M0.7.4 | Implement RBAC roles | `[ ]` | Test: Designer role has different perms than Viewer | |

### M0.8 - Database Setup
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.8.1 | Create PostgreSQL schema (users, documents, revisions) | `[ ]` | Migrations run successfully | |
| M0.8.2 | Create MCP audit log table | `[ ]` | Test: insert audit record, query works | |
| M0.8.3 | Create feature_dag persistence | `[ ]` | Test: save DAG, reload, state matches | |

### M0.9 - Web App Shell
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.9.1 | Create `apps/web` with Vite + React | `[ ]` | `npm run dev` starts, page loads | |
| M0.9.2 | Implement application shell layout | `[ ]` | Ribbon, FeatureTree, Viewport, Properties panels render | |
| M0.9.3 | Setup Zustand stores (document, ui) | `[ ]` | Test: state updates propagate to UI | |
| M0.9.4 | Implement Three.js WebGPU viewport | `[ ]` | Test: renders a test cube | |
| M0.9.5 | Implement IViewport interface | `[ ]` | Test: loadMesh() displays geometry | |
| M0.9.6 | Connect to MCP server | `[ ]` | Test: tool call from UI triggers server | |
| M0.9.7 | Implement basic feature tree UI | `[ ]` | Test: features appear in tree after creation | |

### M0.10 - CI/CD Pipeline
| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.10.1 | Create GitHub Actions workflow | `[ ]` | Push triggers lint + test + build | |
| M0.10.2 | Create Docker build for backend services | `[ ]` | `docker build` succeeds for each service | |
| M0.10.3 | Setup test coverage reporting | `[ ]` | Coverage report generated on CI | |

---

## Phase 0 - Integration Milestone

| ID | Task | Status | Test Criteria | Commit |
|----|------|--------|---------------|--------|
| M0.INT.1 | End-to-end: Create box via web UI | `[ ]` | Click "Box" in UI, box appears in viewport | |
| M0.INT.2 | End-to-end: Create box via MCP tool | `[ ]` | Call `feature.add_box` via MCP client, box appears | |
| M0.INT.3 | End-to-end: Extrude sketch via UI | `[ ]` | Draw rectangle, extrude, solid appears | |
| M0.INT.4 | End-to-end: Feature tree reflects history | `[ ]` | Create 3 features, tree shows all 3 in order | |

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

**Next Milestone**: M0.1.3 - Create `packages/event-bus`

**Blockers**: None

**Notes**: M0.1.1 complete. Turborepo 2.9.5 working with npm workspaces.
