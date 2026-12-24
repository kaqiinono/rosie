'use client'

import { useState, type FormEvent, type ReactElement } from 'react'
import Link from 'next/link'
import { loginEmail, useAuth, type SavedAccount } from '@rosie/core'
import { Check, ChevronRight, House, LockKeyhole, Settings, UserRound, UserRoundPlus, UsersRound } from 'lucide-react'
import { AppDialog } from './AppDialog'
import { Badge, Button, Spinner, Text, TextField } from './themes'

type View =
  | { kind: 'list' | 'manage' | 'add' | 'signOutAll' }
  | { kind: 'pin' | 'verify' | 'remove'; account: SavedAccount }

const titles = {
  list: '切换账号',
  manage: '管理本机账号',
  add: '添加账号',
  pin: '验证家长 PIN',
  verify: '验证登录密码',
  remove: '移除账号',
  signOutAll: '退出全部账号',
}

/** On the sign-in page, leave new logins to the page's own form. */
export function SavedAccountPicker() {
  const { user, accounts, loading } = useAuth()
  if (loading || user || !accounts.length) return null
  return (
    <AccountDialog trigger={
      <Button type="button" size="3" variant="soft" className="w-full">
        <UsersRound size={18} aria-hidden />选择本机账号
      </Button>
    } />
  )
}

export function AccountDialog({ trigger, showHome }: { trigger: ReactElement; showHome?: boolean }) {
  const { user, accounts, switchAccount, signIn, signOut, removeAccount, signOutAll } = useAuth()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const current = accounts.find((account) => account.id === user?.id)
  const others = accounts.filter((account) => account.id !== user?.id)

  function show(next: View) {
    setError(null)
    setView(next)
  }

  async function run(action: () => ReturnType<typeof switchAccount>, target?: SavedAccount) {
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      const result = await action()
      if (target && (result.requiresPassword || result.requiresPin)) {
        setView({ kind: result.requiresPassword ? 'verify' : 'pin', account: target })
      } else if (!result.error && view.kind === 'remove') {
        setView({ kind: others.length > 1 ? 'manage' : 'list' })
      }
      setError(result.error)
    } catch {
      setError('操作失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    const form = new FormData(event.currentTarget)
    if (view.kind === 'pin') {
      const pin = String(form.get('parentPin') ?? '')
      if (!/^[0-9]{6}$/.test(pin)) return setError('请输入 6 位数字家长 PIN。')
      event.currentTarget.reset()
      void run(() => switchAccount(view.account.id, undefined, pin), view.account)
      return
    }
    const password = String(form.get('password') ?? '')
    if (view.kind === 'verify') {
      void run(() => switchAccount(view.account.id, password), view.account)
      return
    }
    const name = String(form.get('username') ?? '').trim().replace(/@rosie\.app$/i, '')
    if (!name) return setError('请填写用户名')
    void run(() => signIn(loginEmail(name), password, name))
  }

  function select(account: SavedAccount) {
    if (account.requiresPassword) show({ kind: 'verify', account })
    else if (account.requiresPin) show({ kind: 'pin', account })
    else void run(() => switchAccount(account.id), account)
  }

  return (
    <AppDialog
      title={titles[view.kind]}
      icon={<UsersRound size={20} />}
      description={view.kind === 'list' && others.length ? '切换后，此浏览器中的其他标签页也会切换账号。' : undefined}
      presentation="bottom-drawer"
      compactBottomDrawer
      centerBottomDrawerOnDesktop
      trigger={trigger}
      open={open}
      closeDisabled={busy}
      onOpenChange={(next) => {
        if (next) show({ kind: 'list' })
        setOpen(next)
      }}
    >
      <div className="flex flex-col gap-3" aria-busy={busy}>
        {error && <Text role="alert" color="red" size="2" className="wrap-anywhere">{error}</Text>}
        {view.kind === 'list' && (busy ? (
          <div role="status" className="flex items-center justify-center gap-2 py-5">
            <Spinner />正在处理…
          </div>
        ) : (
          <>
            {current && (
              <div className="flex items-center gap-2 px-3 py-2">
                <UserRound size={18} aria-hidden />
                <span className="min-w-0 flex-1 wrap-anywhere font-bold">{current.username}</span>
                <Badge color="green" radius="full"><Check size={14} aria-hidden />当前账号</Badge>
              </div>
            )}
            {others.map((account) => (
              <Button
                key={account.id}
                type="button"
                size="3"
                variant="soft"
                color="gray"
                onClick={() => select(account)}
              >
                <UserRound size={18} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-left">{account.username}</span>
                {(account.requiresPassword || account.requiresPin) && (
                  <><LockKeyhole size={15} aria-hidden />{account.requiresPassword ? '需密码' : '家长 PIN'}</>
                )}
                <ChevronRight size={16} aria-hidden />
              </Button>
            ))}
            <div className="flex flex-wrap gap-2">
              {user && (
                <Button type="button" size="3" className="flex-1" onClick={() => show({ kind: 'add' })}>
                  <UserRoundPlus size={17} aria-hidden />添加账号
                </Button>
              )}
              {others.length > 0 && (
                <Button type="button" size="3" variant="soft" className="flex-1" onClick={() => show({ kind: 'manage' })}>
                  管理账号
                </Button>
              )}
            </div>
            {user && (
              <>
                <div className="flex flex-wrap gap-2">
                  {showHome && (
                    <Button asChild size="3" variant="soft" color="gray" className="flex-1">
                      <Link href="/" onClick={() => setOpen(false)}><House size={17} aria-hidden />返回首页</Link>
                    </Button>
                  )}
                  <Button asChild size="3" variant="soft" color="gray" className="flex-1">
                    <Link href="/setting" onClick={() => setOpen(false)}><Settings size={17} aria-hidden />用户配置</Link>
                  </Button>
                </div>
                <Button type="button" size="3" variant="ghost" color="red" onClick={() => void run(signOut)}>
                  退出当前账号
                </Button>
              </>
            )}
          </>
        ))}
        {view.kind === 'manage' && (
          <>
            {others.map((account) => (
              <div key={account.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 wrap-anywhere">{account.username}</span>
                <Button
                  type="button"
                  variant="soft"
                  color="red"
                  aria-label={`移除 ${account.username}`}
                  onClick={() => show({ kind: 'remove', account })}
                >
                  移除
                </Button>
              </div>
            ))}
            <Button type="button" size="3" variant="soft" color="red" onClick={() => show({ kind: 'signOutAll' })}>
              退出全部账号
            </Button>
            <Button type="button" size="3" color="gray" variant="soft" onClick={() => show({ kind: 'list' })}>返回</Button>
          </>
        )}
        {(view.kind === 'add' || view.kind === 'verify' || view.kind === 'pin') && (
          <form key={view.kind} className="flex flex-col gap-4" onSubmit={submit} autoComplete={view.kind === 'pin' ? 'off' : undefined}>
            {view.kind === 'add' && (
              <Text size="2" color="gray">此浏览器上的任何人都能切换到已添加的普通账号。管理员首次登录需用密码，在「用户管理」中自定义家长 PIN 后，可用它切回此账号。</Text>
            )}
            {view.kind === 'pin' ? (
              <Text size="2" className="wrap-anywhere">请输入「{view.account.username}」的家长 PIN。连续输错 5 次后需用登录密码。</Text>
            ) : (
              <label className="grid gap-1 text-sm font-bold">
                用户名
                <TextField.Root
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  size="3"
                  readOnly={view.kind === 'verify'}
                  defaultValue={view.kind === 'verify' ? view.account.username : ''}
                  autoFocus={view.kind === 'add'}
                  disabled={busy}
                />
              </label>
            )}
            <label className="grid gap-1 text-sm font-bold">
              {view.kind === 'pin' ? '家长 PIN' : '登录密码'}
              <TextField.Root
                name={view.kind === 'pin' ? 'parentPin' : 'password'}
                type="password"
                autoComplete={view.kind === 'pin' ? 'off' : 'current-password'}
                inputMode={view.kind === 'pin' ? 'numeric' : undefined}
                maxLength={view.kind === 'pin' ? 6 : undefined}
                pattern={view.kind === 'pin' ? '[0-9]{6}' : undefined}
                placeholder={view.kind === 'pin' ? '输入 6 位数字' : undefined}
                required
                minLength={6}
                size="3"
                autoFocus={view.kind !== 'add'}
                disabled={busy}
              />
            </label>
            {view.kind === 'pin' && (
              <Button type="button" size="3" variant="soft" disabled={busy} onClick={() => show({ kind: 'verify', account: view.account })}>
                改用登录密码
              </Button>
            )}
            <div className="flex gap-2">
              <Button type="button" size="3" color="gray" variant="soft" disabled={busy} onClick={() => show({ kind: 'list' })}>
                取消
              </Button>
              <Button type="submit" size="3" className="flex-1" loading={busy}>
                {view.kind === 'add' ? '登录并切换' : '验证并切换'}
              </Button>
            </div>
          </form>
        )}
        {(view.kind === 'remove' || view.kind === 'signOutAll') && (
          <>
            <p className="wrap-anywhere">
              {view.kind === 'remove' ? <>从本机移除「{view.account.username}」吗？</> : '要退出本机的所有账号吗？'}
              学习记录会保留，下次使用时需要重新登录。
            </p>
            <div className="flex gap-2">
              <Button type="button" size="3" color="gray" variant="soft" disabled={busy} onClick={() => show({ kind: 'manage' })}>
                取消
              </Button>
              <Button
                type="button"
                size="3"
                color="red"
                className="flex-1"
                loading={busy}
                onClick={() => void run(view.kind === 'remove' ? () => removeAccount(view.account.id) : signOutAll)}
              >
                {view.kind === 'remove' ? '确认移除' : '确认退出全部'}
              </Button>
            </div>
          </>
        )}
      </div>
    </AppDialog>
  )
}
