'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { useAuth, useImmersive } from '@rosie/core'
import { ChevronDown, UserRound } from 'lucide-react'
import { AccountDialog } from './AccountDialog'
import { Button, IconButton } from './themes'

type AccountBarProps = {
  /** `header` — compact neutral chrome for in-page toolbars (e.g. math lesson nav). */
  variant?: 'default' | 'header' | 'menu' | 'home'
  menuIcon?: ReactNode
}

export default function AccountBar({ variant = 'default', menuIcon }: AccountBarProps) {
  const { user, accounts, loading } = useAuth()
  const { isImmersive } = useImmersive()
  const home = variant === 'home'

  if (loading || isImmersive) return null
  if (!user) {
    if (variant === 'menu') return null
    return (
      <Button
        asChild
        variant={home ? 'solid' : 'soft'}
        color={home ? 'jade' : 'gray'}
        radius={home ? 'full' : undefined}
        className={home ? 'min-h-11' : undefined}
      >
        <Link href="/auth"><UserRound size={16} aria-hidden />登录</Link>
      </Button>
    )
  }

  const username = accounts.find((account) => account.id === user.id)?.username
    || user.email?.replace(/@rosie\.app$/i, '') || '我的账号'

  const trigger = variant === 'menu' ? (
    <IconButton type="button" size="2" color="gray" variant="soft" aria-label="账号菜单" className="print:hidden">
      {menuIcon ?? <UserRound size={16} aria-hidden />}
    </IconButton>
  ) : home ? (
    <Button
      type="button"
      size="2"
      variant="solid"
      color="jade"
      radius="full"
      title={username}
      aria-label={`账号菜单，当前账号 ${username}`}
      className="min-h-11 min-w-0 max-w-[26%] shrink-0 md:max-w-48"
    >
      <span className="flex min-w-0 items-center gap-1 md:gap-1.5">
        <UserRound size={17} aria-hidden className="hidden shrink-0 max-[300px]:block md:block" />
        <span className="truncate max-[300px]:hidden">{username}</span>
        <ChevronDown size={14} aria-hidden className="shrink-0 max-[300px]:hidden" />
      </span>
    </Button>
  ) : (
    <Button
      type="button"
      size={variant === 'header' ? '2' : '3'}
      color={variant === 'header' ? 'gray' : 'green'}
      variant="soft"
      aria-label={`账号菜单，当前账号 ${username}`}
      className="print:hidden"
    >
      <UserRound size={16} aria-hidden className={variant === 'default' ? 'hidden sm:block' : undefined} />
      <span className={variant === 'header' ? 'hidden max-w-24 truncate sm:inline' : 'max-w-16 truncate sm:max-w-28'}>
        {username}
      </span>
      <ChevronDown size={14} aria-hidden />
    </Button>
  )

  return <AccountDialog trigger={trigger} showHome={variant === 'header' || variant === 'menu'} />
}
