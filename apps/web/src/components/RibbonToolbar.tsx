/**
 * Ribbon Toolbar — Doc 04 Section 2.2
 * Top toolbar with workbench tabs and feature tools.
 */

import { useDocumentStore } from '../stores/documentStore';
import { useUIStore } from '../stores/uiStore';

const WORKBENCHES = [
  { id: 'part', label: 'Part' },
  { id: 'assembly', label: 'Assembly' },
  { id: 'drawing', label: 'Drawing' },
];

export function RibbonToolbar() {
  const { documentName, activeWorkbench, setActiveWorkbench, isDirty } =
    useDocumentStore();
  const { toggleAIPanel } = useUIStore();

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
