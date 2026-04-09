/**
 * Ribbon Toolbar — Doc 04 Section 2.2
 * Top toolbar with workbench tabs and feature creation tools.
 */

import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';
import { useSceneStore } from '../stores/sceneStore';
import {
  createBoxMesh, createCylinderMesh, createSphereMesh,
  extrudeRectangleMesh, revolveRectangleMesh, sweepMesh, loftMesh,
  importStepFile, getExportUrl,
} from '../services/mcpClient';
import { useRef } from 'react';

const WORKBENCHES = [
  { id: 'part', label: 'Part' },
  { id: 'assembly', label: 'Assembly' },
  { id: 'drawing', label: 'Drawing' },
];

const toolButtonStyle = {
  padding: '6px 12px',
  background: '#2a4a2a',
  color: '#8fbc8f',
  border: '1px solid #3a6a3a',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: 12,
};

export function RibbonToolbar() {
  const { documentName, activeWorkbench, setActiveWorkbench, isDirty, addFeature } =
    useDocumentStore();
  const { toggleAIPanel, setStatus } = useUIStore();
  const { addMesh, meshes } = useSceneStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCreateBox = async () => {
    setStatus('Creating box...');
    try {
      const { shapeHandle, mesh } = await createBoxMesh(20, 20, 20);
      const featureId = `feature-${Date.now()}`;
      addFeature({
        id: featureId,
        type: 'Box',
        params: { width: 20, height: 20, depth: 20 },
        suppressed: false,
        createdBy: 'human',
      });
      addMesh({
        id: featureId,
        shapeHandle,
        featureType: 'Box',
        mesh,
      });
      setStatus(`Box created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCreateCylinder = async () => {
    setStatus('Creating cylinder...');
    try {
      const { shapeHandle, mesh } = await createCylinderMesh(10, 30);
      const featureId = `feature-${Date.now()}`;
      addFeature({
        id: featureId,
        type: 'Cylinder',
        params: { radius: 10, height: 30 },
        suppressed: false,
        createdBy: 'human',
      });
      addMesh({
        id: featureId,
        shapeHandle,
        featureType: 'Cylinder',
        mesh,
      });
      setStatus(`Cylinder created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCreateSphere = async () => {
    setStatus('Creating sphere...');
    try {
      const { shapeHandle, mesh } = await createSphereMesh(15);
      const featureId = `feature-${Date.now()}`;
      addFeature({
        id: featureId,
        type: 'Sphere',
        params: { radius: 15 },
        suppressed: false,
        createdBy: 'human',
      });
      addMesh({
        id: featureId,
        shapeHandle,
        featureType: 'Sphere',
        mesh,
      });
      setStatus(`Sphere created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExtrude = async () => {
    setStatus('Drawing rectangle + extruding...');
    try {
      const { shapeHandle, mesh } = await extrudeRectangleMesh(0, 0, 30, 20, 15);
      const featureId = `feature-${Date.now()}`;
      addFeature({
        id: featureId,
        type: 'Extrude',
        params: { width: 30, height: 20, depth: 15 },
        suppressed: false,
        createdBy: 'human',
      });
      addMesh({
        id: featureId,
        shapeHandle,
        featureType: 'Extrude',
        mesh,
      });
      setStatus(`Extrude created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleRevolve = async () => {
    setStatus('Revolving sketch...');
    try {
      const { shapeHandle, mesh } = await revolveRectangleMesh(10, 0, 5, 3, 'Y', 360);
      const featureId = `feature-${Date.now()}`;
      addFeature({ id: featureId, type: 'Revolve', params: { axis: 'Y', angle: 360 }, suppressed: false, createdBy: 'human' });
      addMesh({ id: featureId, shapeHandle, featureType: 'Revolve', mesh });
      setStatus(`Revolve created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleSweep = async () => {
    setStatus('Sweeping pipe...');
    try {
      const { shapeHandle, mesh } = await sweepMesh(5, 0, 0, 0, 0, 0, 50);
      const featureId = `feature-${Date.now()}`;
      addFeature({ id: featureId, type: 'Sweep', params: { radius: 5, length: 50 }, suppressed: false, createdBy: 'human' });
      addMesh({ id: featureId, shapeHandle, featureType: 'Sweep', mesh });
      setStatus(`Sweep created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleLoft = async () => {
    setStatus('Lofting profiles...');
    try {
      const { shapeHandle, mesh } = await loftMesh([
        { cx: 0, cy: 0, cz: 0, radius: 15, normalX: 0, normalY: 0, normalZ: 1 },
        { cx: 0, cy: 0, cz: 40, radius: 8, normalX: 0, normalY: 0, normalZ: 1 },
      ]);
      const featureId = `feature-${Date.now()}`;
      addFeature({ id: featureId, type: 'Loft', params: { profiles: 2 }, suppressed: false, createdBy: 'human' });
      addMesh({ id: featureId, shapeHandle, featureType: 'Loft', mesh });
      setStatus(`Loft created — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleImportStep = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus(`Importing ${file.name}...`);
    try {
      const { shapeHandle, mesh } = await importStepFile(file);
      const featureId = `feature-${Date.now()}`;
      addFeature({ id: featureId, type: 'Import', params: { file: file.name }, suppressed: false, createdBy: 'human' });
      addMesh({ id: featureId, shapeHandle, featureType: 'Import', mesh });
      setStatus(`Imported ${file.name} — ${mesh.triangleCount} triangles`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleExport = (format: 'step' | 'stl' | 'dxf') => {
    const lastMesh = meshes[meshes.length - 1];
    if (!lastMesh) {
      setStatus('No shape to export');
      return;
    }
    const url = getExportUrl(lastMesh.shapeHandle, format);
    window.open(url, '_blank');
    setStatus(`Exporting ${format.toUpperCase()}...`);
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        height: 48,
        background: '#1e1e1e',
        borderBottom: '1px solid #333',
        padding: '0 12px',
        gap: 8,
        color: '#ccc',
        fontSize: 13,
      }}
    >
      <span style={{ fontWeight: 600, color: '#4a90d9', marginRight: 16 }}>
        MCP-CAD
      </span>

      {WORKBENCHES.map((wb) => (
        <button
          key={wb.id}
          onClick={() => setActiveWorkbench(wb.id)}
          style={{
            padding: '6px 14px',
            background:
              activeWorkbench === wb.id ? '#333' : 'transparent',
            color: activeWorkbench === wb.id ? '#fff' : '#999',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 13,
          }}
        >
          {wb.label}
        </button>
      ))}

      {/* Geometry tools separator */}
      <div style={{ width: 1, height: 24, background: '#444', margin: '0 8px' }} />

      {activeWorkbench === 'part' && (
        <>
          <button onClick={handleCreateBox} style={toolButtonStyle}>
            Box
          </button>
          <button onClick={handleCreateCylinder} style={toolButtonStyle}>
            Cylinder
          </button>
          <button onClick={handleCreateSphere} style={toolButtonStyle}>
            Sphere
          </button>

          {/* Feature tools separator */}
          <div style={{ width: 1, height: 24, background: '#444', margin: '0 4px' }} />

          <button onClick={handleExtrude} style={{
            ...toolButtonStyle,
            background: '#3a2a4a',
            color: '#b08fd9',
            border: '1px solid #5a3a6a',
          }}>
            Extrude
          </button>
          <button onClick={handleRevolve} style={{
            ...toolButtonStyle,
            background: '#3a2a4a',
            color: '#b08fd9',
            border: '1px solid #5a3a6a',
          }}>
            Revolve
          </button>
          <button onClick={handleSweep} style={{
            ...toolButtonStyle,
            background: '#3a2a4a',
            color: '#b08fd9',
            border: '1px solid #5a3a6a',
          }}>
            Sweep
          </button>
          <button onClick={handleLoft} style={{
            ...toolButtonStyle,
            background: '#3a2a4a',
            color: '#b08fd9',
            border: '1px solid #5a3a6a',
          }}>
            Loft
          </button>

          {/* Import/Export separator */}
          <div style={{ width: 1, height: 24, background: '#444', margin: '0 4px' }} />

          <input
            ref={fileInputRef}
            type="file"
            accept=".step,.stp,.iges,.igs"
            onChange={handleImportStep}
            style={{ display: 'none' }}
          />
          <button onClick={() => fileInputRef.current?.click()} style={{
            ...toolButtonStyle,
            background: '#2a3a4a',
            color: '#8fb8d9',
            border: '1px solid #3a5a6a',
          }}>
            Import
          </button>
          <button onClick={() => handleExport('step')} style={{
            ...toolButtonStyle,
            background: '#2a3a4a',
            color: '#8fb8d9',
            border: '1px solid #3a5a6a',
          }}>
            STEP
          </button>
          <button onClick={() => handleExport('stl')} style={{
            ...toolButtonStyle,
            background: '#2a3a4a',
            color: '#8fb8d9',
            border: '1px solid #3a5a6a',
          }}>
            STL
          </button>
        </>
      )}

      <div style={{ flex: 1 }} />

      <span style={{ color: '#888', fontSize: 12 }}>
        {documentName}
        {isDirty ? ' *' : ''}
      </span>

      <button
        onClick={toggleAIPanel}
        style={{
          padding: '6px 14px',
          background: '#2d5a8e',
          color: '#fff',
          border: 'none',
          borderRadius: 4,
          cursor: 'pointer',
          fontSize: 12,
          marginLeft: 8,
        }}
      >
        AI Assistant
      </button>
    </div>
  );
}
