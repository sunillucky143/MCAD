# MCP-CAD Platform — Master Rules

## What This Project Is

MCP-CAD is an AI-native CAD platform (SolidWorks competitor) built on OCCT geometry kernel, exposed entirely through Model Context Protocol (MCP). Every UI action is also an MCP tool call — AI has full parity with human users.

Three deployment targets (Web, Windows, macOS) share 100% business logic. Only rendering differs.

## Design Documents (THE authority)

All implementation MUST follow these specs in `DesignDocuments/`:

| Doc | Covers |
|-----|--------|
| 01_Master_Architecture_Design | System architecture, ADRs, module registry, event bus, data model, security |
| 02_Module_Design_Specification | Every module's interface contract, internal architecture, MCP tools |
| 03_API_MCP_Reference | Full MCP tool list, REST API, WebSocket events |
| 04_Client_Application_Design | Web (Three.js), Windows (D3D12), macOS (Metal) client architecture |
| 05_Data_Flow_Integration | Human/AI operation flows, import/comprehension flow, sim flow |
| 06_Developer_Guide | Repo structure, coding standards, testing strategy, CI/CD |
| 07_Infrastructure_DevOps | Kubernetes, networking, DR, environments, security ops |
| 08_Product_Roadmap | Build phases, team structure, definition of done |

**When in doubt, read the design doc. Never guess.**

## Progress Tracking

- **MILESTONES.md** is the single source of truth for build progress
- **execution_logs/** contains daily build activity logs
- Always update MILESTONES.md when completing a task
- Always log build activity to execution_logs/YYYY-MM-DD.md

## Tech Stack (Installed & Working)

| Layer | Technology | Status |
|-------|-----------|--------|
| Monorepo | Turborepo 2.9.5 + npm workspaces | Working |
| TypeScript | TypeScript 5, strict mode | Working |
| Lint | ESLint flat config + Prettier | Working |
| Test (TS) | Jest + ts-jest | Working (58 tests) |
| Test (Python) | pytest | Working (48 tests) |
| Geometry | CadQuery 2.7 + OCP (OCCT 7.8) on Python 3.13 | Working |
| Constraint | Pure-Python solver (SolveSpace won't build on Py3.13/Win) | Working |
| Frontend | React 19 + Vite 8 + Three.js + Zustand | Working |
| Database | PostgreSQL 15 (Docker) — 12 tables | Working |
| Cache/Queue | Redis 7 (Docker) | Working |
| Auth | jsonwebtoken (JWT + RBAC) | Working |
| CI | GitHub Actions (3 parallel jobs) | Working |

## Build Commands

```bash
# TypeScript — lint, build, test all packages
npx turbo run lint
npx turbo run build
npx turbo run test

# Python — test individual packages
cd packages/geometry-kernel && python -m pytest tests/ -v
cd packages/constraint-solver && python -m pytest tests/ -v
cd packages/tessellation-svc && python -m pytest tests/ -v

# Web app
cd apps/web && npx vite dev        # dev server
cd apps/web && npx vite build      # production build

# Infrastructure
docker compose up -d               # PostgreSQL + Redis
docker compose down                 # stop

# Database migration
cat infra/db/migrations/001_initial_schema.sql | docker exec -i mcad-postgres psql -U mcad -d mcad
```

## Workflow Rules (MANDATORY — follow every time)

### On Every Session Start (before writing ANY code)

You MUST complete these steps in order before doing any implementation work:

1. **Check progress** — Read `MILESTONES.md` to understand where we are and what milestone is next
2. **Check execution logs** — Read the latest file in `execution_logs/` to see what was implemented last session
3. **Identify next task** — From MILESTONES.md, find the next `[ ]` (not started) or `[~]` (in progress) milestone
4. **Read the design doc** — Open the relevant `DesignDocuments/*.md` file for the next task and understand the spec BEFORE writing code

Do NOT skip these steps. Do NOT start coding from memory or assumptions.

### During Implementation

5. **Follow design docs** — every implementation references a specific doc section
6. **Small incremental changes** — implement ONE small piece at a time, not everything at once
7. **Test after every change** — run the relevant tests (`turbo run test`, `pytest`, or manual verification) to confirm the change works
8. **No guessing** — if unsure about an interface or behavior, read the design doc

### Problem Solving (MANDATORY — no quick hacks)

When an error or problem occurs, do NOT just patch it to make the current scenario work. Follow this process:

1. **Identify the root cause** — read the error, trace it back, understand WHY it's happening, not just WHAT is happening
2. **Design the approach** — once root cause is clear, think about the most efficient and correct fix. Pick the best-case approach, not the fastest hack
3. **Apply the fix** — implement the solution properly
4. **Test and verify** — confirm the fix works and doesn't break anything else
5. **Only then move on** — do NOT move to the next task until the problem is fully resolved and verified

**Code quality standards** — always keep code:
- **Clean** — readable, well-structured, no dead code or leftover hacks
- **Scalable** — solutions should work as the system grows, not just for the current case
- **Maintainable** — future developers (or future AI) should be able to understand and modify the code easily

### Commit Workflow (CRITICAL)

9. **Small commits** — one per milestone or small working change, with milestone ID prefix `[M0.2.3]`
10. **Stop and provide commit message** — after each small working change is tested and verified:
    - STOP writing code immediately
    - Provide the commit message in chat
    - **DO NOT continue coding**
    - Wait for the user to confirm they have committed and pushed
11. **Wait for "continue"** — only resume coding after the user says to continue (e.g., "continue", "done", "pushed", etc.)
12. **Never batch large changes** — if you have multiple things to do, commit after each one, not all at once

### After Each Milestone

13. **Update MILESTONES.md** — mark the task as `[x]` complete
14. **Log everything** — write/update today's entry in `execution_logs/YYYY-MM-DD.md`
15. **Provide commit message** — for the milestone update, then STOP and wait

## Known Gotchas

- **OCP not PythonOCC**: Use `from OCP.TopoDS import TopoDS` (not `topods` lowercase)
- **uuid v11 is ESM-only**: Jest needs `transformIgnorePatterns: ['/node_modules/(?!uuid)']`
- **Turborepo needs `packageManager`** field in root package.json
- **Docker Compose**: No `version:` key (deprecated, causes warnings)
- **@types/jsonwebtoken**: `expiresIn` must be a number (seconds), not a string

## Repo Structure

```
mcp-cad-platform/
├── packages/
│   ├── shared-types/          # All shared TS interfaces
│   ├── event-bus/             # In-process pub/sub
│   ├── module-registry/       # Module registration + dependency resolution
│   ├── geometry-kernel/       # Python — OCCT via CadQuery/OCP
│   ├── feature-dag/           # Parametric feature history DAG
│   ├── constraint-solver/     # Python — 2D sketch constraint solver
│   ├── tessellation-svc/      # Python — OCCT shape to mesh
│   ├── mcp-server/            # MCP tool registry + middleware
│   └── auth-service/          # JWT + RBAC
├── apps/
│   └── web/                   # React + Three.js SPA
├── infra/
│   ├── db/migrations/         # PostgreSQL schema
│   ├── terraform/
│   ├── kubernetes/
│   └── docker/
├── DesignDocuments/           # Architecture specs (8 docs)
├── execution_logs/            # Daily build logs
├── MILESTONES.md              # Build progress tracker
├── docker-compose.yml         # PostgreSQL + Redis
├── turbo.json                 # Turborepo config
└── .github/workflows/ci.yml  # GitHub Actions CI
```

## Current State

**Phase 0 — Foundation**: All modules complete, 106 tests passing.
**Next**: Phase 0 Integration Milestones (M0.INT.1-4), then Phase 1 — Core CAD.
