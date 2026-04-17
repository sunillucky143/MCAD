/**
 * MCP Server Entry Point — Doc 02 §6, Doc 05 §1.1
 *
 * Starts the MCP HTTP transport server with all registered tools.
 * The Python geometry API server must be running on port 9876.
 */

import { MCPServer } from './MCPServer';
import { EventBus } from '@mcp-cad/event-bus';
import { AuthService } from '@mcp-cad/auth-service';
import { createHttpTransport } from './HttpTransport';
import { createGeometryTools } from './GeometryTools';
import { createSketchTools } from './SketchTools';
import { createFeatureTools } from './FeatureTools';
import { createAssemblyTools } from './AssemblyTools';
import { createPDMTools } from './PDMTools';
import { createImportExportTools } from './ImportExportTools';
import { createComprehensionTools } from './ComprehensionTools';
import { createAgentTools } from './AgentTools';
import { createDrawingTools } from './DrawingTools';
import { createSheetMetalTools } from './SheetMetalTools';
import { createWeldmentTools } from './WeldmentTools';
import { createSurfacingTools } from './SurfacingTools';
import { createBOMTools } from './BOMTools';
import { createECOTools } from './ECOTools';
import { createSimTools } from './SimTools';
import { createMeshTools } from './MeshTools';
import { createFEATools } from './FEATools';
import { createCFDTools } from './CFDTools';
import { createMotionTools } from './MotionTools';
import { createCAMTools } from './CAMTools';
import { createElectricalTools } from './ElectricalTools';
import { createSSOTools } from './SSOTools';
import { createERPTools } from './ERPTools';
import { createPipingTools } from './PipingTools';

const PORT = 3001;

async function main() {
  // Initialize event bus
  const eventBus = new EventBus();

  // Initialize auth service with default dev user
  const authService = new AuthService();
  await authService.initialize({ jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-production' });
  authService.addUser({
    id: 'user-1',
    email: 'admin@mcad.dev',
    displayName: 'Admin',
    role: 'Admin',
    passwordHash: 'admin123',
  });
  authService.addUser({
    id: 'user-2',
    email: 'engineer@mcad.dev',
    displayName: 'Engineer',
    role: 'Engineer',
    passwordHash: 'engineer123',
  });

  // Initialize MCP server
  const mcpServer = new MCPServer();
  await mcpServer.initialize({ eventBus });

  // Register geometry tools (Doc 02 §2.2)
  const geometryTools = createGeometryTools();
  for (const tool of geometryTools) {
    mcpServer.registerTool(tool);
  }

  // Register sketch + extrude tools (Doc 03 §2.1, §2.2)
  const sketchTools = createSketchTools();
  for (const tool of sketchTools) {
    mcpServer.registerTool(tool);
  }

  // Register M1.1 feature tools (revolve, sweep, loft, chamfer, offset, patterns, mirror, hole)
  const featureTools = createFeatureTools();
  for (const tool of featureTools) {
    mcpServer.registerTool(tool);
  }

  // Register assembly tools (Doc 02 §5, Doc 03 §2.3)
  const assemblyTools = createAssemblyTools();
  for (const tool of assemblyTools) {
    mcpServer.registerTool(tool);
  }

  // Register PDM tools (Doc 02 §10, Doc 03 §2.5)
  const pdmTools = createPDMTools();
  for (const tool of pdmTools) {
    mcpServer.registerTool(tool);
  }

  // Register import/export tools (Doc 02 §2.2, Doc 03 §2.4)
  const importExportTools = createImportExportTools();
  for (const tool of importExportTools) {
    mcpServer.registerTool(tool);
  }

  // Register comprehension tools (Doc 01 §7.2, Doc 03)
  const comprehensionTools = createComprehensionTools();
  for (const tool of comprehensionTools) {
    mcpServer.registerTool(tool);
  }

  // Register drawing tools (Doc 01 §4, M1.7.5)
  const drawingTools = createDrawingTools();
  for (const tool of drawingTools) {
    mcpServer.registerTool(tool);
  }

  // Register sheet metal tools (Doc 02 §8.1, M2.1.8)
  const sheetMetalTools = createSheetMetalTools();
  for (const tool of sheetMetalTools) {
    mcpServer.registerTool(tool);
  }

  // Register weldment tools (Doc 02 §8.1, M2.2.7)
  const weldmentTools = createWeldmentTools();
  for (const tool of weldmentTools) {
    mcpServer.registerTool(tool);
  }

  // Register surfacing tools (Doc 02 §8.1, M2.3.7)
  const surfacingTools = createSurfacingTools();
  for (const tool of surfacingTools) {
    mcpServer.registerTool(tool);
  }

  // Register BOM tools (Doc 02 §8.1, M2.4.6)
  const bomTools = createBOMTools();
  for (const tool of bomTools) {
    mcpServer.registerTool(tool);
  }

  // Register ECO workflow tools (Doc 02 §10, M2.5.6)
  const ecoTools = createECOTools();
  for (const tool of ecoTools) {
    mcpServer.registerTool(tool);
  }

  // Register simulation tools (Doc 02 §9.1, M3.1.6)
  const simTools = createSimTools();
  for (const tool of simTools) {
    mcpServer.registerTool(tool);
  }

  // Register mesh tools (Doc 02 §9, M3.2.6)
  const meshTools = createMeshTools();
  for (const tool of meshTools) {
    mcpServer.registerTool(tool);
  }

  // Register FEA tools (Doc 02 §9.2, M3.3.6)
  const feaTools = createFEATools();
  for (const tool of feaTools) {
    mcpServer.registerTool(tool);
  }

  // Register CFD tools (Doc 02 §9.3, M3.4.5)
  const cfdTools = createCFDTools();
  for (const tool of cfdTools) {
    mcpServer.registerTool(tool);
  }

  // Register motion tools (Doc 02 §9, M3.5.5)
  const motionTools = createMotionTools();
  for (const tool of motionTools) {
    mcpServer.registerTool(tool);
  }

  // Register CAM tools (Doc 02 §8, M3.6)
  const camTools = createCAMTools();
  for (const tool of camTools) {
    mcpServer.registerTool(tool);
  }

  // Register electrical tools (Doc 02 §8, M3.7)
  const electricalTools = createElectricalTools();
  for (const tool of electricalTools) {
    mcpServer.registerTool(tool);
  }

  // Register SSO tools (Doc 01 §9.1, M4.1)
  const ssoTools = createSSOTools();
  for (const tool of ssoTools) {
    mcpServer.registerTool(tool);
  }

  // Register ERP tools (Doc 08 §Phase 4, M4.2)
  const erpTools = createERPTools();
  for (const tool of erpTools) {
    mcpServer.registerTool(tool);
  }

  // Register piping tools (Doc 02 §8, M4.3)
  const pipingTools = createPipingTools();
  for (const tool of pipingTools) {
    mcpServer.registerTool(tool);
  }

  // Register AI agent tools (Doc 02 §7)
  const agentTools = createAgentTools({ mcpServer });
  for (const tool of agentTools) {
    mcpServer.registerTool(tool);
  }

  console.log(`[MCP] Registered ${mcpServer.toolCount()} tools`);
  console.log(`[MCP] Tools: ${mcpServer.listToolNames().join(', ')}`);

  // Create and start HTTP transport (Doc 02 §6.2, MSEC.1)
  const app = createHttpTransport({ port: PORT, mcpServer, authService });

  app.listen(PORT, () => {
    console.log(`[MCP] HTTP transport listening on http://127.0.0.1:${PORT}`);
    console.log(`[MCP] Tool list: GET http://127.0.0.1:${PORT}/mcp/tools/list`);
    console.log(`[MCP] Tool call: POST http://127.0.0.1:${PORT}/mcp/tools/call`);
  });
}

main().catch((err) => {
  console.error('[MCP] Fatal error:', err);
  process.exit(1);
});
