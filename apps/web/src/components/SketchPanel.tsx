/**
 * Sketch Panel — MUI.2
 * 2D sketch editor with SVG canvas, entity tools, and DOF display.
 */

import { useSketchStore } from '../stores/sketchStore';
import { useDocumentStore } from '../stores/documentStore';
import { useSceneStore } from '../stores/sceneStore';
import { useUIStore } from '../stores/uiStore';
import {
  sketchAddLine, sketchAddRectangle, sketchAddCircle,
  sketchGetDof, sketchClose, sketchExtrude, sketchRevolve,
} from '../services/mcpClient';

const CANVAS_SIZE = 600;
const SCALE = 5;
const CENTER = CANVAS_SIZE / 2;

function toSvg(coord: number): number {
  return CENTER + coord * SCALE;
}

export function SketchPanel() {
  const { sketchId, plane, entities, dof, closed, addEntity, setDof, closeSketch, exitSketch } = useSketchStore();
  const { addFeature } = useDocumentStore();
  const { addMesh } = useSceneStore();
  const { setStatus } = useUIStore();

  if (!sketchId) return null;

  const refreshDof = async () => {
    try {
      const result = await sketchGetDof(sketchId);
      setDof(result.dof);
    } catch { /* ignore */ }
  };

  const handleAddLine = async () => {
    const x1 = parseFloat(prompt('X1:', '0') || '');
    const y1 = parseFloat(prompt('Y1:', '0') || '');
    const x2 = parseFloat(prompt('X2:', '20') || '');
    const y2 = parseFloat(prompt('Y2:', '0') || '');
    if ([x1, y1, x2, y2].some(isNaN)) return;
    try {
      const result = await sketchAddLine(sketchId, x1, y1, x2, y2);
      addEntity({ id: result.entityId, type: 'line', params: { x1, y1, x2, y2 } });
      await refreshDof();
      setStatus(`Line added (${x1},${y1})→(${x2},${y2})`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleAddRectangle = async () => {
    const x = parseFloat(prompt('X (bottom-left):', '0') || '');
    const y = parseFloat(prompt('Y (bottom-left):', '0') || '');
    const w = parseFloat(prompt('Width:', '20') || '');
    const h = parseFloat(prompt('Height:', '15') || '');
    if ([x, y, w, h].some(isNaN)) return;
    try {
      const result = await sketchAddRectangle(sketchId, x, y, w, h);
      addEntity({ id: result.entityIds[0], type: 'rectangle', params: { x, y, width: w, height: h } });
      await refreshDof();
      setStatus(`Rectangle ${w}x${h} at (${x},${y})`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleAddCircle = async () => {
    const cx = parseFloat(prompt('Center X:', '0') || '');
    const cy = parseFloat(prompt('Center Y:', '0') || '');
    const r = parseFloat(prompt('Radius:', '10') || '');
    if ([cx, cy, r].some(isNaN)) return;
    try {
      const result = await sketchAddCircle(sketchId, cx, cy, r);
      addEntity({ id: result.entityId, type: 'circle', params: { cx, cy, r } });
      await refreshDof();
      setStatus(`Circle r=${r} at (${cx},${cy})`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleClose = async () => {
    try {
      await sketchClose(sketchId);
      closeSketch();
      await refreshDof();
      setStatus('Sketch closed — ready for extrude/revolve');
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExtrude = async () => {
    const depth = parseFloat(prompt('Extrude depth (mm):', '15') || '');
    if (isNaN(depth)) return;
    try {
      const { shapeHandle, mesh } = await sketchExtrude(sketchId, depth);
      const featureId = `feature-${Date.now()}`;
      addFeature({ id: featureId, type: 'Sketch Extrude', params: { plane, depth }, suppressed: false, createdBy: 'human' });
      addMesh({ id: featureId, shapeHandle, featureType: 'Sketch Extrude', mesh });
      setStatus(`Sketch extruded ${depth}mm — ${mesh.triangleCount} tris`);
      exitSketch();
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleRevolve = async () => {
    const axis = prompt('Axis (X, Y, Z):', 'Y')?.toUpperCase() || 'Y';
    const angle = parseFloat(prompt('Angle (degrees):', '360') || '');
    if (isNaN(angle)) return;
    try {
      const { shapeHandle, mesh } = await sketchRevolve(sketchId, axis, angle);
      const featureId = `feature-${Date.now()}`;
      addFeature({ id: featureId, type: 'Sketch Revolve', params: { plane, axis, angle }, suppressed: false, createdBy: 'human' });
      addMesh({ id: featureId, shapeHandle, featureType: 'Sketch Revolve', mesh });
      setStatus(`Sketch revolved ${angle}° — ${mesh.triangleCount} tris`);
      exitSketch();
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const btnStyle = (color: string) => ({
    padding: '5px 10px',
    background: color,
    color: '#fff',
    border: 'none',
    borderRadius: 3,
    cursor: 'pointer',
    fontSize: 11,
  });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#1a1a2e' }}>
      {/* Sketch toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderBottom: '1px solid #333', background: '#1e1e2e' }}>
        <span style={{ color: '#4a90d9', fontWeight: 600, fontSize: 12 }}>
          Sketch on {plane}
        </span>
        <div style={{ width: 1, height: 20, background: '#444' }} />

        {!closed && (
          <>
            <button onClick={handleAddLine} style={btnStyle('#2a6a4a')}>Line</button>
            <button onClick={handleAddRectangle} style={btnStyle('#2a6a4a')}>Rectangle</button>
            <button onClick={handleAddCircle} style={btnStyle('#2a6a4a')}>Circle</button>
            <div style={{ width: 1, height: 20, background: '#444' }} />
            <button onClick={handleClose} style={btnStyle('#6a4a2a')}>Close Sketch</button>
          </>
        )}

        {closed && (
          <>
            <button onClick={handleExtrude} style={btnStyle('#2a4a6a')}>Extrude</button>
            <button onClick={handleRevolve} style={btnStyle('#4a2a6a')}>Revolve</button>
          </>
        )}

        <div style={{ flex: 1 }} />

        {dof !== null && (
          <span style={{ fontSize: 11, color: dof === 0 ? '#8fbc8f' : '#d9b08f' }}>
            DOF: {dof} {dof === 0 ? '(fully constrained)' : ''}
          </span>
        )}

        <button onClick={exitSketch} style={btnStyle('#6a2a2a')}>Cancel</button>
      </div>

      {/* SVG canvas */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto' }}>
        <svg width={CANVAS_SIZE} height={CANVAS_SIZE} style={{ background: '#0a0a1a', border: '1px solid #333' }}>
          {/* Grid */}
          {Array.from({ length: 25 }, (_, i) => {
            const pos = i * (CANVAS_SIZE / 24);
            return (
              <g key={i}>
                <line x1={pos} y1={0} x2={pos} y2={CANVAS_SIZE} stroke="#1a1a2a" strokeWidth={1} />
                <line x1={0} y1={pos} x2={CANVAS_SIZE} y2={pos} stroke="#1a1a2a" strokeWidth={1} />
              </g>
            );
          })}

          {/* Axes */}
          <line x1={CENTER} y1={0} x2={CENTER} y2={CANVAS_SIZE} stroke="#333" strokeWidth={1} strokeDasharray="4,4" />
          <line x1={0} y1={CENTER} x2={CANVAS_SIZE} y2={CENTER} stroke="#333" strokeWidth={1} strokeDasharray="4,4" />
          <text x={CENTER + 4} y={14} fill="#666" fontSize={10}>Y</text>
          <text x={CANVAS_SIZE - 12} y={CENTER - 4} fill="#666" fontSize={10}>X</text>
          <circle cx={CENTER} cy={CENTER} r={3} fill="#4a90d9" />

          {/* Entities */}
          {entities.map((e) => {
            if (e.type === 'line') {
              return (
                <line
                  key={e.id}
                  x1={toSvg(e.params.x1)} y1={toSvg(-e.params.y1)}
                  x2={toSvg(e.params.x2)} y2={toSvg(-e.params.y2)}
                  stroke="#8fbc8f" strokeWidth={2}
                />
              );
            }
            if (e.type === 'rectangle') {
              return (
                <rect
                  key={e.id}
                  x={toSvg(e.params.x)} y={toSvg(-(e.params.y + e.params.height))}
                  width={e.params.width * SCALE} height={e.params.height * SCALE}
                  fill="none" stroke="#b08fd9" strokeWidth={2}
                />
              );
            }
            if (e.type === 'circle') {
              return (
                <circle
                  key={e.id}
                  cx={toSvg(e.params.cx)} cy={toSvg(-e.params.cy)}
                  r={e.params.r * SCALE}
                  fill="none" stroke="#d98f8f" strokeWidth={2}
                />
              );
            }
            return null;
          })}
        </svg>
      </div>

      {/* Entity list */}
      {entities.length > 0 && (
        <div style={{ padding: '6px 12px', borderTop: '1px solid #333', fontSize: 11, color: '#888', maxHeight: 80, overflow: 'auto' }}>
          {entities.map((e, i) => (
            <div key={e.id}>
              {i + 1}. {e.type} — {Object.entries(e.params).map(([k, v]) => `${k}=${v}`).join(', ')}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
