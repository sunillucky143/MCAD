__MCP\-CAD Platform__

Client Application Design
Web · Windows · macOS

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Shared Client Architecture

All three client applications share the same business logic, state management, MCP client, and UI component library\. Only the rendering layer \(3D viewport\) and native OS integration layer differ per platform\. This is enforced through a strict layered architecture\.

## 1\.1 Client Layer Stack \(All Platforms\)

__Layer__

__Responsibility__

__Technology__

__Shared?__

UI Component Library

All non\-3D UI: panels, toolbars, dialogs, forms

React 18 \+ TypeScript

100% shared

State Management

Document state, UI state, user preferences

Zustand stores

100% shared

MCP Client

Tool calls, resource reads, streaming

Anthropic MCP TS SDK

100% shared

REST Client

Auth, document CRUD, file upload/download

Axios \+ React Query

100% shared

WebSocket Client

Real\-time event subscription

Native WS \+ event dispatcher

100% shared

Document Store

Local cache of CADDocument state

Custom store

100% shared

Render Interface

Abstract viewport contract

IViewport interface \(TS\)

100% shared

Render Web

Three\.js \+ WebGPU implementation

Three\.js r155 \+ WebGPU

Web only

Render Windows

Direct3D 12 implementation

C\+\+ / DirectX 12 / WinUI 3

Windows only

Render macOS

Metal implementation

Swift / Metal / SwiftUI

macOS only

Native FS \(Windows\)

File open/save dialogs, shell integration

Win32 / WinRT

Windows only

Native FS \(macOS\)

File open/save, Finder integration

AppKit / FileCoordinator

macOS only

Native FS \(Web\)

File System Access API

Browser API

Web only

# 2\. Web Application

## 2\.1 Technology Stack

- Framework: React 18 \+ TypeScript 5 \(Vite build toolchain\)
- 3D Rendering: Three\.js r155 with WebGPU renderer \(WebGL fallback for older browsers\)
- State: Zustand — one store per domain \(documentStore, uiStore, simStore, pdmStore\)
- Routing: React Router v6 — /app/documents, /app/documents/\{id\}/edit, /app/settings
- Styling: Tailwind CSS v3 — utility\-first, no runtime overhead
- Build: Vite \+ esbuild — sub\-1s HMR, tree\-shaken production bundles
- Deployment: Static SPA to CDN; API requests proxied through edge

## 2\.2 Application Shell Layout

The web app reproduces the SolidWorks window layout as a responsive single\-page application:

__Region__

__Component__

__Content__

Top

RibbonToolbar

Workbench tabs \+ feature tools \+ document controls

Left \(collapsible\)

FeatureTreePanel

Parametric history DAG, ordered list, rollback slider

Left \(collapsible\)

AssemblyTreePanel

Component hierarchy when in assembly mode

Centre

Viewport3D

Three\.js / WebGPU canvas — takes all remaining space

Right \(collapsible\)

PropertiesPanel

Selected feature/face properties \+ MCP resource address

Right \(collapsible\)

AIPanel

Claude chat interface \+ agent activity feed

Bottom

StatusBar

Solver DOF, units, coordinate display, job status

Bottom \(expandable\)

SimResultsPanel

Stress plots, FEA summary, CFD results

Floating

SketchEditor

Overlays viewport when sketch is active

Floating

PDMPanel

Revision history, approval state, diff view

## 2\.3 3D Viewport — Web \(Three\.js / WebGPU\)

- Uses Three\.js r155 with WebGPURenderer \(primary\) and WebGLRenderer \(fallback\)
- Geometry received as tessellated mesh from tessellation\-svc via WebSocket mesh\.ready event
- Scene graph: each OCCT face = one Three\.js Mesh; edges = LineSegments
- Materials: MeshStandardMaterial with PBR shading; simulation results mapped as vertex color
- Selection: GPU picking via render\-to\-texture — click returns FaceId / EdgeId for MCP addressing
- Navigation: orbit \(left drag\), pan \(middle drag\), zoom \(scroll\) — matching SolidWorks defaults
- LOD: large assemblies use simplified mesh \(lower poly count\) beyond 5m camera distance
- Performance target: 60fps at 50k faces on integrated GPU \(M2 MacBook Air\)

## 2\.4 AI Chat Panel

- Full\-height panel on right side, collapsible to icon
- Input: textarea with Shift\+Enter newline, Enter to send
- Message thread shows: user messages, Claude text responses, tool calls as expandable cards
- Tool call card shows: tool name, parameters, result summary, timing
- Activity indicator when Claude is executing a multi\-step tool chain
- Inline 3D viewport highlight: when Claude references a feature, it highlights in the viewport
- Comprehension status shown at top of panel: DKD confidence scores, unknowns remaining

# 3\. Windows Application

## 3\.1 Technology Stack

- Shell: WinUI 3 \(Windows App SDK 1\.5\+\) — native Win32 window, title bar, system chrome
- 3D Rendering: Direct3D 12 via custom C\+\+ rendering engine — full hardware rasterization
- UI Components: React 18 \+ TypeScript running in WebView2 \(Chromium\-based, sandboxed\)
- Bridge: WinRT/Win32 bridge layer between WebView2 \(React UI\) and native D3D12 renderer
- File System: Win32 IFileDialog for open/save; Shell namespace integration for PDM vault
- Distribution: MSIX package — signed, sandboxed, auto\-update via Windows Package Manager
- Min requirements: Windows 10 22H2, DirectX 12 Feature Level 11\.0, 8GB RAM, 4GB VRAM

## 3\.2 Architecture: WebView2 \+ Native Renderer Bridge

The key design challenge for Windows is running React UI alongside a native D3D12 renderer in the same window\. The solution uses a layered window approach:

1. WinUI 3 window hosts a D3D12 swap chain covering the viewport region
2. WebView2 control overlays the window with a transparent viewport region \(hit\-test\-visible: none\)
3. React UI renders all non\-viewport content \(panels, toolbar, dialogs\) in WebView2
4. Bridge layer \(WinRT component\) receives render commands from React via postMessage
5. D3D12 renderer draws the 3D scene into the swap chain behind the WebView2 transparent region
6. Mouse events in the viewport region are captured by D3D12 layer via raw input; forwarded to React for UI state updates

*ⓘ  This approach gives native D3D12 performance for the 3D viewport while keeping all UI logic in the shared React codebase\.*

## 3\.3 Windows\-Native Advantages

- Direct3D 12: async compute for tessellation, hardware mesh shaders for large assemblies
- Win32 file dialogs: full Windows shell integration, network drives, PDM vault mapped drives
- Windows Hello: biometric authentication for document vault access
- Background service: optional Windows service for PDM sync, notification, offline cache refresh
- COM interop: optional SolidWorks file format direct read via SolidWorks COM API if SW is installed
- Multi\-monitor: native DPI awareness per monitor, drag\-between\-monitor with correct scaling

# 4\. macOS Application

## 4\.1 Technology Stack

- Shell: SwiftUI \+ AppKit — native macOS window, title bar, system menu, Dock integration
- 3D Rendering: Metal 3 via custom Swift/Objective\-C rendering engine
- UI Components: React 18 \+ TypeScript running in WKWebView \(WebKit\-based\)
- Bridge: Swift\-to\-WebView bridge via WKScriptMessageHandler \+ JavaScript injection
- File System: NSOpenPanel / NSSavePanel; NSFileCoordinator for document package coordination
- Distribution: Universal binary \(Apple Silicon \+ Intel\); Mac App Store or notarized DMG
- Min requirements: macOS 13 Ventura, Metal\-capable GPU, 8GB RAM

## 4\.2 Architecture: WKWebView \+ Metal Renderer Bridge

Same layered approach as Windows, adapted for macOS:

1. NSWindow hosts an NSView hierarchy: CAMetalLayer \(viewport\) \+ WKWebView \(UI overlay\)
2. WKWebView has a transparent viewport region — React UI renders around it
3. Swift Bridge class: WKScriptMessageHandler receives messages from React
4. Metal renderer draws into CAMetalLayer using MTKView\-equivalent custom render loop
5. Mouse/trackpad events in viewport region captured by NSView subclass, trackpad gestures recognized natively
6. Apple Silicon: GPU and CPU share unified memory — zero\-copy mesh upload to Metal

## 4\.3 macOS\-Native Advantages

- Metal 3: mesh shaders \(M2\+\), MetalFX upscaling for high\-res display performance
- Apple Silicon: unified memory eliminates CPU\-GPU copy for large meshes; Neural Engine for ML\-assisted rendering
- ProMotion: adaptive refresh rate \(1\-120Hz\) — GPU drives rate, saves battery on static views
- Continuity Camera: use iPhone as document scanner \(scan hand sketches → import as reference\)
- Handoff: open document on Mac, continue on iPad \(future — iPadOS app\)
- Spotlight integration: documents indexed by Spotlight for fast search
- Quick Look: \.mcpcad file format has Quick Look plugin — thumbnail in Finder without opening app

## 4\.4 Shared IViewport Interface

Both desktop renderers implement this TypeScript\-callable interface, ensuring the React UI never has platform\-specific rendering code:

interface IViewport \{

  loadMesh\(meshData: MeshData\): Promise<void>

  updateMeshMaterial\(shapeId, material: MaterialDef\): void

  setSelection\(entityIds: EntityId\[\]\): void

  getSelection\(\): EntityId\[\]

  setCameraView\(view: CameraView\): void

  getCameraState\(\): CameraState

  setSimResultOverlay\(jobId, resultType\): void

  clearSimResultOverlay\(\): void

  captureView\(width, height\): Promise<ImageData>  // for comprehension render pass

  setRenderMode\(mode: "shaded"|"wireframe"|"xray"|"realistic"\): void

\}

# 5\. Offline Mode \(Windows \+ macOS\)

## 5\.1 Offline Capabilities

__Feature__

__Offline Available?__

__Notes__

Open existing documents

Yes

Cached in local SQLite \+ local OCCT

Create new geometry

Yes

Full geometry kernel runs locally

Constraint solving

Yes

SolveSpace runs locally

Assembly operations

Yes

Local only

FEA / CFD simulation

No

Requires server\-side solvers \(CalculiX/OpenFOAM\)

AI / Claude interaction

No

Requires Claude API \(internet\)

PDM commit

Queued

Commits queued locally, synced on reconnect

File import

Yes

OCCT runs locally

Comprehension pass

No

Requires Claude API

Drawing generation

Yes

TechDraw equivalent runs locally

Export \(STEP, STL, DXF\)

Yes

OCCT runs locally

