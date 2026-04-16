/**
 * SSO / Enterprise Authentication Types — Doc 01 §9.1, M4.1
 *
 * SAML 2.0 and OIDC provider configuration, sessions,
 * and identity mapping for enterprise SSO.
 */

import type { UserRole } from '@mcp-cad/shared-types';

/** SSO provider protocol. */
export type SSOProtocol = 'saml' | 'oidc';

/** SSO provider status. */
export type ProviderStatus = 'active' | 'inactive' | 'error';

/** SAML 2.0 provider configuration. */
export interface SAMLConfig {
  /** Identity Provider Entity ID. */
  entityId: string;
  /** SSO Login URL. */
  ssoUrl: string;
  /** SSO Logout URL. */
  sloUrl?: string;
  /** IdP X.509 certificate (PEM). */
  certificate: string;
  /** Attribute mapping: IdP attribute → platform field. */
  attributeMapping: SAMLAttributeMapping;
}

/** SAML attribute mapping. */
export interface SAMLAttributeMapping {
  email: string;
  displayName: string;
  role?: string;
  groups?: string;
}

/** OIDC provider configuration. */
export interface OIDCConfig {
  /** Issuer URL (e.g., https://accounts.google.com). */
  issuer: string;
  /** Client ID. */
  clientId: string;
  /** Client Secret. */
  clientSecret: string;
  /** Authorization endpoint. */
  authorizationUrl: string;
  /** Token endpoint. */
  tokenUrl: string;
  /** UserInfo endpoint. */
  userInfoUrl: string;
  /** Scopes to request. */
  scopes: string[];
}

/** An SSO provider definition. */
export interface SSOProvider {
  id: string;
  name: string;
  protocol: SSOProtocol;
  status: ProviderStatus;
  /** SAML config (set when protocol === 'saml'). */
  saml?: SAMLConfig;
  /** OIDC config (set when protocol === 'oidc'). */
  oidc?: OIDCConfig;
  /** Default role for users from this provider. */
  defaultRole: UserRole;
  /** Group-to-role mapping: IdP group name → platform role. */
  roleMapping: Record<string, UserRole>;
  createdAt: string;
}

/** SSO session. */
export interface SSOSession {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  providerId: string;
  /** Session start time. */
  createdAt: string;
  /** Session expiry time. */
  expiresAt: string;
  /** Whether session is still valid. */
  active: boolean;
  /** IdP session index (for SAML SLO). */
  idpSessionIndex?: string;
}

/** SAML assertion (parsed from IdP response). */
export interface SAMLAssertion {
  /** Subject NameID. */
  nameId: string;
  /** Session index from IdP. */
  sessionIndex?: string;
  /** Attributes from IdP. */
  attributes: Record<string, string>;
  /** Not-on-or-after timestamp. */
  notOnOrAfter?: string;
}

/** OIDC token set from authorization code exchange. */
export interface OIDCTokenSet {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  expiresIn: number;
  tokenType: string;
}

/** OIDC user info from userinfo endpoint. */
export interface OIDCUserInfo {
  sub: string;
  email: string;
  name: string;
  groups?: string[];
}

/** SSO login result. */
export interface SSOLoginResult {
  session: SSOSession;
  /** Platform JWT token. */
  token: string;
  /** Platform refresh token. */
  refreshToken: string;
}
