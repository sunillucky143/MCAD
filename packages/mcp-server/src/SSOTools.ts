/**
 * SSO Tool Registration — Doc 01 §9.1, M4.1.5
 *
 * MCP tools for SSO: configure providers, login, session management.
 */

import type { MCPToolDefinition } from '@mcp-cad/shared-types';
import { SSOService } from '@mcp-cad/auth-sso';
import type { SAMLConfig, SAMLAttributeMapping, OIDCConfig, SAMLAssertion, OIDCTokenSet, OIDCUserInfo } from '@mcp-cad/auth-sso';
import type { UserRole } from '@mcp-cad/shared-types';

const sso = new SSOService();
sso.initialize({});

export function createSSOTools(): MCPToolDefinition[] {
  return [
    {
      name: 'sso.configure_saml',
      description: 'Configure a SAML 2.0 identity provider for enterprise SSO',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Provider display name (e.g. "Okta", "Azure AD")' },
          entityId: { type: 'string', description: 'IdP Entity ID' },
          ssoUrl: { type: 'string', description: 'IdP SSO Login URL' },
          sloUrl: { type: 'string', description: 'IdP SLO URL (optional)' },
          certificate: { type: 'string', description: 'IdP X.509 certificate (PEM)' },
          emailAttr: { type: 'string', description: 'SAML attribute for email' },
          displayNameAttr: { type: 'string', description: 'SAML attribute for display name' },
          groupsAttr: { type: 'string', description: 'SAML attribute for groups (optional)' },
          defaultRole: { type: 'string', enum: ['Viewer', 'Designer', 'Engineer', 'Admin'], description: 'Default role' },
          roleMapping: { type: 'object', description: 'Group name → role mapping' },
        },
        required: ['name', 'entityId', 'ssoUrl', 'certificate', 'emailAttr', 'displayNameAttr'],
      },
      requiresDKD: false,
      requiredRole: ['Admin'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        const mapping: SAMLAttributeMapping = {
          email: input.emailAttr as string,
          displayName: input.displayNameAttr as string,
          groups: input.groupsAttr as string | undefined,
        };
        const config: SAMLConfig = {
          entityId: input.entityId as string,
          ssoUrl: input.ssoUrl as string,
          sloUrl: input.sloUrl as string | undefined,
          certificate: input.certificate as string,
          attributeMapping: mapping,
        };
        return sso.configureSAMLProvider(input.name as string, config, {
          defaultRole: (input.defaultRole as UserRole) ?? 'Viewer',
          roleMapping: (input.roleMapping as Record<string, UserRole>) ?? {},
        });
      },
    },
    {
      name: 'sso.configure_oidc',
      description: 'Configure an OIDC identity provider for enterprise SSO',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Provider display name' },
          issuer: { type: 'string', description: 'OIDC issuer URL' },
          clientId: { type: 'string', description: 'Client ID' },
          clientSecret: { type: 'string', description: 'Client Secret' },
          authorizationUrl: { type: 'string', description: 'Authorization endpoint URL' },
          tokenUrl: { type: 'string', description: 'Token endpoint URL' },
          userInfoUrl: { type: 'string', description: 'UserInfo endpoint URL' },
          scopes: { type: 'array', items: { type: 'string' }, description: 'Scopes to request' },
          defaultRole: { type: 'string', enum: ['Viewer', 'Designer', 'Engineer', 'Admin'] },
          roleMapping: { type: 'object', description: 'Group name → role mapping' },
        },
        required: ['name', 'issuer', 'clientId', 'clientSecret', 'authorizationUrl', 'tokenUrl'],
      },
      requiresDKD: false,
      requiredRole: ['Admin'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        const config: OIDCConfig = {
          issuer: input.issuer as string,
          clientId: input.clientId as string,
          clientSecret: input.clientSecret as string,
          authorizationUrl: input.authorizationUrl as string,
          tokenUrl: input.tokenUrl as string,
          userInfoUrl: (input.userInfoUrl as string) ?? '',
          scopes: (input.scopes as string[]) ?? ['openid', 'email', 'profile'],
        };
        return sso.configureOIDCProvider(input.name as string, config, {
          defaultRole: (input.defaultRole as UserRole) ?? 'Viewer',
          roleMapping: (input.roleMapping as Record<string, UserRole>) ?? {},
        });
      },
    },
    {
      name: 'sso.login',
      description: 'Generate SSO login URL for a provider',
      inputSchema: {
        type: 'object',
        properties: {
          providerId: { type: 'string', description: 'SSO provider ID' },
          callbackUrl: { type: 'string', description: 'Callback URL after authentication' },
          state: { type: 'string', description: 'OIDC state parameter (for OIDC providers)' },
        },
        required: ['providerId', 'callbackUrl'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        const provider = sso.getProvider(input.providerId as string);
        if (!provider) throw new Error(`Provider not found: ${input.providerId}`);
        if (provider.protocol === 'saml') {
          return { loginUrl: sso.generateSAMLLoginUrl(input.providerId as string, input.callbackUrl as string) };
        }
        return { loginUrl: sso.generateOIDCLoginUrl(input.providerId as string, input.callbackUrl as string, (input.state as string) ?? '') };
      },
    },
    {
      name: 'sso.process_saml',
      description: 'Process a SAML assertion callback and create a session',
      inputSchema: {
        type: 'object',
        properties: {
          providerId: { type: 'string', description: 'SSO provider ID' },
          nameId: { type: 'string', description: 'SAML NameID' },
          sessionIndex: { type: 'string', description: 'IdP session index' },
          attributes: { type: 'object', description: 'SAML attributes from assertion' },
        },
        required: ['providerId', 'nameId', 'attributes'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        const assertion: SAMLAssertion = {
          nameId: input.nameId as string,
          sessionIndex: input.sessionIndex as string | undefined,
          attributes: input.attributes as Record<string, string>,
        };
        return sso.processSAMLAssertion(input.providerId as string, assertion);
      },
    },
    {
      name: 'sso.process_oidc',
      description: 'Process an OIDC authorization code callback and create a session',
      inputSchema: {
        type: 'object',
        properties: {
          providerId: { type: 'string', description: 'SSO provider ID' },
          accessToken: { type: 'string', description: 'OIDC access token' },
          idToken: { type: 'string', description: 'OIDC ID token' },
          expiresIn: { type: 'number', description: 'Token expiry in seconds' },
          email: { type: 'string', description: 'User email from userinfo' },
          name: { type: 'string', description: 'User display name from userinfo' },
          groups: { type: 'array', items: { type: 'string' }, description: 'User groups' },
        },
        required: ['providerId', 'accessToken', 'idToken', 'email', 'name'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        const tokenSet: OIDCTokenSet = {
          accessToken: input.accessToken as string,
          idToken: input.idToken as string,
          expiresIn: (input.expiresIn as number) ?? 3600,
          tokenType: 'Bearer',
        };
        const userInfo: OIDCUserInfo = {
          sub: input.email as string,
          email: input.email as string,
          name: input.name as string,
          groups: input.groups as string[] | undefined,
        };
        return sso.processOIDCCallback(input.providerId as string, tokenSet, userInfo);
      },
    },
    {
      name: 'sso.status',
      description: 'Get SSO session status or validate a session',
      inputSchema: {
        type: 'object',
        properties: {
          sessionId: { type: 'string', description: 'Session ID to validate' },
        },
        required: ['sessionId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        const valid = sso.validateSession(input.sessionId as string);
        const session = sso.getSession(input.sessionId as string);
        return { valid, session: session ?? null };
      },
    },
    {
      name: 'sso.logout',
      description: 'Terminate an SSO session (single sign-out)',
      inputSchema: {
        type: 'object',
        properties: {
          sessionId: { type: 'string', description: 'Session ID to terminate' },
        },
        required: ['sessionId'],
      },
      requiresDKD: false,
      requiredRole: ['Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async (input) => {
        sso.terminateSession(input.sessionId as string);
        return { terminated: true };
      },
    },
    {
      name: 'sso.providers',
      description: 'List all configured SSO identity providers',
      inputSchema: {
        type: 'object',
        properties: {},
        required: [],
      },
      requiresDKD: false,
      requiredRole: ['Admin'],
      moduleId: 'auth-sso',
      version: '0.1.0',
      handler: async () => {
        return sso.listProviders().map((p) => ({
          id: p.id,
          name: p.name,
          protocol: p.protocol,
          status: p.status,
          defaultRole: p.defaultRole,
        }));
      },
    },
  ];
}
