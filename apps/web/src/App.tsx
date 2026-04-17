/**
 * App Shell — Doc 04 Section 2.2, MSEC.2
 * SolidWorks-style layout with login gate.
 */

import { RibbonToolbar } from './components/RibbonToolbar';
import { FeatureTreePanel } from './components/FeatureTreePanel';
import { PropertiesPanel } from './components/PropertiesPanel';
import { ChatPanel } from './components/ChatPanel';
import { SketchPanel } from './components/SketchPanel';
import { LoginPage } from './components/LoginPage';
import { StatusBar } from './components/StatusBar';
import { Viewport3D } from './viewport/Viewport3D';
import { useSketchStore } from './stores/sketchStore';
import { useAuthStore } from './stores/authStore';

function App() {
  const sketchActive = useSketchStore((s) => s.active);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!isAuthenticated) {
    return <LoginPage />;
  }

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

      {/* Middle — FeatureTree | Viewport or Sketch | Properties | AI Chat */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <FeatureTreePanel />
        {sketchActive ? <SketchPanel /> : <Viewport3D />}
        <PropertiesPanel />
        <ChatPanel />
      </div>

      {/* Bottom — Status Bar */}
      <StatusBar />
    </div>
  );
}

export default App;
