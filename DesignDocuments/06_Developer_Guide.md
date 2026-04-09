__MCP\-CAD Platform__

Developer Guide and Engineering Conventions

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Repository Structure

The platform uses a monorepo structure managed with Turborepo\. All modules are packages in the same repo, enabling atomic commits across module boundaries while maintaining strict interface discipline\.

mcp\-cad\-platform/

├── packages/

│   ├── shared\-types/          \# All shared TypeScript interfaces \(IModule, CADDocument, etc\.\)

│   ├── event\-bus/             \# In\-process event pub/sub implementation

│   ├── module\-registry/       \# Module registration and dependency resolution

│   ├── mcp\-server/            \# MCP server \+ tool registry \+ middleware

│   ├── ai\-agent\-loop/         \# Claude integration \+ agent orchestration

│   ├── geometry\-kernel/       \# PythonOCC wrapper \+ OCCT bridge

│   ├── feature\-dag/           \# Parametric feature history

│   ├── constraint\-solver/     \# SolveSpace bridge \+ sketch management

│   ├── assembly\-engine/       \# Assembly mates \+ BOM

│   ├── tessellation\-svc/      \# OCCT → mesh conversion

│   ├── import\-bridge/         \# Format parsers \+ entity recognizer

│   ├── comprehension\-engine/  \# 5\-pass DKD generation

│   ├── workbench\-sheetmetal/

│   ├── workbench\-weldments/

│   ├── workbench\-surfacing/

│   ├── workbench\-electrical/

│   ├── workbench\-piping/

│   ├── workbench\-cam/

│   ├── sim\-fea/               \# CalculiX worker service

│   ├── sim\-cfd/               \# OpenFOAM worker service

│   ├── sim\-motion/

│   ├── sim\-mesh/              \# Gmsh service

│   ├── drawing\-engine/        \# TechDraw\-based 2D drawings

│   ├── pdm\-service/           \# Git LFS \+ PostgreSQL PDM

│   ├── bom\-service/

│   ├── eco\-workflow/

│   ├── file\-export/

│   ├── auth\-service/

│   └── storage\-service/

├── apps/

│   ├── web/                   \# React SPA \(Vite\)

│   ├── windows/               \# WinUI 3 \+ WebView2 \+ D3D12

│   └── macos/                 \# SwiftUI \+ WKWebView \+ Metal

├── infra/

│   ├── terraform/             \# All infrastructure as code

│   ├── kubernetes/            \# Helm charts per service

│   └── docker/                \# Dockerfiles per service

└── tools/

    ├── module\-generator/      \# CLI to scaffold a new module

    └── mcp\-tool\-linter/       \# Validates MCP tool schema compliance

# 2\. Module Creation Guide

## 2\.1 Scaffolding a New Module

Use the module generator to create a new module with all boilerplate:

npx @mcp\-cad/module\-generator create \-\-id my\-module \-\-type workbench

This creates the package with: package\.json, IMyModule\.ts interface, MyModule\.ts implementation, index\.ts registration, jest\.config\.ts, and README\.md\.

## 2\.2 Module Rules \(Non\-Negotiable\)

- MUST implement IModule interface from @mcp\-cad/shared\-types
- MUST NOT import from another module's src/ directory — only from its published interface
- MUST declare all dependencies in the module registration — no undeclared runtime dependencies
- MUST register all MCP tools in the initialize\(\) method, before health\(\) returns Healthy
- MUST publish domain events via the Event Bus — no direct method calls between modules
- MUST have > 80% unit test coverage on all interface methods
- MUST export a version string matching the package\.json version
- MUST handle shutdown\(\) gracefully — drain in\-flight requests, release resources

## 2\.3 Adding a New MCP Tool

1. Define input schema as a TypeScript interface in shared\-types if shared, or locally if module\-private
2. Implement the handler method in your module class
3. Register in initialize\(\):

this\.mcpServer\.registerTool\(\{

  name: "mymodule\.my\_action",

  description: "Clear, one\-sentence description for Claude",

  inputSchema: MyActionInputSchema,

  requiresDKD: false,

  requiredRole: \["Designer", "Engineer", "AIAgent"\],

  handler: this\.myAction\.bind\(this\),

  moduleId: this\.id,

  version: this\.version,

\}\);

1. Write integration test using MCP test client
2. Update 03\_API\_MCP\_Reference\.docx — tool reference is part of the PR

# 3\. Coding Standards

## 3\.1 TypeScript \(All TS modules\)

- strict: true in tsconfig — no implicit any, no unsafe assignments
- ESLint with @typescript\-eslint/recommended \+ import/no\-internal\-modules rule
- Prettier for formatting — 2\-space indent, single quotes, trailing commas
- No class inheritance chains > 2 levels — prefer composition
- All async functions must handle errors explicitly — no unhandled Promise rejections
- All public interface methods must have JSDoc comments

## 3\.2 Python \(Geometry / Simulation modules\)

- Python 3\.11\+ — use type hints everywhere \(mypy strict mode\)
- Black for formatting, Ruff for linting
- No global state — all state passed through function parameters or class instances
- OCCT operations must run on the dedicated OCCT thread — use the OcctExecutor\.submit\(\) helper
- All external process calls \(ccx, OpenFOAM\) must have timeout handling and cleanup

## 3\.3 Swift \(macOS renderer\)

- Swift 5\.9\+ with strict concurrency \(async/await, actors\)
- Metal shaders in \.metal files, never inline strings
- No force\-unwrap \(\!\) in production code — use guard let or if let
- SwiftLint with default ruleset \+ custom rules for Metal safety

## 3\.4 C\+\+ \(Windows renderer\)

- C\+\+20, MSVC or Clang\-cl
- RAII everywhere — no raw new/delete, use smart pointers
- DirectX 12 resource management via D3D12MA \(D3D12 Memory Allocator\)
- All COM interfaces wrapped in ComPtr<T>
- Clang\-Format for code formatting

# 4\. Testing Strategy

## 4\.1 Test Pyramid

__Level__

__Scope__

__Tool__

__Coverage Target__

__Run On__

Unit

Individual module methods, pure functions

Jest \(TS\), pytest \(Python\), XCTest \(Swift\)

>80% per module

Every commit

Integration

Module pairs via interface contract

Jest \+ module test harness

>60% cross\-module paths

Every PR

MCP Contract

All MCP tools via MCP test client

Custom MCP test framework

100% of registered tools

Every PR

E2E \(Web\)

Full user workflows in browser

Playwright

Critical path coverage

Nightly

E2E \(Windows\)

Full user workflows in WinUI 3 app

WinAppDriver

Critical path coverage

Nightly

E2E \(macOS\)

Full user workflows in macOS app

XCUITest

Critical path coverage

Nightly

Performance

Render fps, rebuild latency, sim throughput

Custom benchmark suite

Per perf targets in ADR

Weekly

Geometry regression

OCCT operation correctness \(known shapes\)

pytest \+ shape comparison

100% of known geometries

Every PR

# 5\. CI/CD Pipeline

## 5\.1 Pipeline Stages

1. Lint: ESLint, Prettier check, Ruff, mypy, SwiftLint, Clang\-Format — parallel per language
2. Unit Tests: all packages in parallel via Turborepo task graph
3. Build: TypeScript compile, Python wheel build, Swift compile, C\+\+ compile — parallel
4. Docker Build: each service package builds its container image
5. Integration Tests: spin up local stack \(docker\-compose\), run integration suite
6. MCP Contract Tests: validate all registered tools against schema and behavior
7. Security Scan: Trivy for container vulnerabilities, Semgrep for code patterns
8. Publish: push images to container registry, update Helm chart versions
9. Deploy \(Staging\): Helm upgrade to staging cluster — auto on main branch merge
10. E2E Tests \(Staging\): Playwright \+ WinAppDriver \+ XCUITest against staging
11. Deploy \(Prod\): Helm upgrade to production — manual approval gate required

## 5\.2 Feature Flag System

New modules and major features are released behind feature flags to enable gradual rollout and A/B testing:

const flags = useFeatureFlags\(\)

if \(flags\.isEnabled\("workbench\-piping\-v1"\)\) \{

  moduleRegistry\.load\("workbench\-piping"\)

\}

Feature flags are stored in PostgreSQL and managed via admin UI\. AI agent tools registered by a flagged module are also gated — the MCP tool list served to Claude excludes tools from inactive modules\.

# 6\. Observability

## 6\.1 Metrics \(Prometheus\)

- mcp\_tool\_calls\_total\{tool, module, caller\_type, result\} — counter
- mcp\_tool\_duration\_seconds\{tool, module\} — histogram
- geometry\_rebuild\_duration\_ms\{operation\} — histogram
- sim\_job\_queue\_depth\{solver\} — gauge
- sim\_job\_duration\_seconds\{solver\} — histogram
- dkd\_generation\_duration\_seconds — histogram
- comprehension\_confidence\_score\{document\_type\} — histogram
- active\_sessions\{client\_type\} — gauge
- document\_load\_time\_ms — histogram

## 6\.2 Distributed Tracing \(OpenTelemetry\)

Every MCP tool call is a root span\. All downstream operations \(geometry rebuild, simulation job, event bus messages\) are child spans\. Traces are exported to Jaeger and can be queried to diagnose latency in any operation path\.

Trace context is propagated through: REST requests \(W3C TraceContext headers\), Redis messages \(trace ID in job metadata\), WebSocket messages \(trace ID in event payload\)\.

## 6\.3 Alerting Rules

__Alert__

__Condition__

__Severity__

__Action__

MCP tool error rate high

Error rate > 5% over 5min

P2

Page on\-call engineer

Geometry rebuild P99 > 5s

p99 latency > 5000ms over 10min

P2

Page on\-call engineer

Sim job queue depth

Queue depth > 100 for > 15min

P3

Alert \+ auto\-scale workers

DKD generation failure

Failure rate > 10% over 5min

P2

Page \+ alert Claude API status

PostgreSQL replication lag

Lag > 30s

P2

Page DBA on\-call

Pod crash loop

CrashLoopBackOff for > 5min

P1

Page \+ auto\-restart attempt

Disk usage > 85%

Object storage or PVC > 85%

P3

Alert infra team

