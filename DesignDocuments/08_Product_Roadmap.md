__MCP\-CAD Platform__

Product Roadmap and Build Phases

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Build Philosophy

The platform is built in phases that each deliver a usable, shippable product\. Phase 1 alone is a viable CAD tool\. Each subsequent phase adds capability without breaking the previous phase\. The modular architecture means workbenches and simulation modules can be added independently without touching core\.

## Phase 0 — Foundation \(Months 1\-3\)

__  Goal: Core infrastructure that everything else builds on__

- Module Registry \+ Event Bus infrastructure
- Shared\-types package with all core interfaces
- Geometry Kernel module \(OCCT \+ PythonOCC\) with full interface implementation
- Feature DAG module with basic extrude, fillet, revolve
- Constraint Solver module \(SolveSpace\) with 2D sketch solver
- Tessellation Service module
- MCP Server module — tool registry, middleware chain, HTTP/SSE transport
- Auth Service module — JWT \+ RBAC
- PostgreSQL schema \+ migrations
- Web app shell — layout, panels, WebGPU renderer \(Three\.js\)
- CI/CD pipeline fully operational
- Module generator CLI tool

Deliverable: Engineers can create basic 3D parts \(extrude, revolve, fillet\) in a web browser, and Claude can call the same operations via MCP\.

## Phase 1 — Core CAD \(Months 4\-6\)

__  Goal: SolidWorks\-equivalent part modelling__

- Full feature set: sweep, loft, shell, pattern, mirror, hole wizard
- Assembly Engine module — mates, interference check, BOM
- PDM Service module — Git LFS \+ PostgreSQL revisions
- Import Bridge module — STEP, IGES, DXF, FreeCAD native
- Comprehension Engine module — full 5\-pass DKD pipeline
- AI Agent Loop module — full Claude integration with DKD\-injected system prompt
- Drawing Engine module — 2D views, dimensions, GD&T
- File Export module — STEP, STL, DXF, PDF
- Windows Application — WinUI 3 shell \+ Direct3D 12 renderer \+ WebView2 bridge
- Offline mode for Windows \(local OCCT \+ SQLite cache\)

Deliverable: Full parametric part and assembly modelling, import from SolidWorks/AutoCAD via STEP, AI can read and modify any design in natural language\.

## Phase 2 — Domain Workbenches \(Months 7\-9\)

__  Goal: Industry\-specific toolsets__

- Sheet Metal workbench — bends, flanges, flat pattern, K\-factor
- Weldments workbench — structural profiles, weld beads, cut list
- Surfacing workbench — advanced surface operations
- macOS Application — SwiftUI shell \+ Metal renderer \+ WKWebView bridge
- Offline mode for macOS
- BOM Service module — multi\-level BOM, part numbering
- ECO Workflow module — approval routing, revision gating

Deliverable: Full domain coverage for sheet metal, structural, and surfacing work\. All three client applications feature\-complete\.

## Phase 3 — Simulation \(Months 10\-12\)

__  Goal: Integrated simulation suite__

- FEA module — CalculiX structural, thermal, fatigue analysis
- Mesh Generation module — Gmsh integration
- CFD module — OpenFOAM steady\-state and transient
- Motion module — kinematic and dynamic simulation
- Simulation result visualization — in\-viewport stress/temperature overlays
- CAM workbench — toolpath generation, G\-code export
- Electrical workbench — KiCad integration, 3D routing

Deliverable: Full simulation suite integrated with AI — Claude can run FEA/CFD and reason over results in natural language\.

## Phase 4 — Enterprise \+ Scale \(Months 13\-18\)

__  Goal: Enterprise\-ready platform__

- SSO / SAML / OIDC enterprise authentication
- ERP integration layer \(BOM export, part number sync\)
- Piping workbench — pipe runs, fittings, isometric drawings
- Real\-time collaborative editing \(multi\-user, same document\)
- Generative design / topology optimization \(AI\-driven\)
- Advanced AI features: design optimization loops, autonomous variant generation
- Mobile viewer apps \(iOS, Android — read\-only with AR view\)
- Marketplace: third\-party workbench plugins via module system

## 1\.1 Phase Summary Table

__Phase__

__Duration__

__Team Size__

__Key Deliverable__

Phase 0 — Foundation

Months 1\-3

4\-6 engineers

Infrastructure \+ basic geometry \+ MCP server

Phase 1 — Core CAD

Months 4\-6

6\-10 engineers

Full part/assembly modelling \+ AI \+ import \+ Windows app

Phase 2 — Workbenches

Months 7\-9

8\-12 engineers

Domain toolsets \+ macOS app \+ PDM workflows

Phase 3 — Simulation

Months 10\-12

8\-12 engineers

FEA \+ CFD \+ CAM \+ motion

Phase 4 — Enterprise

Months 13\-18

10\-15 engineers

Scale \+ collaboration \+ generative design

# 2\. Team Structure

__Team__

__Responsibility__

__Phase Active__

Core Platform

geometry\-kernel, feature\-dag, constraint\-solver, event\-bus, module\-registry

0\+

MCP \+ AI

mcp\-server, ai\-agent\-loop, comprehension\-engine

0\+

Import \+ Interop

import\-bridge, file\-export, drawing\-engine

1\+

Assembly \+ PDM

assembly\-engine, pdm\-service, bom\-service, eco\-workflow

1\+

Web Client

apps/web, render\-web, tessellation\-svc

0\+

Windows Client

apps/windows, render\-windows, native FS bridge

1\+

macOS Client

apps/macos, render\-macos, native FS bridge

2\+

Workbenches

All workbench\-\* modules

2\+

Simulation

sim\-fea, sim\-cfd, sim\-motion, sim\-mesh

3\+

Infrastructure

Terraform, Kubernetes, CI/CD, observability

0\+

# 3\. Definition of Done

A module is "done" when ALL of the following are true:

- Interface contract fully implemented \(all methods return correct types\)
- Unit test coverage > 80%
- Integration tests cover all interface methods via module test harness
- All MCP tools registered and passing MCP contract tests
- Module passes startup health check within 10 seconds
- Module handles shutdown\(\) gracefully with no resource leaks
- Performance benchmarks meet targets defined in ADR \(Master Architecture, Section 8\.2\)
- API reference document updated with any new/changed MCP tools
- Module README written with architecture overview, config options, and troubleshooting
- Docker image built, scanned \(no critical CVEs\), and published to registry
- Helm chart values updated for new service
- Runbook written for common failure scenarios

