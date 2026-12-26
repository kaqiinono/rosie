'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocalStorage } from '@rosie/core'
import { STORAGE_KEYS } from '@rosie/core'
import type { ProblemSet } from '@rosie/core'
import type { LessonContextType } from './createLessonProvider'
import { Button } from '@rosie/ui/themes'

type SidebarSection = {
  key: string
  path: string
  icon: string
  label: string
  noProgress?: boolean
}

type SidebarExtraLink = {
  key: string
  path: string
  icon: string
  label: string
}

type SidebarConfig = {
  basePath: string
  sections: readonly SidebarSection[]
  /** Active-state class for sidebar links, e.g. 'bg-yellow-light font-bold text-yellow-dark' */
  activeClass: string
  /** Extra links shown between home and utility links (e.g. magic book) */
  extraLinks?: readonly SidebarExtraLink[]
}

function lessonUtilityLinks(basePath: string): readonly SidebarSection[] {
  return [
    { key: 'notes', path: `${basePath}/notes`, icon: '📝', label: '笔记', noProgress: true },
    { key: 'drafts', path: `${basePath}/drafts`, icon: '🗒️', label: '练习草稿', noProgress: true },
  ]
}

type Props = {
  config: SidebarConfig
  problems: ProblemSet
  useLessonContext: () => LessonContextType
}

export default function LessonSidebar({ config, problems, useLessonContext }: Props) {
  const pathname = usePathname()
  const { correctCount, wrongIds } = useLessonContext()
  const [collapsed, setCollapsed] = useLocalStorage<boolean>(
    STORAGE_KEYS.MATH_SIDEBAR_COLLAPSED,
    false,
  )
  const utilityLinks = lessonUtilityLinks(config.basePath)
  const totalAll = Object.values(problems).reduce((s, l) => s + l.length, 0)
  const masteredAll = Object.values(correctCount).filter((c) => c >= 3).length

  function getProgress(key: string): string {
    if (key === 'alltest') return `${masteredAll}/${totalAll}`
    if (key === 'mistakes') return `${wrongIds.size} 题`
    const list = problems[key as keyof ProblemSet]
    if (!list) return '0/0'
    const mastered = list.filter((p) => (correctCount[p.id] ?? 0) >= 3).length
    return `${mastered}/${list.length}`
  }

  function isActive(key: string): boolean {
    if (key === 'home') return pathname === config.basePath
    const extra = config.extraLinks?.find((l) => l.key === key)
    if (extra) return pathname === extra.path
    return pathname.startsWith(`${config.basePath}/${key}`)
  }

  const allIconLinks = [
    { key: 'home', path: config.basePath, icon: '🏠', label: '首页' },
    ...(config.extraLinks ?? []),
    ...utilityLinks,
    ...config.sections,
  ]

  return (
    <div
      className={`border-border-light sticky top-[calc(3.5rem+var(--app-top-inset,0px))] z-20 hidden h-[calc(100vh-56px-var(--app-top-inset,0px))] shrink-0 self-start overflow-hidden border-r bg-white transition-[width] duration-200 md:block ${
        collapsed ? 'w-[48px]' : 'w-[240px]'
      }`}
    >
      <div className="flex h-full flex-col">
        <Button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
          variant="ghost"
          color="gray"
          size="3"
          className="shrink-0"
        >
          {collapsed ? (
            <span className="text-lg">☰</span>
          ) : (
            <span className="text-sm">{`<<`} </span>
          )}
        </Button>

        {!collapsed && (
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <div className="text-text-muted px-3 pt-2.5 pb-1 text-[11px] font-bold tracking-wider uppercase">
              导航
            </div>
            <Link
              href={config.basePath}
              className={`mb-1 flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] font-medium no-underline transition-all ${
                isActive('home') ? config.activeClass : 'text-text-secondary hover:bg-gray-50'
              }`}
            >
              <span className="w-5 shrink-0 text-center text-base">🏠</span>
              首页
            </Link>

            {config.extraLinks?.map((link) => (
              <Link
                key={link.key}
                href={link.path}
                className={`mb-1 flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] font-medium no-underline transition-all ${
                  isActive(link.key) ? config.activeClass : 'text-text-secondary hover:bg-gray-50'
                }`}
              >
                <span className="w-5 shrink-0 text-center text-base">{link.icon}</span>
                {link.label}
              </Link>
            ))}

            {utilityLinks.map((link) => (
              <Link
                key={link.key}
                href={link.path}
                className={`mb-1 flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] font-medium no-underline transition-all ${
                  isActive(link.key) ? config.activeClass : 'text-text-secondary hover:bg-gray-50'
                }`}
              >
                <span className="w-5 shrink-0 text-center text-base">{link.icon}</span>
                {link.label}
              </Link>
            ))}

            <div className="text-text-muted px-3 pt-2.5 pb-1 text-[11px] font-bold tracking-wider uppercase">
              学习模块
            </div>
            {config.sections.map((s) => (
              <Link
                key={s.key}
                href={s.path}
                className={`mb-1 flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] font-medium no-underline transition-all ${
                  isActive(s.key) ? config.activeClass : 'text-text-secondary hover:bg-gray-50'
                }`}
              >
                <span className="w-5 shrink-0 text-center text-base">{s.icon}</span>
                {s.label}
                {!s.noProgress && (
                  <span className="text-text-muted ml-auto text-[10px]">{getProgress(s.key)}</span>
                )}
              </Link>
            ))}
          </div>
        )}

        {collapsed && (
          <div className="flex flex-1 flex-col items-center gap-1 py-2">
            {allIconLinks.map((s) => (
              <Link
                key={s.key}
                href={s.path}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-base transition-colors hover:bg-gray-100"
                title={s.label}
              >
                {s.icon}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
