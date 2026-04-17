/**
 * Login Page — MSEC.2.3
 * Simple login form for JWT authentication.
 */

import { useState } from 'react';
import { useAuthStore } from '../stores/authStore';

export function LoginPage() {
  const [email, setEmail] = useState('engineer@mcad.dev');
  const [password, setPassword] = useState('engineer123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const login = useAuthStore((s) => s.login);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
    setLoading(false);
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', width: '100vw', background: '#0a0a1a',
    }}>
      <form onSubmit={handleSubmit} style={{
        background: '#1e1e2e', padding: 32, borderRadius: 8,
        border: '1px solid #333', width: 360,
      }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <span style={{ fontSize: 24, fontWeight: 700, color: '#4a90d9' }}>MCP-CAD</span>
          <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>Sign in to continue</div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: 12, color: '#888', marginBottom: 4 }}>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              width: '100%', padding: '8px 12px', background: '#0a0a1a',
              border: '1px solid #333', borderRadius: 4, color: '#ccc', fontSize: 14,
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 12, color: '#888', marginBottom: 4 }}>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              width: '100%', padding: '8px 12px', background: '#0a0a1a',
              border: '1px solid #333', borderRadius: 4, color: '#ccc', fontSize: 14,
              boxSizing: 'border-box',
            }}
          />
        </div>

        {error && (
          <div style={{ color: '#d98f8f', fontSize: 12, marginBottom: 12, textAlign: 'center' }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            width: '100%', padding: '10px 0', background: '#2d5a8e',
            color: '#fff', border: 'none', borderRadius: 4,
            cursor: loading ? 'wait' : 'pointer', fontSize: 14, fontWeight: 600,
          }}
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>

        <div style={{ marginTop: 16, fontSize: 11, color: '#666', textAlign: 'center' }}>
          Dev accounts: admin@mcad.dev / admin123, engineer@mcad.dev / engineer123
        </div>
      </form>
    </div>
  );
}
