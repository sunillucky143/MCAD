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

## Workflow Rules

1. **Follow design docs** — every implementation references a specific doc section
2. **Small commits** — one per milestone/working change, with milestone ID prefix `[M0.2.3]`
3. **Test first** — every module must have tests that pass before marking complete
4. **User commits and pushes** — provide commit message in chat, STOP, wait for user confirmation
5. **Log everything** — update execution_logs/ and MILESTONES.md after each task
6. **No guessing** — if unsure about an interface or behavior, read the design doc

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
