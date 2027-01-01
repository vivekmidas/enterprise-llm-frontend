import type { McpOAuthPreset, McpOAuthPresetSummary } from '@/lib/types/studio';

/**
 * Fallback preset URLs mirroring backend OAUTH_PROVIDER_PRESETS so modals
 * populate editable values immediately even before the presets API resolves.
 */
export const OAUTH_PROVIDER_PRESET_FALLBACKS: McpOAuthPresetSummary[] = [
  {
    key: 'google',
    label: 'Google / Workspace',
    auth_url: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_url: 'https://oauth2.googleapis.com/token',
    revocation_url: 'https://oauth2.googleapis.com/revoke',
    default_scopes: 'openid email https://www.googleapis.com/auth/gmail.readonly',
    use_pkce: true,
  },
  {
    key: 'aws',
    label: 'AWS Cognito',
    auth_url: 'https://<domain>.auth.<region>.amazoncognito.com/oauth2/authorize',
    token_url: 'https://<domain>.auth.<region>.amazoncognito.com/oauth2/token',
    revocation_url: 'https://<domain>.auth.<region>.amazoncognito.com/oauth2/revoke',
    default_scopes: 'openid email',
    use_pkce: true,
  },
  {
    key: 'okta',
    label: 'Okta',
    auth_url: 'https://<your-org>.okta.com/oauth2/default/v1/authorize',
    token_url: 'https://<your-org>.okta.com/oauth2/default/v1/token',
    revocation_url: 'https://<your-org>.okta.com/oauth2/default/v1/revoke',
    default_scopes: 'openid email offline_access',
    use_pkce: true,
  },
  {
    key: 'microsoft',
    label: 'Microsoft / Entra ID',
    auth_url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token_url: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    revocation_url: '',
    default_scopes: 'offline_access openid email',
    use_pkce: true,
  },
  {
    key: 'github',
    label: 'GitHub',
    auth_url: 'https://github.com/login/oauth/authorize',
    token_url: 'https://github.com/login/oauth/access_token',
    revocation_url: '',
    default_scopes: 'read:user repo',
    use_pkce: false,
  },
  {
    key: 'apple',
    label: 'Apple',
    auth_url: 'https://appleid.apple.com/auth/authorize',
    token_url: 'https://appleid.apple.com/auth/token',
    revocation_url: 'https://appleid.apple.com/auth/revoke',
    default_scopes: 'name email',
    use_pkce: true,
  },
  {
    key: 'custom',
    label: 'Custom OAuth 2.0',
    auth_url: '',
    token_url: '',
    revocation_url: '',
    default_scopes: '',
    use_pkce: true,
  },
];

export function resolveOAuthPreset(
  key: McpOAuthPreset,
  apiPresets: McpOAuthPresetSummary[] = [],
): McpOAuthPresetSummary | undefined {
  return (
    apiPresets.find((p) => p.key === key) ||
    OAUTH_PROVIDER_PRESET_FALLBACKS.find((p) => p.key === key)
  );
}

/**
 * Returns dropdown options driven by DB presets (falling back only while empty),
 * and appends `currentKey` if editing an older app whose preset was disabled or deleted.
 */
export function buildOAuthPresetOptions(
  apiPresets: McpOAuthPresetSummary[] = [],
  currentKey?: string,
): McpOAuthPresetSummary[] {
  const base = apiPresets.length > 0 ? apiPresets : OAUTH_PROVIDER_PRESET_FALLBACKS;
  if (currentKey && !base.some((p) => p.key === currentKey)) {
    return [
      ...base,
      {
        key: currentKey,
        label: `${currentKey} (removed preset)`,
        auth_url: '',
        token_url: '',
        revocation_url: '',
        default_scopes: '',
        use_pkce: true,
      },
    ];
  }
  return base;
}
