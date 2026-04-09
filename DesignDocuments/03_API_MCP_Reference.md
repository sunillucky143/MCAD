__MCP\-CAD Platform__

API and MCP Reference

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Overview

This document is the complete API and MCP tool reference for the MCP\-CAD Platform\. It covers three API surfaces: the MCP Tool API \(for AI agents\), the REST API \(for external integrations and client applications\), and the WebSocket API \(for real\-time event streaming\)\.

All three surfaces share the same authentication system and the same underlying module operations\. They differ only in their transport and protocol\.

## 1\.1 Base URLs

__Surface__

__Base URL__

__Protocol__

MCP Server \(HTTP/SSE\)

https://api\.mcp\-cad\.io/mcp/v1

MCP over HTTP \+ SSE

REST API

https://api\.mcp\-cad\.io/api/v1

HTTPS / JSON

WebSocket

wss://api\.mcp\-cad\.io/ws/v1

WebSocket \+ JSON

MCP Server \(stdio\)

N/A — local process

stdio \(for desktop app\)

## 1\.2 Authentication

All requests require an Authorization header:

Authorization: Bearer <token>

__Token Type__

__Scope__

__Expiry__

__How to Obtain__

User JWT

Full user permissions

15 minutes

POST /api/v1/auth/login

Refresh Token

Token renewal only

7 days

Issued with JWT

AI Agent Token

Explicit tool\-level permissions

Configurable

POST /api/v1/auth/agent\-token

Service Token

Internal service\-to\-service

24 hours

POST /api/v1/auth/service\-token

# 2\. MCP Tool Reference

## 2\.1 Sketch Tools

__Tool Name__

__Input Parameters__

__Returns__

__Notes__

sketch\.create

documentId, faceId|planeId

SketchHandle

Opens sketch mode

sketch\.add\_line

sketchId, x1,y1, x2,y2

EntityId

sketch\.add\_arc

sketchId, cx,cy, r, startAngle, endAngle

EntityId

sketch\.add\_circle

sketchId, cx,cy, r

EntityId

sketch\.add\_rectangle

sketchId, x,y, w,h

EntityId\[\]

Returns 4 line IDs

sketch\.add\_constraint

sketchId, type, entityIds\[\], value?

ConstraintId

type: coincident|parallel|etc

sketch\.get\_dof

sketchId

number

Degrees of freedom remaining

sketch\.solve

sketchId

SolveResult

Returns solved or error\+conflicts

sketch\.close

sketchId

ClosedSketchHandle

Finalizes for feature ops

sketch\.list

documentId

SketchSummary\[\]

sketch\.delete

sketchId

void

Removes sketch \+ dependent features

## 2\.2 Feature Tools

__Tool Name__

__Input Parameters__

__Returns__

__Requires DKD \(imported\)__

feature\.add\_extrude

sketchId, depth, direction?, taper?

FeatureNode

No

feature\.add\_revolve

sketchId, axis, angle

FeatureNode

No

feature\.add\_sweep

sketchId, pathEdgeId

FeatureNode

No

feature\.add\_loft

sketchIds\[\], guideIds?

FeatureNode

No

feature\.add\_fillet

shapeId, edgeIds\[\], radius

FeatureNode

No

feature\.add\_chamfer

shapeId, edgeIds\[\], distance

FeatureNode

No

feature\.add\_shell

shapeId, faceIds\[\], thickness

FeatureNode

No

feature\.add\_hole

shapeId, faceId, x,y, type, size

FeatureNode

No

feature\.add\_pattern\_linear

featureId, direction, count, spacing

FeatureNode

No

feature\.add\_pattern\_circular

featureId, axis, count

FeatureNode

No

feature\.add\_mirror

featureId, planeId

FeatureNode

No

feature\.modify

featureId, paramName, value

RebuildResult

Yes

feature\.suppress

featureId, suppressed

RebuildResult

No

feature\.rollback

featureId

RebuildResult

No

feature\.reorder

featureId, newIndex

RebuildResult

No

feature\.get

featureId

FeatureNode

No

feature\.list

documentId

FeatureNode\[\]

No

feature\.delete

featureId

RebuildResult

Yes

## 2\.3 Assembly Tools

__Tool Name__

__Input Parameters__

__Returns__

__Notes__

assembly\.add\_component

documentId, partDocId, position?, rotation?

ComponentId

assembly\.remove\_component

componentId

void

Checks for dependent mates

assembly\.add\_mate

type, comp1Id, entity1Id, comp2Id, entity2Id, offset?

MateId

type: coincident|parallel|etc

assembly\.remove\_mate

mateId

void

assembly\.move\_component

componentId, position, rotation

void

Unconstrained components only

assembly\.check\_interference

documentId, tolerance?

InterferenceReport

Async — returns jobId

assembly\.explode

documentId, steps?, stepDistance?

ExplodeView

assembly\.get\_bom

documentId, type?

BOMStructure

type: flat|multilevel

assembly\.get\_tree

documentId

AssemblyTree

assembly\.rebuild

documentId

RebuildResult

Force full rebuild

## 2\.4 Simulation Tools

__Tool Name__

__Input Parameters__

__Returns__

__Notes__

sim\.run\_fea

documentId, material, loads\[\], constraints\[\], meshSize?

JobId

Async

sim\.run\_thermal

documentId, material, heatSources\[\], boundaryConditions\[\]

JobId

Async

sim\.run\_cfd

documentId, fluidProps, inletConditions\[\], outletConditions\[\]

JobId

Async

sim\.run\_motion

documentId, timeSpan, timeStep, initialConditions

JobId

Async

sim\.get\_status

jobId

JobStatus

Running|Completed|Failed

sim\.get\_result

jobId, resultType?

SimResult

type: stress|displacement|temperature|velocity

sim\.get\_summary

jobId

SimSummary

Max stress, min FOS, max temp etc\.

sim\.cancel

jobId

void

sim\.list\_jobs

documentId

JobSummary\[\]

## 2\.5 PDM Tools

__Tool Name__

__Input Parameters__

__Returns__

__Notes__

pdm\.commit

documentId, description, revisionLabel?

RevisionRecord

Creates Git commit \+ DB record

pdm\.get\_history

documentId, limit?

RevisionRecord\[\]

pdm\.diff

documentId, revA, revB

DiffReport

Feature\-level diff

pdm\.checkout

documentId, revisionId

void

Loads historical revision into session

pdm\.create\_branch

documentId, branchName

BranchHandle

Design variant

pdm\.get\_status

documentId

DocumentStatus

WIP|InReview|Released

pdm\.submit\_for\_review

documentId, reviewerIds\[\]

ECOId

pdm\.approve

ecoId

RevisionRecord

Requires Approver role

pdm\.get\_bom\_report

documentId, revisionId?

BOMReport

Full structured BOM

# 3\. REST API Reference

## 3\.1 Documents

__Method__

__Endpoint__

__Description__

__Auth__

GET

/documents

List user documents

User JWT

POST

/documents

Create new document

User JWT

GET

/documents/\{id\}

Get document metadata

User JWT

DELETE

/documents/\{id\}

Delete document

Admin

POST

/documents/\{id\}/import

Import foreign CAD file \(multipart\)

Designer\+

GET

/documents/\{id\}/export/\{format\}

Export document \(step|stl|dxf|pdf\)

User JWT

GET

/documents/\{id\}/dkd

Get Design Knowledge Document

User JWT

GET

/documents/\{id\}/thumbnail

Get rendered thumbnail PNG

User JWT

## 3\.2 Users and Auth

__Method__

__Endpoint__

__Description__

POST

/auth/login

Login with email\+password, returns JWT \+ refresh token

POST

/auth/refresh

Exchange refresh token for new JWT

POST

/auth/logout

Invalidate refresh token

POST

/auth/agent\-token

Create AI agent token with explicit permissions

GET

/users/me

Get current user profile

GET

/users

List org users \(Admin only\)

POST

/users

Create user \(Admin only\)

PUT

/users/\{id\}/role

Update user role \(Admin only\)

# 4\. WebSocket Event Streaming

## 4\.1 Connection

const ws = new WebSocket\("wss://api\.mcp\-cad\.io/ws/v1/documents/\{id\}/events"\)

ws\.send\(JSON\.stringify\(\{ type: "auth", token: "<JWT>" \}\)\)

## 4\.2 Event Stream Types

__Event Type__

__Payload__

__Description__

geometry\.rebuild\_complete

\{ shapeIds, durationMs \}

Geometry rebuilt — client should re\-fetch mesh

mesh\.ready

\{ meshData: MeshData \}

Tessellated mesh ready for renderer

feature\.modified

\{ featureId, params, author \}

Feature parameter changed

sim\.job\_progress

\{ jobId, progress, status \}

Simulation progress update

sim\.completed

\{ jobId, resultHandle \}

Simulation complete — results available

dkd\.completed

\{ documentId, confidence \}

Comprehension pass done — AI unlocked

pdm\.committed

\{ revisionId, label, author \}

New revision committed

assembly\.rebuilt

\{ componentIds \}

Assembly mates resolved

mcp\.tool\_called

\{ toolName, callerType, summary \}

AI made a tool call \(for live audit\)

error

\{ code, message, context \}

Server\-side error on document operation

