import { SSOService } from '../src/SSOService';
import type { SAMLConfig, OIDCConfig, SAMLAssertion, OIDCTokenSet, OIDCUserInfo } from '../src/types';

const samlConfig: SAMLConfig = {
  entityId: 'https://idp.example.com/saml',
  ssoUrl: 'https://idp.example.com/saml/sso',
  sloUrl: 'https://idp.example.com/saml/slo',
  certificate: '-----BEGIN CERTIFICATE-----\nMIIBxTCCAW...\n-----END CERTIFICATE-----',
  attributeMapping: {
    email: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress',
    displayName: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name',
    groups: 'http://schemas.xmlsoap.org/claims/Group',
  },
};

const oidcConfig: OIDCConfig = {
  issuer: 'https://accounts.google.com',
  clientId: 'client-id-123',
  clientSecret: 'client-secret-456',
  authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
  scopes: ['openid', 'email', 'profile'],
};

describe('SSOService — M4.1', () => {
  let sso: SSOService;

  beforeEach(async () => {
    sso = new SSOService();
    await sso.initialize({});
  });

  afterEach(async () => {
    await sso.shutdown();
  });

  // --- IModule ---

  it('implements IModule', () => {
    expect(sso.id).toBe('auth-sso');
    expect(sso.version).toBe('0.1.0');
    expect(sso.dependencies).toContain('auth-service');
  });

  it('reports healthy', async () => {
    const h = await sso.health();
    expect(h.status).toBe('healthy');
    expect(h.message).toContain('0 active providers');
  });

  // --- SAML Provider ---

  it('configures a SAML provider', () => {
    const provider = sso.configureSAMLProvider('Okta', samlConfig, {
      defaultRole: 'Designer',
      roleMapping: { 'cad-admins': 'Admin', 'cad-engineers': 'Engineer' },
    });
    expect(provider.id).toBeDefined();
    expect(provider.name).toBe('Okta');
    expect(provider.protocol).toBe('saml');
    expect(provider.status).toBe('active');
    expect(provider.defaultRole).toBe('Designer');
    expect(provider.roleMapping['cad-admins']).toBe('Admin');
  });

  it('rejects SAML provider without entityId', () => {
    expect(() =>
      sso.configureSAMLProvider('Bad', { ...samlConfig, entityId: '' }),
    ).toThrow(/entityId/);
  });

  it('rejects SAML provider without email mapping', () => {
    expect(() =>
      sso.configureSAMLProvider('Bad', {
        ...samlConfig,
        attributeMapping: { ...samlConfig.attributeMapping, email: '' },
      }),
    ).toThrow(/email/);
  });

  // --- OIDC Provider ---

  it('configures an OIDC provider', () => {
    const provider = sso.configureOIDCProvider('Google', oidcConfig, {
      defaultRole: 'Viewer',
    });
    expect(provider.protocol).toBe('oidc');
    expect(provider.oidc!.issuer).toBe('https://accounts.google.com');
    expect(provider.oidc!.scopes).toContain('openid');
  });

  it('rejects OIDC provider without clientId', () => {
    expect(() =>
      sso.configureOIDCProvider('Bad', { ...oidcConfig, clientId: '' }),
    ).toThrow(/clientId/);
  });

  // --- Provider Management ---

  it('lists providers', () => {
    sso.configureSAMLProvider('Okta', samlConfig);
    sso.configureOIDCProvider('Google', oidcConfig);
    expect(sso.listProviders()).toHaveLength(2);
  });

  it('deactivates a provider', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    sso.setProviderStatus(p.id, 'inactive');
    expect(sso.getProvider(p.id)!.status).toBe('inactive');
  });

  it('removes a provider and terminates its sessions', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    const assertion: SAMLAssertion = {
      nameId: 'user@example.com',
      attributes: {
        [samlConfig.attributeMapping.email]: 'user@example.com',
        [samlConfig.attributeMapping.displayName]: 'Test User',
      },
    };
    const result = sso.processSAMLAssertion(p.id, assertion);
    expect(result.session.active).toBe(true);

    sso.removeProvider(p.id);
    expect(sso.getProvider(p.id)).toBeUndefined();
    expect(sso.getSession(result.session.id)!.active).toBe(false);
  });

  // --- SAML Login ---

  it('generates SAML login URL', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    const url = sso.generateSAMLLoginUrl(p.id, 'https://app.example.com/callback');
    expect(url).toContain(samlConfig.ssoUrl);
    expect(url).toContain('SAMLRequest');
    expect(url).toContain('RelayState');
  });

  it('rejects SAML login for inactive provider', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    sso.setProviderStatus(p.id, 'inactive');
    expect(() => sso.generateSAMLLoginUrl(p.id, 'https://app.example.com')).toThrow(/not active/);
  });

  it('processes SAML assertion and creates session', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig, {
      defaultRole: 'Designer',
    });
    const assertion: SAMLAssertion = {
      nameId: 'john@example.com',
      sessionIndex: '_session123',
      attributes: {
        [samlConfig.attributeMapping.email]: 'john@example.com',
        [samlConfig.attributeMapping.displayName]: 'John Doe',
      },
    };

    const result = sso.processSAMLAssertion(p.id, assertion);
    expect(result.session.email).toBe('john@example.com');
    expect(result.session.displayName).toBe('John Doe');
    expect(result.session.role).toBe('Designer');
    expect(result.session.active).toBe(true);
    expect(result.session.idpSessionIndex).toBe('_session123');
    expect(result.token).toBeDefined();
    expect(result.refreshToken).toBeDefined();
  });

  it('maps SAML groups to roles', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig, {
      defaultRole: 'Viewer',
      roleMapping: { 'cad-engineers': 'Engineer', 'cad-admins': 'Admin' },
    });
    const assertion: SAMLAssertion = {
      nameId: 'eng@example.com',
      attributes: {
        [samlConfig.attributeMapping.email]: 'eng@example.com',
        [samlConfig.attributeMapping.displayName]: 'Engineer',
        [samlConfig.attributeMapping.groups!]: 'cad-engineers, other-group',
      },
    };

    const result = sso.processSAMLAssertion(p.id, assertion);
    expect(result.session.role).toBe('Engineer');
  });

  it('rejects SAML assertion without email', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    const assertion: SAMLAssertion = {
      nameId: 'user',
      attributes: { someOtherAttr: 'value' },
    };
    expect(() => sso.processSAMLAssertion(p.id, assertion)).toThrow(/email/);
  });

  // --- OIDC Login ---

  it('generates OIDC login URL', () => {
    const p = sso.configureOIDCProvider('Google', oidcConfig);
    const url = sso.generateOIDCLoginUrl(p.id, 'https://app.example.com/callback', 'state123');
    expect(url).toContain(oidcConfig.authorizationUrl);
    expect(url).toContain('client_id=client-id-123');
    expect(url).toContain('state=state123');
    expect(url).toContain('response_type=code');
  });

  it('processes OIDC callback and creates session', () => {
    const p = sso.configureOIDCProvider('Google', oidcConfig, {
      defaultRole: 'Designer',
    });
    const tokenSet: OIDCTokenSet = {
      accessToken: 'access-123',
      idToken: 'id-token-456',
      refreshToken: 'refresh-789',
      expiresIn: 3600,
      tokenType: 'Bearer',
    };
    const userInfo: OIDCUserInfo = {
      sub: '12345',
      email: 'jane@example.com',
      name: 'Jane Smith',
    };

    const result = sso.processOIDCCallback(p.id, tokenSet, userInfo);
    expect(result.session.email).toBe('jane@example.com');
    expect(result.session.displayName).toBe('Jane Smith');
    expect(result.session.role).toBe('Designer');
    expect(result.session.active).toBe(true);
  });

  it('maps OIDC groups to roles', () => {
    const p = sso.configureOIDCProvider('Google', oidcConfig, {
      defaultRole: 'Viewer',
      roleMapping: { 'eng-team': 'Engineer' },
    });
    const tokenSet: OIDCTokenSet = { accessToken: 'a', idToken: 'i', expiresIn: 3600, tokenType: 'Bearer' };
    const userInfo: OIDCUserInfo = { sub: '1', email: 'u@x.com', name: 'U', groups: ['eng-team'] };

    const result = sso.processOIDCCallback(p.id, tokenSet, userInfo);
    expect(result.session.role).toBe('Engineer');
  });

  // --- Session Management ---

  it('validates active session', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    const result = sso.processSAMLAssertion(p.id, {
      nameId: 'u@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'u@x.com' },
    });
    expect(sso.validateSession(result.session.id)).toBe(true);
  });

  it('rejects invalid session', () => {
    expect(sso.validateSession('nonexistent')).toBe(false);
  });

  it('terminates a session', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    const result = sso.processSAMLAssertion(p.id, {
      nameId: 'u@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'u@x.com' },
    });
    sso.terminateSession(result.session.id);
    expect(sso.validateSession(result.session.id)).toBe(false);
    expect(sso.getSession(result.session.id)!.active).toBe(false);
  });

  it('terminates all sessions for a user', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    const r1 = sso.processSAMLAssertion(p.id, {
      nameId: 'u@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'u@x.com' },
    });
    sso.processSAMLAssertion(p.id, {
      nameId: 'u@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'u@x.com' },
    });

    const terminated = sso.terminateUserSessions(r1.session.userId);
    expect(terminated).toBe(2);
    expect(sso.listActiveSessions()).toHaveLength(0);
  });

  it('force re-auth terminates all sessions for a provider', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    sso.processSAMLAssertion(p.id, {
      nameId: 'a@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'a@x.com' },
    });
    sso.processSAMLAssertion(p.id, {
      nameId: 'b@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'b@x.com' },
    });

    const count = sso.forceReauth(p.id);
    expect(count).toBe(2);
    expect(sso.listActiveSessions()).toHaveLength(0);
  });

  it('lists active sessions', () => {
    const p = sso.configureSAMLProvider('Okta', samlConfig);
    sso.processSAMLAssertion(p.id, {
      nameId: 'a@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'a@x.com' },
    });
    sso.processSAMLAssertion(p.id, {
      nameId: 'b@x.com',
      attributes: { [samlConfig.attributeMapping.email]: 'b@x.com' },
    });
    expect(sso.listActiveSessions()).toHaveLength(2);
  });

  // --- Shutdown ---

  it('clears state on shutdown', async () => {
    sso.configureSAMLProvider('Okta', samlConfig);
    await sso.shutdown();
    expect(sso.listProviders()).toHaveLength(0);
  });
});
