/**
 * App Shell — Doc 04 Section 2.2
 * SolidWorks-style layout: Ribbon + FeatureTree + Viewport + Properties + StatusBar
 */

import { RibbonToolbar } from './components/RibbonToolbar';
import { FeatureTreePanel } from './components/FeatureTreePanel';
import { PropertiesPanel } from './components/PropertiesPanel';
import { ChatPanel } from './components/ChatPanel';
import { StatusBar } from './components/StatusBar';
import { Viewport3D } from './viewport/Viewport3D';

function App() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        overflow: 'hidden',
        background: '#1a1a1a',
      }}
    >
      {/* Top — Ribbon Toolbar */}
      <RibbonToolbar />

      {/* Middle — FeatureTree | Viewport | Properties | AI Chat */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <FeatureTreePanel />
        <Viewport3D />
        <PropertiesPanel />
        <ChatPanel />
      </div>

      {/* Bottom — Status Bar */}
      <StatusBar />
    </div>
  );
}

export default App;
