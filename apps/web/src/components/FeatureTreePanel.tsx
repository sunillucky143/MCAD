/**
 * Feature Tree Panel — Doc 04 Section 2.2
 * Left panel showing parametric history DAG with selection support.
 */

import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

export function FeatureTreePanel() {
  const { features } = useDocumentStore();
  const { featureTreeOpen, selectedEntityIds, setSelection } = useUIStore();

  if (!featureTreeOpen) return null;

  const handleClick = (id: string, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      const next = selectedEntityIds.includes(id)
        ? selectedEntityIds.filter((s) => s !== id)
        : [...selectedEntityIds, id];
      setSelection(next);
    } else {
      setSelection(selectedEntityIds.length === 1 && selectedEntityIds[0] === id ? [] : [id]);
    }
  };

  return (
    <div
      style={{
        width: 240,
        background: '#1e1e1e',
        borderRight: '1px solid #333',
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
        Feature Tree
      </div>

      {features.length === 0 ? (
        <div style={{ padding: '12px', color: '#666', fontSize: 12 }}>
          No features yet
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {features.map((f, i) => {
            const selected = selectedEntityIds.includes(f.id);
            return (
              <li
                key={f.id}
                onClick={(e) => handleClick(f.id, e)}
                style={{
                  padding: '6px 12px',
                  borderBottom: '1px solid #2a2a2a',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  opacity: f.suppressed ? 0.4 : 1,
                  cursor: 'pointer',
                  background: selected ? '#2d4a6e' : 'transparent',
                  borderLeft: selected ? '3px solid #4a90d9' : '3px solid transparent',
                }}
              >
                <span style={{ color: '#4a90d9', fontSize: 11, width: 20 }}>
                  {i + 1}
                </span>
                <span>{f.type}</span>
                {f.createdBy === 'ai' && (
                  <span
                    style={{
                      fontSize: 10,
                      background: '#2d5a8e',
                      padding: '1px 4px',
                      borderRadius: 2,
                      marginLeft: 'auto',
                    }}
                  >
                    AI
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {selectedEntityIds.length > 0 && (
        <div style={{ padding: '8px 12px', fontSize: 11, color: '#888', borderTop: '1px solid #333' }}>
          {selectedEntityIds.length} selected (Ctrl+click for multi)
        </div>
      )}
    </div>
  );
}
