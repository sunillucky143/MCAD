/**
 * Status Bar — Doc 04 Section 2.2
 * Bottom bar: solver DOF, units, coordinate display.
 */

import { useUIStore } from '../stores/uiStore';
import { useDocumentStore } from '../stores/documentStore';

export function StatusBar() {
  const { statusMessage } = useUIStore();
  const { features, activeWorkbench } = useDocumentStore();

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        height: 28,
        background: '#1a1a1a',
        borderTop: '1px solid #333',
        padding: '0 12px',
        color: '#888',
        fontSize: 11,
        gap: 16,
      }}
    >
      <span>{statusMessage}</span>
      <div style={{ flex: 1 }} />
      <span>Features: {features.length}</span>
      <span>Workbench: {activeWorkbench}</span>
      <span>Units: mm</span>
    </div>
  );
}
