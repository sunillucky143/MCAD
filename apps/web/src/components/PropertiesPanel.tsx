/**
 * Properties Panel — Doc 04 Section 2.2
 * Right panel showing selected entity properties, mass properties, and bounding box.
 */

import { useEffect, useState } from 'react';
import { useUIStore } from '../stores/uiStore';
import { useSceneStore } from '../stores/sceneStore';
import { useDocumentStore } from '../stores/documentStore';
import { getMassProperties, getBoundingBox } from '../services/mcpClient';
import type { MassProperties, BoundingBox } from '../services/mcpClient';

function ShapePropertiesLoader({ shapeHandle }: { shapeHandle: string }) {
  const [data, setData] = useState<{ massProps: MassProperties | null; bbox: BoundingBox | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getMassProperties(shapeHandle).catch(() => null),
      getBoundingBox(shapeHandle).catch(() => null),
    ]).then(([mp, bb]) => {
      if (!cancelled) setData({ massProps: mp, bbox: bb });
    });
    return () => { cancelled = true; };
  }, [shapeHandle]);

  if (!data) return <div style={{ padding: '8px 0', color: '#888', fontSize: 11 }}>Loading...</div>;

  const fmt = (n: number) => n.toFixed(2);

  return (
    <>
      {data.massProps && (
        <Section title="Mass Properties">
          <Row label="Volume" value={`${fmt(data.massProps.volume)} mm\u00b3`} />
          <Row label="Surface area" value={`${fmt(data.massProps.surfaceArea)} mm\u00b2`} />
          <Row label="CoG X" value={fmt(data.massProps.centerOfGravity.x)} />
          <Row label="CoG Y" value={fmt(data.massProps.centerOfGravity.y)} />
          <Row label="CoG Z" value={fmt(data.massProps.centerOfGravity.z)} />
        </Section>
      )}
      {data.bbox && (
        <Section title="Bounding Box">
          <Row label="Min X" value={fmt(data.bbox.min.x)} />
          <Row label="Min Y" value={fmt(data.bbox.min.y)} />
          <Row label="Min Z" value={fmt(data.bbox.min.z)} />
          <Row label="Max X" value={fmt(data.bbox.max.x)} />
          <Row label="Max Y" value={fmt(data.bbox.max.y)} />
          <Row label="Max Z" value={fmt(data.bbox.max.z)} />
        </Section>
      )}
    </>
  );
}

export function PropertiesPanel() {
  const { propertiesOpen, selectedEntityIds } = useUIStore();
  const { meshes } = useSceneStore();
  const { features } = useDocumentStore();

  const selectedFeature = selectedEntityIds.length === 1
    ? features.find((f) => f.id === selectedEntityIds[0])
    : null;
  const selectedMesh = selectedEntityIds.length === 1
    ? meshes.find((m) => m.id === selectedEntityIds[0])
    : null;

  if (!propertiesOpen) return null;

  return (
    <div
      style={{
        width: 260,
        background: '#1e1e1e',
        borderLeft: '1px solid #333',
        overflow: 'auto',
        color: '#ccc',
        fontSize: 13,
      }}
    >
      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid #333',
          fontWeight: 600,
          fontSize: 12,
          color: '#888',
          textTransform: 'uppercase',
        }}
      >
        Properties
      </div>

      {selectedEntityIds.length === 0 ? (
        <div style={{ padding: '12px', color: '#666', fontSize: 12 }}>
          Select a feature to view properties
        </div>
      ) : selectedEntityIds.length > 1 ? (
        <div style={{ padding: '12px', color: '#888', fontSize: 12 }}>
          {selectedEntityIds.length} features selected
        </div>
      ) : (
        <div style={{ padding: '12px' }}>
          {selectedFeature && (
            <Section title="Feature">
              <Row label="Type" value={selectedFeature.type} />
              <Row label="ID" value={selectedFeature.id.slice(0, 16)} />
              <Row label="Created by" value={selectedFeature.createdBy} />
              {Object.entries(selectedFeature.params).map(([k, v]) => (
                <Row key={k} label={k} value={String(v)} />
              ))}
            </Section>
          )}

          {selectedMesh && (
            <>
              <Section title="Mesh">
                <Row label="Triangles" value={String(selectedMesh.mesh.triangleCount)} />
                <Row label="Vertices" value={String(selectedMesh.mesh.vertexCount)} />
              </Section>
              <ShapePropertiesLoader key={selectedMesh.shapeHandle} shapeHandle={selectedMesh.shapeHandle} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, color: '#4a90d9', fontWeight: 600, marginBottom: 4, textTransform: 'uppercase' }}>
        {title}
      </div>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', fontSize: 12 }}>
      <span style={{ color: '#888' }}>{label}</span>
      <span>{value}</span>
    </div>
  );
}
