/**
 * Auth Store — MSEC.2
 * Manages JWT tokens and auth state for the web frontend.
 */

import { create } from 'zustand';

const MCP_BASE = 'http://127.0.0.1:3001';

interface AuthState {
  token: string | null;
  email: string | null;
  role: string | null;
  csrfToken: string | null;
  isAuthenticated: boolean;

  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  fetchCsrfToken: () => Promise<string>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  email: null,
  role: null,
  csrfToken: null,
  isAuthenticated: false,

  login: async (email: string, password: string) => {
    const res = await fetch(`${MCP_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Login failed' }));
      throw new Error((err as { error?: string }).error || 'Login failed');
    }
    const data = await res.json();
    const payload = JSON.parse(atob(data.token.split('.')[1]));
    set({
      token: data.token,
      email: payload.email,
      role: payload.role,
      isAuthenticated: true,
    });
    await get().fetchCsrfToken();
  },

  logout: () => set({ token: null, email: null, role: null, csrfToken: null, isAuthenticated: false }),

  fetchCsrfToken: async () => {
    const res = await fetch(`${MCP_BASE}/api/auth/csrf`);
    if (!res.ok) return '';
    const data = await res.json();
    set({ csrfToken: data.csrfToken });
    return data.csrfToken as string;
  },
}));
