__MCP\-CAD Platform__

Data Flow and Integration Design

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Core Data Flows

## 1\.1 Human Design Operation Flow

When a human engineer performs a design action \(e\.g\., adds an extrude feature\):

1. User clicks "Extrude" in Ribbon Toolbar and sets parameters in dialog
2. React UI dispatches action to Zustand documentStore
3. documentStore calls REST API: POST /api/v1/mcp/tools/feature\.add\_extrude
4. MCP Server middleware chain: Auth → DocumentContext → Audit → ChangeTracking
5. feature\-dag module creates FeatureNode, calls geometry\-kernel\.extrude\(\)
6. geometry\-kernel executes OCCT extrude, returns ShapeHandle
7. feature\-dag publishes feature\.added and geometry\.rebuilt events
8. tessellation\-svc receives geometry\.rebuilt, tessellates new shape, publishes mesh\.ready
9. WebSocket pushes mesh\.ready to all connected clients for this document
10. React UI receives mesh\.ready event, calls IViewport\.loadMesh\(\) — 3D viewport updates
11. FeatureTreePanel receives feature\.added event — history tree updates
12. StatusBar updates with new mass properties

## 1\.2 AI Design Operation Flow

When Claude performs the same operation in response to "Add a 20mm extrude to the selected sketch":

1. User message arrives at AI Agent Loop module via WebSocket or REST
2. Agent Loop constructs Claude API request: system prompt \(with DKD\) \+ tool list \+ message history
3. Claude responds with tool\_use block: \{ name: "feature\.add\_extrude", input: \{ sketchId, depth: 20 \} \}
4. Agent Loop submits tool call to MCP Server — same code path as step 3 above from here
5. Steps 4\-11 identical to human flow — same modules, same events, same viewport update
6. Claude receives tool result \{ featureId, success: true \} and generates natural language confirmation
7. Agent Loop sends Claude text response to user via WebSocket

*ⓘ  The AI and human flows merge at step 4\. There is only one implementation of each operation\.*

## 1\.3 File Import \+ Comprehension Flow

1. User uploads file via web drag\-drop or native file dialog
2. File sent to POST /api/v1/documents/\{id\}/import \(multipart\)
3. import\-bridge detects format, selects parser \(OCCT/ezdxf/ifcopenshell\)
4. Parser extracts B\-Rep geometry → ShapeHandle\[\] \+ metadata tree
5. import\-bridge runs entity recognizer: topology walk, UUID assignment, MCP resource registration
6. import\-bridge publishes import\.geometry\_ready event
7. comprehension\-engine receives event, starts 5\-pass pipeline \(async, non\-blocking\)
8. Pass 1: geometry scan → GeometryScanReport
9. Pass 2: tessellation\-svc renders 8 views → images sent to Claude vision API
10. Pass 3: Claude generates DesignIntentModel from scan \+ visual \+ metadata
11. Pass 4: OCCT adjacency traversal → DependencyGraph
12. Pass 5: Claude synthesizes DKD, writes to mcp://doc/\{id\}/dkd \+ dkd\_store table
13. comprehension\-engine publishes dkd\.completed event
14. MCP Server middleware DKD gate is now open for write tools on this document
15. Client receives dkd\.completed via WebSocket — AI panel shows comprehension summary

# 2\. Simulation Data Flow

## 2\.1 FEA Job Flow

1. AI or human calls sim\.run\_fea with document ID, material, loads, boundary conditions
2. sim\-fea module validates params, creates SimJob record in PostgreSQL \(status: Queued\)
3. Job pushed to Redis job queue
4. CalculiX worker pod picks up job from queue
5. Worker fetches STEP geometry from document store, fetches material data
6. Gmsh generates mesh from STEP geometry \(mesh density per request param\)
7. Worker writes CalculiX \.inp file, executes ccx solver
8. Worker parses \.frd result, converts to SimResult JSON \+ VTK for visualization
9. Worker uploads SimResult to object storage \(S3/MinIO\)
10. Worker updates SimJob in PostgreSQL: status: Completed, result\_url
11. Worker publishes sim\.completed event to Redis Pub/Sub
12. MCP Server receives event, publishes to document WebSocket channel
13. Client receives sim\.completed, calls sim\.get\_result to fetch summary
14. IViewport\.setSimResultOverlay\(\) maps stress values to vertex colors in 3D viewport

# 3\. PDM Integration Flow

## 3\.1 Revision Commit Flow

1. AI or human calls pdm\.commit with document ID and change description
2. pdm\-service serializes current CADDocument to platform native format \(\.mcpcad\)
3. File committed to Gitea via Git LFS API — returns commit SHA
4. RevisionRecord created in PostgreSQL with commit SHA, author, timestamp, DKD snapshot ID
5. If linked ECO: eco\-workflow module updates ECO status
6. pdm\.committed event published — BOM service updates BOM snapshot for this revision
7. Notification sent to subscribed team members

# 4\. External Integration Points

## 4\.1 ERP Integration

__Data Flow__

__Direction__

__Format__

__Trigger__

BOM export

Platform → ERP

CSV / XML / REST JSON

Manual or on revision release

Part number assignment

ERP → Platform

REST API call

When new part is created in platform

Material data

ERP → Platform

REST API

On demand from material picker

Cost rollup

ERP → Platform

REST API

When BOM panel is opened

## 4\.2 Manufacturing Integration

__Data Flow__

__Direction__

__Format__

__Trigger__

G\-code export

Platform → CNC

RS\-274 G\-code file

CAM workbench export action

STL export

Platform → 3D Printer

STL / 3MF

Export action

DXF export

Platform → Laser Cutter

DXF R2013

Sheet metal flat pattern export

Gerber export

Platform → PCB Fab

RS\-274X Gerber

Electrical workbench export

