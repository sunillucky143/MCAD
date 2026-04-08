/**
 * Auth Service — Doc 01 Section 9.1
 *
 * JWT token generation/validation and RBAC role management.
 */

import jwt from 'jsonwebtoken';
import {
  IModule,
  ModuleConfig,
  HealthStatus,
  UserRole,
} from '@mcp-cad/shared-types';

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

// Role permissions — Doc 01 Section 9.1
const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  Viewer: ['read'],
  Designer: ['read', 'write', 'sketch', 'feature', 'export'],
  Engineer: ['read', 'write', 'sketch', 'feature', 'export', 'simulate', 'pdm'],
  Admin: ['read', 'write', 'sketch', 'feature', 'export', 'simulate', 'pdm', 'admin'],
  AIAgent: ['read', 'write', 'sketch', 'feature', 'export', 'simulate'],
};

export class AuthService implements IModule {
  readonly id = 'auth-service';
  readonly version = '0.1.0';
  readonly dependencies: string[] = [];

  private jwtSecret = 'dev-secret-change-in-production';
  private jwtExpiry: number = 900; // 15 minutes in seconds
  private refreshExpiry: number = 604800; // 7 days in seconds
  private users: Map<string, UserRecord> = new Map();

  async initialize(config: ModuleConfig): Promise<void> {
    if (config.jwtSecret) this.jwtSecret = config.jwtSecret as string;
    if (config.jwtExpiry) this.jwtExpiry = config.jwtExpiry as number;
  }

  async health(): Promise<HealthStatus> {
    return { status: 'healthy', timestamp: new Date().toISOString() };
  }

  async shutdown(): Promise<void> {
    this.users.clear();
  }

  // --- User Management ---

  addUser(user: UserRecord): void {
    this.users.set(user.id, user);
  }

  getUser(id: string): UserRecord | undefined {
    return this.users.get(id);
  }

  getUserByEmail(email: string): UserRecord | undefined {
    return Array.from(this.users.values()).find((u) => u.email === email);
  }

  // --- JWT ---

  generateToken(user: UserRecord): string {
    const payload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };
    return jwt.sign(payload, this.jwtSecret, { expiresIn: this.jwtExpiry });
  }

  generateRefreshToken(user: UserRecord): string {
    return jwt.sign(
      { userId: user.id, type: 'refresh' },
      this.jwtSecret,
      { expiresIn: this.refreshExpiry },
    );
  }

  validateToken(token: string): TokenPayload {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as TokenPayload;
      return decoded;
    } catch (err) {
      throw new Error(`Invalid token: ${(err as Error).message}`);
    }
  }

  // --- RBAC ---

  hasPermission(role: UserRole, permission: string): boolean {
    const perms = ROLE_PERMISSIONS[role];
    return perms?.includes(permission) ?? false;
  }

  getPermissions(role: UserRole): string[] {
    return ROLE_PERMISSIONS[role] ?? [];
  }

  // --- Login ---

  login(email: string, passwordHash: string): { token: string; refreshToken: string } {
    const user = this.getUserByEmail(email);
    if (!user || user.passwordHash !== passwordHash) {
      throw new Error('Invalid credentials');
    }
    return {
      token: this.generateToken(user),
      refreshToken: this.generateRefreshToken(user),
    };
  }
}
