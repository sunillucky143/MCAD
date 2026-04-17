/**
 * Ribbon Toolbar — Doc 04 Section 2.2
 * Top toolbar with workbench tabs and complete feature creation tools.
 */

import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';
import { useSceneStore } from '../stores/sceneStore';
import {
  createBoxMesh, createCylinderMesh, createSphereMesh,
  extrudeRectangleMesh, revolveRectangleMesh, sweepMesh, loftMesh,
  booleanOp, filletShape, chamferShape, offsetShape,
  patternLinear, patternCircular, mirrorShape, holeWizard,
  importStepFile, getExportUrl, sketchCreate,
} from '../services/mcpClient';
import { useSketchStore } from '../stores/sketchStore';
import { useAuthStore } from '../stores/authStore';
import type { SketchPlane } from '../stores/sketchStore';
import { useRef } from 'react';
import type { MeshData } from '../services/mcpClient';

const WORKBENCHES = [
  { id: 'part', label: 'Part' },
  { id: 'assembly', label: 'Assembly' },
  { id: 'drawing', label: 'Drawing' },
  { id: 'sheetmetal', label: 'Sheet Metal' },
  { id: 'weldments', label: 'Weldments' },
  { id: 'surfacing', label: 'Surfacing' },
  { id: 'cam', label: 'CAM' },
  { id: 'electrical', label: 'Electrical' },
  { id: 'piping', label: 'Piping' },
  { id: 'simulation', label: 'Simulation' },
];

type BtnColor = 'green' | 'purple' | 'blue' | 'orange' | 'red' | 'teal';

const COLOR_MAP: Record<BtnColor, { bg: string; fg: string; border: string }> = {
  green:  { bg: '#2a4a2a', fg: '#8fbc8f', border: '#3a6a3a' },
  purple: { bg: '#3a2a4a', fg: '#b08fd9', border: '#5a3a6a' },
  blue:   { bg: '#2a3a4a', fg: '#8fb8d9', border: '#3a5a6a' },
  orange: { bg: '#4a3a2a', fg: '#d9b08f', border: '#6a5a3a' },
  red:    { bg: '#4a2a2a', fg: '#d98f8f', border: '#6a3a3a' },
  teal:   { bg: '#2a4a4a', fg: '#8fd9d9', border: '#3a6a6a' },
};

function ToolBtn({ label, color, onClick, disabled, title }: {
  label: string; color: BtnColor; onClick: () => void; disabled?: boolean; title?: string;
}) {
  const c = COLOR_MAP[color];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        padding: '4px 8px',
        background: disabled ? '#333' : c.bg,
        color: disabled ? '#666' : c.fg,
        border: `1px solid ${disabled ? '#444' : c.border}`,
        borderRadius: 3,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 11,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </button>
  );
}

function Sep() {
  return <div style={{ width: 1, height: 24, background: '#444', margin: '0 4px', flexShrink: 0 }} />;
}

function GroupLabel({ text }: { text: string }) {
  return <span style={{ fontSize: 9, color: '#666', textTransform: 'uppercase', letterSpacing: 0.5, flexShrink: 0 }}>{text}</span>;
}

export function RibbonToolbar() {
  const { documentName, activeWorkbench, setActiveWorkbench, isDirty, addFeature } =
    useDocumentStore();
  const { toggleAIPanel, setStatus, selectedEntityIds } = useUIStore();
  const { addMesh, removeMesh, meshes } = useSceneStore();
  const { active: sketchActive, startSketch } = useSketchStore();
  const { email: userEmail, role: userRole, logout } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleNewSketch = async () => {
    const plane = prompt('Sketch plane (XY, XZ, YZ):', 'XY')?.toUpperCase() as SketchPlane;
    if (!plane || !['XY', 'XZ', 'YZ'].includes(plane)) { setStatus('Cancelled'); return; }
    setStatus(`Creating sketch on ${plane}...`);
    try {
      const { sketchId } = await sketchCreate(plane);
      startSketch(sketchId, plane);
      setStatus(`Sketch on ${plane} — add entities, then close`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const getSelectedShapeHandle = (): string | null => {
    if (selectedEntityIds.length !== 1) return null;
    const m = meshes.find((m) => m.id === selectedEntityIds[0]);
    return m?.shapeHandle ?? null;
  };

  const getSelectedShapeHandles = (): [string, string] | null => {
    if (selectedEntityIds.length !== 2) return null;
    const a = meshes.find((m) => m.id === selectedEntityIds[0]);
    const b = meshes.find((m) => m.id === selectedEntityIds[1]);
    if (!a || !b) return null;
    return [a.shapeHandle, b.shapeHandle];
  };

  const addResult = (type: string, params: Record<string, unknown>, shapeHandle: string, mesh: MeshData, replacedIds?: string[]) => {
    const featureId = `feature-${Date.now()}`;
    if (replacedIds) {
      for (const id of replacedIds) removeMesh(id);
    }
    addFeature({ id: featureId, type, params, suppressed: false, createdBy: 'human' });
    addMesh({ id: featureId, shapeHandle, featureType: type, mesh });
    return featureId;
  };

  const wrap = async (label: string, fn: () => Promise<void>) => {
    setStatus(`${label}...`);
    try {
      await fn();
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // ── Primitive creators ──────────────────────────────────────
  const handleCreateBox = () => wrap('Creating box', async () => {
    const w = parseFloat(prompt('Width (mm):', '20') || '');
    const h = parseFloat(prompt('Height (mm):', '20') || '');
    const d = parseFloat(prompt('Depth (mm):', '20') || '');
    if (isNaN(w) || isNaN(h) || isNaN(d)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await createBoxMesh(w, h, d);
    addResult('Box', { width: w, height: h, depth: d }, shapeHandle, mesh);
    setStatus(`Box ${w}x${h}x${d} — ${mesh.triangleCount} tris`);
  });

  const handleCreateCylinder = () => wrap('Creating cylinder', async () => {
    const r = parseFloat(prompt('Radius (mm):', '10') || '');
    const h = parseFloat(prompt('Height (mm):', '30') || '');
    if (isNaN(r) || isNaN(h)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await createCylinderMesh(r, h);
    addResult('Cylinder', { radius: r, height: h }, shapeHandle, mesh);
    setStatus(`Cylinder r=${r} h=${h} — ${mesh.triangleCount} tris`);
  });

  const handleCreateSphere = () => wrap('Creating sphere', async () => {
    const r = parseFloat(prompt('Radius (mm):', '15') || '');
    if (isNaN(r)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await createSphereMesh(r);
    addResult('Sphere', { radius: r }, shapeHandle, mesh);
    setStatus(`Sphere r=${r} — ${mesh.triangleCount} tris`);
  });

  // ── Feature tools ───────────────────────────────────────────
  const handleExtrude = () => wrap('Extruding', async () => {
    const w = parseFloat(prompt('Width (mm):', '30') || '');
    const h = parseFloat(prompt('Height (mm):', '20') || '');
    const d = parseFloat(prompt('Depth (mm):', '15') || '');
    if (isNaN(w) || isNaN(h) || isNaN(d)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await extrudeRectangleMesh(0, 0, w, h, d);
    addResult('Extrude', { width: w, height: h, depth: d }, shapeHandle, mesh);
    setStatus(`Extrude — ${mesh.triangleCount} tris`);
  });

  const handleRevolve = () => wrap('Revolving', async () => {
    const w = parseFloat(prompt('Profile width (mm):', '5') || '');
    const h = parseFloat(prompt('Profile height (mm):', '3') || '');
    const angle = parseFloat(prompt('Angle (degrees):', '360') || '');
    if (isNaN(w) || isNaN(h) || isNaN(angle)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await revolveRectangleMesh(10, 0, w, h, 'Y', angle);
    addResult('Revolve', { width: w, height: h, angle }, shapeHandle, mesh);
    setStatus(`Revolve ${angle}° — ${mesh.triangleCount} tris`);
  });

  const handleSweep = () => wrap('Sweeping', async () => {
    const r = parseFloat(prompt('Profile radius (mm):', '5') || '');
    const len = parseFloat(prompt('Length (mm):', '50') || '');
    if (isNaN(r) || isNaN(len)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await sweepMesh(r, 0, 0, 0, 0, 0, len);
    addResult('Sweep', { radius: r, length: len }, shapeHandle, mesh);
    setStatus(`Sweep — ${mesh.triangleCount} tris`);
  });

  const handleLoft = () => wrap('Lofting', async () => {
    const r1 = parseFloat(prompt('Bottom radius (mm):', '15') || '');
    const r2 = parseFloat(prompt('Top radius (mm):', '8') || '');
    const h = parseFloat(prompt('Height (mm):', '40') || '');
    if (isNaN(r1) || isNaN(r2) || isNaN(h)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await loftMesh([
      { cx: 0, cy: 0, cz: 0, radius: r1, normalX: 0, normalY: 0, normalZ: 1 },
      { cx: 0, cy: 0, cz: h, radius: r2, normalX: 0, normalY: 0, normalZ: 1 },
    ]);
    addResult('Loft', { bottomRadius: r1, topRadius: r2, height: h }, shapeHandle, mesh);
    setStatus(`Loft — ${mesh.triangleCount} tris`);
  });

  // ── Boolean operations ──────────────────────────────────────
  const handleBoolean = (op: 'union' | 'subtract' | 'intersect') => wrap(`Boolean ${op}`, async () => {
    const handles = getSelectedShapeHandles();
    if (!handles) { setStatus('Select exactly 2 features for boolean'); return; }
    const { shapeHandle, mesh } = await booleanOp(handles[0], handles[1], op);
    addResult(`Boolean ${op}`, { operation: op }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Boolean ${op} — ${mesh.triangleCount} tris`);
  });

  // ── Modifications ───────────────────────────────────────────
  const handleFillet = () => wrap('Filleting', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for fillet'); return; }
    const r = parseFloat(prompt('Fillet radius (mm):', '2') || '');
    const edges = prompt('Edge indices (comma-separated, or "all"):', 'all');
    if (isNaN(r) || !edges) { setStatus('Cancelled'); return; }
    const edgeIndices = edges === 'all' ? Array.from({ length: 12 }, (_, i) => i) : edges.split(',').map(Number);
    const { shapeHandle, mesh } = await filletShape(sh, edgeIndices, r);
    addResult('Fillet', { radius: r }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Fillet r=${r} — ${mesh.triangleCount} tris`);
  });

  const handleChamfer = () => wrap('Chamfering', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for chamfer'); return; }
    const d = parseFloat(prompt('Chamfer distance (mm):', '2') || '');
    const edges = prompt('Edge indices (comma-separated, or "all"):', 'all');
    if (isNaN(d) || !edges) { setStatus('Cancelled'); return; }
    const edgeIndices = edges === 'all' ? Array.from({ length: 12 }, (_, i) => i) : edges.split(',').map(Number);
    const { shapeHandle, mesh } = await chamferShape(sh, edgeIndices, d);
    addResult('Chamfer', { distance: d }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Chamfer d=${d} — ${mesh.triangleCount} tris`);
  });

  const handleOffset = () => wrap('Offsetting', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for offset'); return; }
    const d = parseFloat(prompt('Offset distance (mm, positive=expand):', '2') || '');
    if (isNaN(d)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await offsetShape(sh, d);
    addResult('Offset', { distance: d }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Offset d=${d} — ${mesh.triangleCount} tris`);
  });

  // ── Patterns ────────────────────────────────────────────────
  const handleLinearPattern = () => wrap('Linear pattern', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for linear pattern'); return; }
    const axis = prompt('Direction axis (X, Y, or Z):', 'X')?.toUpperCase();
    const count = parseInt(prompt('Count (including original):', '3') || '');
    const spacing = parseFloat(prompt('Spacing (mm):', '25') || '');
    if (!axis || isNaN(count) || isNaN(spacing)) { setStatus('Cancelled'); return; }
    const dir = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[axis] || [1, 0, 0];
    const { shapeHandle, mesh } = await patternLinear(sh, dir[0], dir[1], dir[2], count, spacing);
    addResult('Linear Pattern', { axis, count, spacing }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Linear pattern ${count}x @ ${spacing}mm — ${mesh.triangleCount} tris`);
  });

  const handleCircularPattern = () => wrap('Circular pattern', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for circular pattern'); return; }
    const axis = prompt('Axis (X, Y, or Z):', 'Z')?.toUpperCase();
    const count = parseInt(prompt('Count:', '4') || '');
    if (!axis || isNaN(count)) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await patternCircular(sh, axis, count);
    addResult('Circular Pattern', { axis, count }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Circular pattern ${count}x around ${axis} — ${mesh.triangleCount} tris`);
  });

  const handleMirror = () => wrap('Mirroring', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for mirror'); return; }
    const plane = prompt('Mirror plane (XY, YZ, or XZ):', 'YZ')?.toUpperCase();
    if (!plane) { setStatus('Cancelled'); return; }
    const { shapeHandle, mesh } = await mirrorShape(sh, plane);
    addResult('Mirror', { plane }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Mirror across ${plane} — ${mesh.triangleCount} tris`);
  });

  const handleHole = () => wrap('Hole wizard', async () => {
    const sh = getSelectedShapeHandle();
    if (!sh) { setStatus('Select 1 feature for hole'); return; }
    const dia = parseFloat(prompt('Hole diameter (mm):', '10') || '');
    const holeType = prompt('Hole type (through / blind):', 'through') || 'through';
    const face = parseInt(prompt('Face index:', '0') || '0');
    if (isNaN(dia)) { setStatus('Cancelled'); return; }
    const depth = holeType === 'blind' ? parseFloat(prompt('Depth (mm):', '10') || '10') : undefined;
    const { shapeHandle, mesh } = await holeWizard(sh, face, dia, holeType, depth);
    addResult('Hole', { diameter: dia, type: holeType }, shapeHandle, mesh, selectedEntityIds);
    setStatus(`Hole d=${dia} ${holeType} — ${mesh.triangleCount} tris`);
  });

  // ── Import/Export ───────────────────────────────────────────
  const handleImportStep = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus(`Importing ${file.name}...`);
    try {
      const { shapeHandle, mesh } = await importStepFile(file);
      addResult('Import', { file: file.name }, shapeHandle, mesh);
      setStatus(`Imported ${file.name} — ${mesh.triangleCount} tris`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleExport = (format: 'step' | 'stl' | 'dxf') => {
    const lastMesh = meshes[meshes.length - 1];
    if (!lastMesh) { setStatus('No shape to export'); return; }
    const url = getExportUrl(lastMesh.shapeHandle, format);
    window.open(url, '_blank');
    setStatus(`Exporting ${format.toUpperCase()}...`);
  };

  const has1 = selectedEntityIds.length === 1 && meshes.some((m) => m.id === selectedEntityIds[0]);
  const has2 = selectedEntityIds.length === 2;

  return (
    <div style={{ background: '#1e1e1e', borderBottom: '1px solid #333' }}>
      {/* Workbench tabs */}
      <div style={{ display: 'flex', alignItems: 'center', height: 32, padding: '0 12px', gap: 2, borderBottom: '1px solid #2a2a2a' }}>
        <span style={{ fontWeight: 600, color: '#4a90d9', marginRight: 12, fontSize: 14 }}>MCP-CAD</span>
        {WORKBENCHES.map((wb) => (
          <button
            key={wb.id}
            onClick={() => setActiveWorkbench(wb.id)}
            style={{
              padding: '4px 10px',
              background: activeWorkbench === wb.id ? '#333' : 'transparent',
              color: activeWorkbench === wb.id ? '#fff' : '#888',
              border: 'none',
              borderBottom: activeWorkbench === wb.id ? '2px solid #4a90d9' : '2px solid transparent',
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            {wb.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <span style={{ color: '#888', fontSize: 11 }}>{documentName}{isDirty ? ' *' : ''}</span>
        <button
          onClick={toggleAIPanel}
          style={{
            padding: '4px 10px',
            background: '#2d5a8e',
            color: '#fff',
            border: 'none',
            borderRadius: 3,
            cursor: 'pointer',
            fontSize: 11,
            marginLeft: 8,
          }}
        >
          AI Assistant
        </button>
        <div style={{ width: 1, height: 16, background: '#444', margin: '0 6px' }} />
        <span style={{ fontSize: 10, color: '#888' }}>{userEmail} ({userRole})</span>
        <button
          onClick={logout}
          style={{
            padding: '3px 8px',
            background: 'transparent',
            color: '#888',
            border: '1px solid #444',
            borderRadius: 3,
            cursor: 'pointer',
            fontSize: 10,
            marginLeft: 4,
          }}
        >
          Logout
        </button>
      </div>

      {/* Tool ribbon */}
      <div style={{ display: 'flex', alignItems: 'center', height: 36, padding: '0 8px', gap: 4, overflowX: 'auto', color: '#ccc', fontSize: 12 }}>

        {activeWorkbench === 'part' && (
          <>
            <GroupLabel text="Primitives" />
            <ToolBtn label="Box" color="green" onClick={handleCreateBox} />
            <ToolBtn label="Cylinder" color="green" onClick={handleCreateCylinder} />
            <ToolBtn label="Sphere" color="green" onClick={handleCreateSphere} />

            <Sep />
            <GroupLabel text="Sketch" />
            <ToolBtn label="New Sketch" color="purple" onClick={handleNewSketch} disabled={sketchActive} title="Create a 2D sketch on a plane" />

            <Sep />
            <GroupLabel text="Features" />
            <ToolBtn label="Extrude" color="purple" onClick={handleExtrude} />
            <ToolBtn label="Revolve" color="purple" onClick={handleRevolve} />
            <ToolBtn label="Sweep" color="purple" onClick={handleSweep} />
            <ToolBtn label="Loft" color="purple" onClick={handleLoft} />

            <Sep />
            <GroupLabel text="Boolean" />
            <ToolBtn label="Union" color="orange" onClick={() => handleBoolean('union')} disabled={!has2} title="Select 2 features" />
            <ToolBtn label="Subtract" color="orange" onClick={() => handleBoolean('subtract')} disabled={!has2} title="Select 2 features" />
            <ToolBtn label="Intersect" color="orange" onClick={() => handleBoolean('intersect')} disabled={!has2} title="Select 2 features" />

            <Sep />
            <GroupLabel text="Modify" />
            <ToolBtn label="Fillet" color="teal" onClick={handleFillet} disabled={!has1} title="Select 1 feature" />
            <ToolBtn label="Chamfer" color="teal" onClick={handleChamfer} disabled={!has1} title="Select 1 feature" />
            <ToolBtn label="Offset" color="teal" onClick={handleOffset} disabled={!has1} title="Select 1 feature" />
            <ToolBtn label="Hole" color="teal" onClick={handleHole} disabled={!has1} title="Select 1 feature" />

            <Sep />
            <GroupLabel text="Pattern" />
            <ToolBtn label="Linear" color="teal" onClick={handleLinearPattern} disabled={!has1} title="Select 1 feature" />
            <ToolBtn label="Circular" color="teal" onClick={handleCircularPattern} disabled={!has1} title="Select 1 feature" />
            <ToolBtn label="Mirror" color="teal" onClick={handleMirror} disabled={!has1} title="Select 1 feature" />

            <Sep />
            <GroupLabel text="File" />
            <input ref={fileInputRef} type="file" accept=".step,.stp,.iges,.igs" onChange={handleImportStep} style={{ display: 'none' }} />
            <ToolBtn label="Import" color="blue" onClick={() => fileInputRef.current?.click()} />
            <ToolBtn label="STEP" color="blue" onClick={() => handleExport('step')} />
            <ToolBtn label="STL" color="blue" onClick={() => handleExport('stl')} />
            <ToolBtn label="DXF" color="blue" onClick={() => handleExport('dxf')} />
          </>
        )}

        {activeWorkbench === 'assembly' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Assembly workbench — coming in MUI.3</span>
        )}

        {activeWorkbench === 'drawing' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Drawing workbench — coming in MUI.4</span>
        )}

        {activeWorkbench === 'sheetmetal' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Sheet Metal workbench — coming in MUI.5</span>
        )}

        {activeWorkbench === 'weldments' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Weldments workbench — coming in MUI.6</span>
        )}

        {activeWorkbench === 'surfacing' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Surfacing workbench — coming in MUI.7</span>
        )}

        {activeWorkbench === 'cam' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>CAM workbench — coming in MUI.8</span>
        )}

        {activeWorkbench === 'electrical' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Electrical workbench — coming in MUI.9</span>
        )}

        {activeWorkbench === 'piping' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Piping workbench — coming in MUI.10</span>
        )}

        {activeWorkbench === 'simulation' && (
          <span style={{ color: '#666', fontSize: 12, padding: '0 8px' }}>Simulation workbench — coming in MUI.11</span>
        )}
      </div>
    </div>
  );
}
