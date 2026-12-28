'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isAdminUser, supabase, useAuth } from '@rosie/core'
import { Button, Card, Flex, Heading, Text } from '@rosie/ui/themes'
import type { BaiduOAuthFailure } from '@/lib/baidu-oauth'
import BaiduOAuthStatus, { type useSyncAuthorization } from './BaiduOAuthStatus'

const ERROR_MESSAGES: Record<string, string> & Record<BaiduOAuthFailure, string> = {
  unauthorized: '当前登录凭证未通过验证，请退出后重新登录。',
  auth_config_error: '服务端缺少登录验证配置，请检查 Supabase 环境变量。',
  auth_unavailable: '服务端暂时无法连接登录验证服务，请检查服务端网络后重试。',
  forbidden: '需要管理员权限，请重新登录管理员账户后重试。',
  config_error: '百度网盘授权配置未完成，请检查服务端 AppKey、SecretKey 和回调地址。',
  origin_mismatch: '当前网站与配置的回调地址不一致，请在对应网站发起授权。',
  storage_error: '授权记录暂时无法保存，请确认数据库迁移和服务端配置已完成后重试。',
  invalid_state: '本次授权已过期或失效，请重新点击授权百度网盘。',
  cancelled: '百度授权未完成，可以重新发起授权。',
  code_invalid: '百度授权码缺失或无效。请点击「重新登录百度并授权」，登录原网盘账号后完成授权。',
  client_rejected: '百度拒绝了应用授权请求。请核对服务端 AppKey、SecretKey 和应用的授权方式。',
  redirect_mismatch: '百度未接受回调地址。请核对服务端 BAIDU_REDIRECT_URI 与百度应用登记的地址是否完全一致。',
  scope_missing: '未获得网盘权限。请确认百度应用已开通 netdisk 权限，并在授权时允许访问网盘。',
  exchange_timeout: '服务端向百度换取凭证超时，请稍后重新发起授权。',
  exchange_network: '服务端与百度授权接口通信失败，请检查服务端网络后重新授权。',
  provider_unavailable: '百度授权服务暂时不可用或请求过于频繁，请稍后重新授权。',
  response_invalid: '百度返回的授权数据格式异常或缺少必要字段，本次授权未保存。',
  exchange_failed: '百度未完成授权，暂时无法确定原因。请稍后重新发起授权。',
  identity_failed: '未能获取百度网盘账户信息，请重新授权。',
}

type Props = { children?: ReactNode } & (
  | { target: 'shared'; authorization: ReturnType<typeof useSyncAuthorization> }
  | { target: 'personal'; authorization?: never }
)

export default function BaiduOAuthConnect({ target, children, authorization }: Props) {
  const { user } = useAuth()
  const [action, setAction] = useState<'authorize' | 'login' | null>(null)
  const pending = action !== null
  const pendingRef = useRef(false)
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)
  const personal = target === 'personal'
  const canAuthorize = !!user && (personal || isAdminUser(user))

  useEffect(() => {
    if (!canAuthorize) return
    const url = new URL(window.location.href)
    const result = url.searchParams.get('baidu_oauth')
    if (!result) return
    setSuccess(result === 'success')
    setMessage(
      result === 'success'
        ? personal
          ? '你的百度网盘已绑定。'
          : '百度网盘授权已保存。'
        : Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, result)
          ? ERROR_MESSAGES[result]
          : '授权未完成，请重新发起授权。',
    )
    url.searchParams.delete('baidu_oauth')
    window.history.replaceState(window.history.state, '', url.toString())
  }, [canAuthorize, personal])

  async function authorize(forceLogin = false) {
    if (pendingRef.current) return
    pendingRef.current = true
    setAction(forceLogin ? 'login' : 'authorize')
    setMessage('')
    setSuccess(false)
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error || !data.session || data.session.user.id !== user?.id) {
        throw new Error(ERROR_MESSAGES.unauthorized)
      }
      const endpoint = personal ? '/api/baidu/oauth/personal/start' : '/api/baidu/oauth/start'
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${data.session.access_token}` },
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
      })
      const payload: unknown = await response.json()
      if (!payload || typeof payload !== 'object') throw new Error('授权服务暂时不可用，请重试。')
      const result = payload as Record<string, unknown>
      if (!response.ok || typeof result.url !== 'string') {
        throw new Error(
          typeof result.error === 'string'
            ? (ERROR_MESSAGES[result.error] ?? '授权服务暂时不可用，请重试。')
            : '授权服务暂时不可用，请重试。',
        )
      }
      const destination = new URL(result.url)
      if (
        destination.origin !== 'https://openapi.baidu.com' ||
        destination.pathname !== '/oauth/2.0/authorize'
      ) {
        throw new Error('授权地址无效，请重试。')
      }
      if (forceLogin) destination.searchParams.set('force_login', '1')
      window.location.assign(destination.toString())
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        setMessage('授权接口响应超时，请检查本地服务端到登录验证服务的连接。')
      } else if (error instanceof SyntaxError) {
        setMessage('授权接口返回了异常响应，请查看本地服务端的错误日志。')
      } else {
        setMessage(
          error instanceof Error && Object.values(ERROR_MESSAGES).includes(error.message)
            ? error.message
            : '无法连接授权服务，请检查网络后重试。',
        )
      }
    } finally {
      pendingRef.current = false
      setAction(null)
    }
  }

  if (!canAuthorize) return null

  return (
    <Flex direction="column" gap="4" flexGrow="1">
      <Card id="baidu-oauth" size="3">
        <Flex direction="column" gap="3">
          <Heading size="4" as="h2">
            {personal ? '我的百度网盘' : '共享百度网盘'}
          </Heading>
          <Text size="2" color="gray">
            {personal
              ? '将你的百度网盘绑定到当前 Rosie 账户。'
              : '连接存放公共课文音频、数学视频和共享物料的网盘。'}
          </Text>
          <Flex wrap="wrap" gap="2">
            <Button
              onClick={() => void authorize()}
              disabled={pending}
              loading={action === 'authorize'}
            >
              授权百度网盘
            </Button>
            <Button
              variant="soft"
              loading={action === 'login'}
              disabled={pending}
              onClick={() => void authorize(true)}
            >
              重新登录百度并授权
            </Button>
          </Flex>
          {message && (
            <Text role="status" size="2" color={success ? 'green' : 'red'}>
              {message}
            </Text>
          )}
          {authorization && <BaiduOAuthStatus key={user?.id} authorization={authorization} />}
        </Flex>
      </Card>
      {children}
    </Flex>
  )
}
