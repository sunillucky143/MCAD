import { AuthService, UserRecord } from '../src/AuthService';

const testUser: UserRecord = {
  id: 'u1',
  email: 'eng@mcp-cad.io',
  displayName: 'Test Engineer',
  role: 'Engineer',
  passwordHash: 'hashed-password-123',
};

describe('AuthService', () => {
  let auth: AuthService;

  beforeEach(async () => {
    auth = new AuthService();
    await auth.initialize({ jwtSecret: 'test-secret', jwtExpiry: 3600 });
    auth.addUser(testUser);
  });

  // M0.7.2 — JWT generation/validation
  describe('JWT', () => {
    it('should generate a valid token', () => {
      const token = auth.generateToken(testUser);
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });

    it('should validate a valid token', () => {
      const token = auth.generateToken(testUser);
      const payload = auth.validateToken(token);
      expect(payload.userId).toBe('u1');
      expect(payload.email).toBe('eng@mcp-cad.io');
      expect(payload.role).toBe('Engineer');
    });

    it('should reject an invalid token', () => {
      expect(() => auth.validateToken('not.a.token')).toThrow('Invalid token');
    });

    it('should reject a tampered token', () => {
      const token = auth.generateToken(testUser);
      const tampered = token.slice(0, -5) + 'XXXXX';
      expect(() => auth.validateToken(tampered)).toThrow('Invalid token');
    });

    it('should generate a refresh token', () => {
      const token = auth.generateRefreshToken(testUser);
      expect(typeof token).toBe('string');
    });
  });

  // M0.7.3 — Login
  describe('login', () => {
    it('should return tokens on valid credentials', () => {
      const result = auth.login('eng@mcp-cad.io', 'hashed-password-123');
      expect(result.token).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('should throw on invalid email', () => {
      expect(() => auth.login('wrong@email.com', 'hashed-password-123')).toThrow(
        'Invalid credentials',
      );
    });

    it('should throw on wrong password', () => {
      expect(() => auth.login('eng@mcp-cad.io', 'wrong-password')).toThrow(
        'Invalid credentials',
      );
    });
  });

  // M0.7.4 — RBAC
  describe('RBAC', () => {
    it('should give Designer write permission', () => {
      expect(auth.hasPermission('Designer', 'write')).toBe(true);
    });

    it('should deny Viewer write permission', () => {
      expect(auth.hasPermission('Viewer', 'write')).toBe(false);
    });

    it('should give Engineer simulate permission', () => {
      expect(auth.hasPermission('Engineer', 'simulate')).toBe(true);
    });

    it('should deny Designer simulate permission', () => {
      expect(auth.hasPermission('Designer', 'simulate')).toBe(false);
    });

    it('should give Admin all permissions', () => {
      const perms = auth.getPermissions('Admin');
      expect(perms).toContain('admin');
      expect(perms).toContain('simulate');
      expect(perms).toContain('pdm');
    });

    it('should give AIAgent write but not admin', () => {
      expect(auth.hasPermission('AIAgent', 'write')).toBe(true);
      expect(auth.hasPermission('AIAgent', 'admin')).toBe(false);
    });
  });
});
