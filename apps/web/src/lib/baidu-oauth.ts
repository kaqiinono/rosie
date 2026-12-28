import 'server-only'

export type BaiduOAuthTarget = 'personal' | 'shared'
export const BAIDU_STATE_COOKIE = {
  personal: 'rosie_baidu_personal_oauth_state',
  shared: 'rosie_baidu_oauth_state',
} as const
// The single-use hash covers this prefix so a callback cannot switch targets.
export const BAIDU_PERSONAL_STATE_PREFIX = 'p_'
export const BAIDU_STATE_TTL_SECONDS = 600
export const BAIDU_COOKIE_PATH = '/api/baidu/oauth'

export type BaiduOAuthConfig = {
  appKey: string
  secretKey: string
  redirectUri: string
}

export type BaiduOAuthTokens = {
  accessToken: string
  refreshToken: string
  expiresAt: string
  scope: string
}

export type BaiduOAuthFailure =
  | 'code_invalid'
  | 'client_rejected'
  | 'redirect_mismatch'
  | 'scope_missing'
  | 'exchange_timeout'
  | 'exchange_network'
  | 'provider_unavailable'
  | 'response_invalid'
  | 'exchange_failed'

export class BaiduExchangeError extends Error {
  constructor(readonly reason: BaiduOAuthFailure) {
    super(reason)
  }
}

// Only these local categories may leave the server, never the provider's error text.
export function baiduOAuthFailure(error: unknown): BaiduOAuthFailure {
  switch (error) {
    case 'invalid_grant':
    case 'invalid_code':
    case 'expired_token':
      return 'code_invalid'
    case 'invalid_client':
    case 'unauthorized_client':
      return 'client_rejected'
    case 'redirect_uri_mismatch':
    case 'invalid_redirect_uri':
      return 'redirect_mismatch'
    case 'invalid_scope':
    case 'insufficient_scope':
      return 'scope_missing'
    case 'server_error':
    case 'temporarily_unavailable':
      return 'provider_unavailable'
    default:
      return 'exchange_failed'
  }
}

export function getBaiduOAuthConfig(): BaiduOAuthConfig {
  const appKey = process.env.BAIDU_APP_KEY?.trim()
  const secretKey = process.env.BAIDU_SECRET_KEY?.trim()
  const redirectUri = process.env.BAIDU_REDIRECT_URI?.trim()
  if (!appKey || !secretKey || !redirectUri) throw new Error('missing_config')

  const callback = new URL(redirectUri)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(callback.hostname)
  if (
    (callback.protocol !== 'https:' && !(local && callback.protocol === 'http:')) ||
    callback.pathname !== '/api/baidu/oauth/callback' ||
    callback.search || callback.hash || callback.username || callback.password
  ) throw new Error('invalid_config')

  return { appKey, secretKey, redirectUri }
}

export function baiduAuthorizationUrl(config: BaiduOAuthConfig, state: string): string {
  const url = new URL('https://openapi.baidu.com/oauth/2.0/authorize')
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.appKey,
    redirect_uri: config.redirectUri,
    scope: 'basic,netdisk',
    state,
  }).toString()
  return url.toString()
}

export async function exchangeBaiduCode(
  config: BaiduOAuthConfig,
  code: string,
): Promise<BaiduOAuthTokens> {
  return requestBaiduTokens(config, { grant_type: 'authorization_code', code, redirect_uri: config.redirectUri })
}

export async function refreshBaiduTokens(
  config: BaiduOAuthConfig,
  refreshToken: string,
): Promise<BaiduOAuthTokens> {
  return requestBaiduTokens(config, { grant_type: 'refresh_token', refresh_token: refreshToken })
}

async function requestBaiduTokens(
  config: BaiduOAuthConfig,
  parameters: Record<string, string>,
): Promise<BaiduOAuthTokens> {
  const url = new URL('https://openapi.baidu.com/oauth/2.0/token')
  url.search = new URLSearchParams({
    ...parameters,
    client_id: config.appKey,
    client_secret: config.secretKey,
  }).toString()
  const signal = AbortSignal.timeout(15_000)
  let response: Response
  let payload: unknown
  try {
    response = await fetch(url, { cache: 'no-store', redirect: 'error', signal })
    if (parameters.grant_type === 'authorization_code' && (response.status === 429 || response.status >= 500)) {
      throw new BaiduExchangeError('provider_unavailable')
    }
    payload = await response.json()
  } catch (error) {
    if (error instanceof BaiduExchangeError) throw error
    if (signal.aborted) throw new BaiduExchangeError('exchange_timeout')
    throw new BaiduExchangeError(error instanceof SyntaxError ? 'response_invalid' : 'exchange_network')
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new BaiduExchangeError('response_invalid')
  }
  const data = payload as Record<string, unknown>
  if (parameters.grant_type === 'refresh_token' && ['invalid_grant', 'expired_token', 'invalid_token'].includes(String(data.error))) {
    throw new Error('baidu_reauthorize')
  }
  if (!response.ok || data.error) throw new BaiduExchangeError(baiduOAuthFailure(data.error))
  if (
    typeof data.access_token !== 'string' || !data.access_token.trim() ||
    typeof data.refresh_token !== 'string' || !data.refresh_token.trim() ||
    typeof data.expires_in !== 'number' || !Number.isFinite(data.expires_in) ||
    data.expires_in <= 0 || data.expires_in > 366 * 24 * 60 * 60
  ) throw new BaiduExchangeError('response_invalid')

  const scope = data.scope
  if (typeof scope !== 'string' || !scope.trim()) throw new BaiduExchangeError('response_invalid')
  if (!scope.split(/[\s,]+/).includes('netdisk')) throw new BaiduExchangeError('scope_missing')

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000).toISOString(),
    scope,
  }
}
