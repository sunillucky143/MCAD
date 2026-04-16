/**
 * SSO Service — Doc 01 §9.1, M4.1
 *
 * Manages SAML 2.0 and OIDC enterprise identity providers,
 * session lifecycle, and role mapping.
 */

import type { IModule, HealthStatus, UserRole } from '@mcp-cad/shared-types';
import type {
  SSOProvider,
  SAMLConfig,
  OIDCConfig,
  SSOSession,
  SAMLAssertion,
  OIDCTokenSet,
  OIDCUserInfo,
  SSOLoginResult,
} from './types';

let nextId = 1;
function uid(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

/** Default session duration: 8 hours. */
const DEFAULT_SESSION_HOURS = 8;

export class SSOService implements IModule {
  readonly id = 'auth-sso';
  readonly version = '0.1.0';
  readonly dependencies = ['auth-service'];

  private providers = new Map<string, SSOProvider>();
  private sessions = new Map<string, SSOSession>();
  private sessionsByUser = new Map<string, string[]>(); // userId → sessionIds
  private jwtSecret = 'dev-secret-change-in-production';
  private sessionDurationHours = DEFAULT_SESSION_HOURS;

  async initialize(config: Record<string, unknown>): Promise<void> {
    nextId = 1;
    this.providers.clear();
    this.sessions.clear();
    this.sessionsByUser.clear();
    if (config.jwtSecret) this.jwtSecret = config.jwtSecret as string;
    if (config.sessionDurationHours) this.sessionDurationHours = config.sessionDurationHours as number;
  }

  async health(): Promise<HealthStatus> {
    const activeProviders = [...this.providers.values()].filter((p) => p.status === 'active').length;
    const activeSessions = [...this.sessions.values()].filter((s) => s.active).length;
    return {
      status: 'healthy',
      message: `${activeProviders} active providers, ${activeSessions} active sessions`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.providers.clear();
    this.sessions.clear();
    this.sessionsByUser.clear();
  }

  // ── Provider Management ────────��──────────────────────────

  /**
   * Configure a SAML 2.0 identity provider.
   */
  configureSAMLProvider(
    name: string,
    samlConfig: SAMLConfig,
    opts?: { defaultRole?: UserRole; roleMapping?: Record<string, UserRole> },
  ): SSOProvider {
    if (!name) throw new Error('Provider name is required');
    if (!samlConfig.entityId) throw new Error('SAML entityId is required');
    if (!samlConfig.ssoUrl) throw new Error('SAML ssoUrl is required');
    if (!samlConfig.certificate) throw new Error('SAML certificate is required');
    if (!samlConfig.attributeMapping.email) throw new Error('SAML email attribute mapping is required');

    const id = uid('sso-prov');
    const provider: SSOProvider = {
      id,
      name,
      protocol: 'saml',
      status: 'active',
      saml: samlConfig,
      defaultRole: opts?.defaultRole ?? 'Viewer',
      roleMapping: opts?.roleMapping ?? {},
      createdAt: new Date().toISOString(),
    };
    this.providers.set(id, provider);
    return provider;
  }

  /**
   * Configure an OIDC identity provider.
   */
  configureOIDCProvider(
    name: string,
    oidcConfig: OIDCConfig,
    opts?: { defaultRole?: UserRole; roleMapping?: Record<string, UserRole> },
  ): SSOProvider {
    if (!name) throw new Error('Provider name is required');
    if (!oidcConfig.issuer) throw new Error('OIDC issuer is required');
    if (!oidcConfig.clientId) throw new Error('OIDC clientId is required');
    if (!oidcConfig.clientSecret) throw new Error('OIDC clientSecret is required');
    if (!oidcConfig.authorizationUrl) throw new Error('OIDC authorizationUrl is required');
    if (!oidcConfig.tokenUrl) throw new Error('OIDC tokenUrl is required');

    const id = uid('sso-prov');
    const provider: SSOProvider = {
      id,
      name,
      protocol: 'oidc',
      status: 'active',
      oidc: oidcConfig,
      defaultRole: opts?.defaultRole ?? 'Viewer',
      roleMapping: opts?.roleMapping ?? {},
      createdAt: new Date().toISOString(),
    };
    this.providers.set(id, provider);
    return provider;
  }

  getProvider(id: string): SSOProvider | undefined {
    return this.providers.get(id);
  }

  listProviders(): SSOProvider[] {
    return [...this.providers.values()];
  }

  /**
   * Activate or deactivate a provider.
   */
  setProviderStatus(id: string, status: 'active' | 'inactive'): SSOProvider {
    const provider = this.providers.get(id);
    if (!provider) throw new Error(`Provider not found: ${id}`);
    provider.status = status;
    return provider;
  }

  /**
   * Remove a provider (terminates all its sessions).
   */
  removeProvider(id: string): void {
    const provider = this.providers.get(id);
    if (!provider) throw new Error(`Provider not found: ${id}`);

    // Terminate all sessions for this provider
    for (const session of this.sessions.values()) {
      if (session.providerId === id) {
        session.active = false;
      }
    }
    this.providers.delete(id);
  }

  // ── SAML Authentication ─────��─────────────────────────────

  /**
   * Generate SAML AuthnRequest URL (redirect to IdP).
   */
  generateSAMLLoginUrl(providerId: string, callbackUrl: string): string {
    const provider = this.providers.get(providerId);
    if (!provider) throw new Error(`Provider not found: ${providerId}`);
    if (provider.protocol !== 'saml') throw new Error('Provider is not SAML');
    if (provider.status !== 'active') throw new Error('Provider is not active');

    // Simplified: real implementation would build SAML AuthnRequest XML
    const requestId = uid('saml-req');
    return `${provider.saml!.ssoUrl}?SAMLRequest=${encodeURIComponent(requestId)}&RelayState=${encodeURIComponent(callbackUrl)}`;
  }

  /**
   * Process SAML assertion from IdP callback.
   */
  processSAMLAssertion(providerId: string, assertion: SAMLAssertion): SSOLoginResult {
    const provider = this.providers.get(providerId);
    if (!provider) throw new Error(`Provider not found: ${providerId}`);
    if (provider.protocol !== 'saml') throw new Error('Provider is not SAML');
    if (provider.status !== 'active') throw new Error('Provider is not active');

    const mapping = provider.saml!.attributeMapping;

    // Extract user attributes
    const email = assertion.attributes[mapping.email];
    if (!email) throw new Error(`SAML assertion missing email attribute: ${mapping.email}`);
    const displayName = assertion.attributes[mapping.displayName] ?? email;

    // Resolve role from group mapping or default
    let role = provider.defaultRole;
    if (mapping.groups && assertion.attributes[mapping.groups]) {
      const groups = assertion.attributes[mapping.groups].split(',').map((g) => g.trim());
      for (const group of groups) {
        if (provider.roleMapping[group]) {
          role = provider.roleMapping[group];
          break;
        }
      }
    }
    if (mapping.role && assertion.attributes[mapping.role]) {
      const directRole = assertion.attributes[mapping.role] as UserRole;
      if (['Viewer', 'Designer', 'Engineer', 'Admin'].includes(directRole)) {
        role = directRole;
      }
    }

    // Create session
    return this.createSession(email, displayName, role, providerId, assertion.sessionIndex);
  }

  // ── OIDC Authentication ────────��──────────────────────────

  /**
   * Generate OIDC authorization URL (redirect to IdP).
   */
  generateOIDCLoginUrl(providerId: string, callbackUrl: string, state: string): string {
    const provider = this.providers.get(providerId);
    if (!provider) throw new Error(`Provider not found: ${providerId}`);
    if (provider.protocol !== 'oidc') throw new Error('Provider is not OIDC');
    if (provider.status !== 'active') throw new Error('Provider is not active');

    const config = provider.oidc!;
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: callbackUrl,
      scope: config.scopes.join(' '),
      state,
    });
    return `${config.authorizationUrl}?${params.toString()}`;
  }

  /**
   * Exchange OIDC authorization code for tokens and create session.
   * In production, this would make HTTP calls to the token and userinfo endpoints.
   * Simplified: accepts pre-fetched tokens and userinfo directly.
   */
  processOIDCCallback(
    providerId: string,
    _tokenSet: OIDCTokenSet,
    userInfo: OIDCUserInfo,
  ): SSOLoginResult {
    const provider = this.providers.get(providerId);
    if (!provider) throw new Error(`Provider not found: ${providerId}`);
    if (provider.protocol !== 'oidc') throw new Error('Provider is not OIDC');
    if (provider.status !== 'active') throw new Error('Provider is not active');

    if (!userInfo.email) throw new Error('OIDC userinfo missing email');

    // Resolve role
    let role = provider.defaultRole;
    if (userInfo.groups) {
      for (const group of userInfo.groups) {
        if (provider.roleMapping[group]) {
          role = provider.roleMapping[group];
          break;
        }
      }
    }

    return this.createSession(userInfo.email, userInfo.name, role, providerId);
  }

  // ── Session Management ─────���──────────────────────────────

  getSession(sessionId: string): SSOSession | undefined {
    return this.sessions.get(sessionId);
  }

  listActiveSessions(): SSOSession[] {
    return [...this.sessions.values()].filter((s) => s.active);
  }

  /**
   * Validate and refresh a session. Returns false if expired.
   */
  validateSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || !session.active) return false;
    if (new Date(session.expiresAt) < new Date()) {
      session.active = false;
      return false;
    }
    return true;
  }

  /**
   * Terminate a specific session (single sign-out).
   */
  terminateSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);
    session.active = false;
  }

  /**
   * Terminate all sessions for a user (forced sign-out).
   */
  terminateUserSessions(userId: string): number {
    const sessionIds = this.sessionsByUser.get(userId) ?? [];
    let count = 0;
    for (const sid of sessionIds) {
      const session = this.sessions.get(sid);
      if (session?.active) {
        session.active = false;
        count++;
      }
    }
    return count;
  }

  /**
   * Force re-authentication by terminating all sessions for a provider.
   */
  forceReauth(providerId: string): number {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.providerId === providerId && session.active) {
        session.active = false;
        count++;
      }
    }
    return count;
  }

  // ── Internal ────���─────────────────────────────────────────

  private createSession(
    email: string,
    displayName: string,
    role: UserRole,
    providerId: string,
    idpSessionIndex?: string,
  ): SSOLoginResult {
    const userId = `sso-${email.replace(/[^a-zA-Z0-9]/g, '-')}`;
    const now = new Date();
    const expires = new Date(now.getTime() + this.sessionDurationHours * 60 * 60 * 1000);

    const sessionId = uid('session');
    const session: SSOSession = {
      id: sessionId,
      userId,
      email,
      displayName,
      role,
      providerId,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      active: true,
      idpSessionIndex,
    };
    this.sessions.set(sessionId, session);

    // Track user sessions
    const existing = this.sessionsByUser.get(userId) ?? [];
    existing.push(sessionId);
    this.sessionsByUser.set(userId, existing);

    // Generate simplified JWT (real impl would use auth-service)
    const token = `sso-jwt-${sessionId}`;
    const refreshToken = `sso-refresh-${sessionId}`;

    return { session, token, refreshToken };
  }
}
