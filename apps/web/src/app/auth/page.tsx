'use client'

import { useEffect, useState, Suspense } from 'react'
import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { loginEmail, useAuth } from '@rosie/core'
import { DarkScope, SavedAccountPicker } from '@rosie/ui'
import { Button, TextField } from '@rosie/ui/themes'
import { OfflineEntry } from '@/components/offline/OfflineEntry'

type View = 'login' | 'signup' | 'forgot'

export default function AuthPage() {
  return (
    <Suspense>
      <AuthContent />
    </Suspense>
  )
}

function AuthContent() {
  const { signIn, signUp, user, accounts, loading: readingAccounts } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [view, setView] = useState<View>('login')
  const [manualLogin, setManualLogin] = useState(() => searchParams.get('reset') === 'success')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(() =>
    searchParams.get('reset') === 'success' ? '密码已重置，请用新密码登录。' : null,
  )
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (user) router.replace('/')
  }, [router, user])

  if (user) return null
  const quickLogin = view === 'login' && accounts.length > 0 && !manualLogin

  const reset = () => {
    setError(null)
    setMessage(null)
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    reset()
    const loginName = username.trim().replace(/@rosie\.app$/i, '')
    if (!loginName) {
      setError('请填写用户名')
      return
    }
    setLoading(true)
    const { error } = await signIn(loginEmail(loginName), password, loginName)
    if (error) setError(error)
    setLoading(false)
  }

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    reset()
    const loginName = username.trim()
    if (!loginName) {
      setError('请填写用户名')
      return
    }
    setLoading(true)
    const { error } = await signUp(loginEmail(loginName), password, recoveryEmail, loginName)
    if (error) {
      setError(error.includes('already') ? '该用户名已被注册' : error)
    } else {
      setMessage('注册成功！')
      setManualLogin(true)
      setView('login')
    }
    setLoading(false)
  }

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault()
    reset()
    setLoading(true)
    try {
      const res = await fetch('/api/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, recoveryEmail }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error)
        setLoading(false)
        return
      }
      window.location.href = data.actionLink
    } catch {
      setError('网络错误，请重试')
    }
    setLoading(false)
  }

  return (
    <DarkScope>
      <div
        className="flex min-h-screen items-center justify-center px-4 py-10 font-sans"
        style={{ background: '#1a1a2e' }}
      >
        <div className="w-[400px] max-w-full">
          {/* Header */}
          <div className="mb-4 text-center">
            <Image
              src="/brand/rosie-fun-horizontal.png"
              alt="Rosie Fun"
              width={400}
              height={133}
              priority
              className="mx-auto mb-3 h-auto drop-shadow-[0_12px_20px_rgba(251,113,133,0.2)]"
            />
          </div>

          <div className="rounded-2xl border border-white/[.08] bg-white/[.05] p-6">
            {/* Tabs */}
            {!readingAccounts && !quickLogin && view !== 'forgot' && (
              <div className="mb-6 flex gap-1.5 rounded-xl bg-white/[.04] p-1">
                {(['login', 'signup'] as const).map((v) => (
                  <Button
                    key={v}
                    onClick={() => {
                      setView(v)
                      reset()
                    }}
                    variant={view === v ? 'outline' : 'ghost'}
                    color="gray"
                    size="2"
                    className="flex-1"
                  >
                    {v === 'login' ? '登录' : '注册'}
                  </Button>
                ))}
              </div>
            )}

            {/* LOGIN */}
            {readingAccounts && <p role="status" className="text-center">正在读取本机账号…</p>}
            {!readingAccounts && quickLogin && (
              <div className="grid gap-3">
                <SavedAccountPicker onOtherLogin={() => {
                  reset()
                  setManualLogin(true)
                }} />
                <OfflineEntry />
              </div>
            )}
            {!readingAccounts && view === 'login' && !quickLogin && (
              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                {accounts.length > 0 && (
                  <Button type="button" size="3" variant="soft" disabled={loading} onClick={() => {
                    reset()
                    setPassword('')
                    setManualLogin(false)
                  }}>
                    返回快捷登录
                  </Button>
                )}
                <Field
                  label="用户名"
                  value={username}
                  onChange={setUsername}
                  placeholder="输入你的用户名"
                  autoComplete="username"
                />
                <Field
                  label="密码"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  placeholder="输入密码"
                  autoComplete="current-password"
                  minLength={6}
                />
                <Feedback error={error} message={message} />
                <div className="mt-1 flex items-stretch gap-2">
                  <SubmitBtn loading={loading} label="登录" className="min-w-0 flex-1" />
                  <OfflineEntry />
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    setView('forgot')
                    reset()
                  }}
                  variant="outline"
                  color="gray"
                  size="2"
                >
                  忘记密码？
                </Button>
              </form>
            )}

            {/* SIGNUP */}
            {view === 'signup' && (
              <form onSubmit={handleSignup} className="flex flex-col gap-4">
                <Field
                  label="用户名"
                  value={username}
                  onChange={setUsername}
                  placeholder="设置你的用户名"
                  autoComplete="username"
                />
                <Field
                  label="密码"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  placeholder="至少 6 位"
                  autoComplete="new-password"
                  minLength={6}
                />
                <div className="flex flex-col gap-1">
                  <Field
                    label="恢复邮箱（选填）"
                    type="email"
                    value={recoveryEmail}
                    onChange={setRecoveryEmail}
                    placeholder="用于找回密码的真实邮箱"
                    autoComplete="email"
                    required={false}
                  />
                  <p className="px-1 text-[0.75rem] text-white/25">
                    填写后可通过恢复邮箱找回密码
                  </p>
                </div>
                <Feedback error={error} message={message} />
                <SubmitBtn loading={loading} label="注册" />
              </form>
            )}

            {/* FORGOT */}
            {view === 'forgot' && (
              <form onSubmit={handleForgot} className="flex flex-col gap-4">
                <p className="mb-1 text-[0.9rem] font-medium text-white/70">找回密码</p>
                <Field
                  label="用户名"
                  value={username}
                  onChange={setUsername}
                  placeholder="你的用户名"
                  autoComplete="username"
                />
                <Field
                  label="账号的恢复邮箱"
                  type="email"
                  value={recoveryEmail}
                  onChange={setRecoveryEmail}
                  placeholder="your@email.com"
                  autoComplete="email"
                />
                <Feedback error={error} message={message} />
                <SubmitBtn loading={loading} label="验证并重置密码" />
                <Button
                  type="button"
                  onClick={() => {
                    setView('login')
                    reset()
                  }}
                  variant="outline"
                  color="gray"
                  size="2"
                >
                  ← 返回登录
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>
    </DarkScope>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  autoComplete,
  minLength,
  required = true,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: 'text' | 'password' | 'email'
  placeholder?: string
  autoComplete?: string
  minLength?: number
  required?: boolean
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[0.8rem] font-medium text-white/50">{label}</label>
      <TextField.Root
        type={type}
        size="3"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        minLength={minLength}
        className="w-full"
      />
    </div>
  )
}

function Feedback({ error, message }: { error: string | null; message: string | null }) {
  if (error)
    return (
      <div className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-2.5 text-[0.82rem] leading-snug text-red-400">
        {error}
      </div>
    )
  if (message)
    return (
      <div className="rounded-xl border border-green-400/20 bg-green-400/10 px-4 py-2.5 text-[0.82rem] leading-snug text-green-400">
        {message}
      </div>
    )
  return null
}

function SubmitBtn({ loading, label, className = 'mt-1 w-full' }: {
  loading: boolean
  label: string
  className?: string
}) {
  return (
    <Button
      type="submit"
      disabled={loading}
      variant="solid"
      color="blue"
      size="3"
      className={className}
    >
      {loading ? '请稍候…' : label}
    </Button>
  )
}
