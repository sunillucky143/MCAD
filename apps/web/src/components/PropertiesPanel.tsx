/**
 * Properties Panel — Doc 04 Section 2.2
 * Right panel showing selected entity properties.
 */

import { useUIStore } from '../stores/uiStore';

export function PropertiesPanel() {
  const { propertiesOpen, selectedEntityIds } = useUIStore();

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
          No selection
        </div>
      ) : (
        <div style={{ padding: '12px' }}>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 4 }}>
            Selected:
          </div>
          {selectedEntityIds.map((id) => (
            <div key={id} style={{ fontSize: 12, padding: '2px 0' }}>
              {id}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
