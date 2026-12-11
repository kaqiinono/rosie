'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { useAuth, useImmersive } from '@rosie/core'
import { UserRound } from 'lucide-react'
import { DropdownMenu, IconButton } from './themes'

type AccountBarProps = {
  /** `header` — compact neutral chrome for in-page toolbars (e.g. math lesson nav). */
  variant?: 'default' | 'header' | 'menu'
  menuIcon?: ReactNode
}

const HEADER_ICON_BTN =
  'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-kid-line bg-white text-text-muted transition-colors hover:border-kid-line-strong hover:bg-gray-50 sm:h-9 sm:w-9'

export default function AccountBar({ variant = 'default', menuIcon }: AccountBarProps) {
  const { user, signOut, loading } = useAuth()
  const { isImmersive } = useImmersive()

  if (loading || isImmersive) return null

  if (variant === 'menu') {
    if (!user) return null

    const account = user.email?.replace(/@rosie\.app$/, '') || '已登录用户'

    return (
      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          <IconButton type="button" size="2" color="gray" variant="soft" aria-label="账号菜单" className="print:hidden">
            {menuIcon ?? <UserRound size={16} aria-hidden />}
          </IconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="end" size="2" className="max-w-64 print:hidden">
          <DropdownMenu.Label className="wrap-anywhere whitespace-normal">当前账号：{account}</DropdownMenu.Label>
          <DropdownMenu.Separator />
          <DropdownMenu.Item asChild>
            <Link href="/">返回首页</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href="/setting">用户配置</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item color="red" onSelect={() => void signOut()}>
            退出登录
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    )
  }

  if (variant === 'header') {
    if (!user) {
      return (
        <Link
          href="/auth"
          className="border-kid-line text-text-secondary hover:border-kid-line-strong inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border-2 bg-white px-2.5 text-[11px] font-semibold no-underline transition-colors hover:bg-gray-50 sm:h-9 sm:px-3 sm:text-[12px]"
          title="登录"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          <span className="hidden sm:inline">登录</span>
        </Link>
      )
    }

    const username = user.email?.replace('@rosie.app', '') ?? user.email?.split('@')[0] ?? ''
    const initial = username.charAt(0).toUpperCase() || 'U'

    return (
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <Link
          href="/setting"
          className="border-kid-line text-text-secondary hover:border-kid-line-strong inline-flex h-8 max-w-[9rem] items-center gap-1.5 rounded-lg border-2 bg-white px-2 text-[11px] font-semibold no-underline transition-colors hover:bg-gray-50 sm:h-9 sm:max-w-[10rem] sm:px-2.5 sm:text-[12px]"
          title={`${username} — 配置`}
        >
          <span className="text-text-secondary flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gray-100 text-[10px] font-bold sm:h-[22px] sm:w-[22px] sm:text-[11px]">
            {initial}
          </span>
          <span className="hidden truncate sm:inline">{username}</span>
        </Link>
        <button
          type="button"
          onClick={() => signOut()}
          className={HEADER_ICON_BTN}
          title="退出登录"
          aria-label="退出登录"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    )
  }

  if (!user) {
    return (
      <Link
        href="/auth"
        className="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold no-underline transition-all"
        style={{
          background: 'rgba(99,102,241,0.12)',
          border: '1.5px solid rgba(99,102,241,0.3)',
          color: '#818cf8',
        }}
        title="登录"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span className="hidden sm:inline">未登录</span>
      </Link>
    )
  }

  const username = user.email?.replace('@rosie.app', '') ?? user.email?.split('@')[0] ?? ''
  const initial = username.charAt(0).toUpperCase() || 'U'

  return (
    <div className="flex items-center gap-1">
      <Link
        href="/setting"
        className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold no-underline transition-all hover:brightness-110 sm:px-3"
        style={{
          background: 'rgba(34,197,94,0.1)',
          border: '1.5px solid rgba(34,197,94,0.3)',
          color: '#4ade80',
        }}
        title={`${username} — 配置`}
      >
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-green-400" />
        <span className="hidden max-w-[120px] truncate sm:inline">{username}</span>
        <span className="font-extrabold sm:hidden">{initial}</span>
      </Link>
      <button
        type="button"
        onClick={() => signOut()}
        className="flex h-9 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-bold transition-all"
        style={{
          background: 'rgba(0,0,0,0.06)',
          border: '1.5px solid rgba(0,0,0,0.1)',
          color: '#94a3b8',
        }}
        title="退出登录"
        aria-label="退出登录"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        <span className="ml-1 hidden sm:inline">退出</span>
      </button>
    </div>
  )
}
