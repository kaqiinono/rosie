'use client'

import Image from 'next/image'
import { StickerCard } from '@rosie/ui'
import { Spinner } from '@rosie/ui/themes'
import { lazy, Suspense, useId, useState } from 'react'
import { useAuth } from '@rosie/core'
import { homeIllustrations } from './home/homeIllustrations'

const HomeStatsGrid = lazy(() => import('./HomeStatsGrid'))

export default function HomeStatsPanel() {
  const { user } = useAuth()
  const [expanded, setExpanded] = useState(false)
  const panelId = useId()
  if (!user) return null

  return (
    <StickerCard as="section" size="none" elevation="sm">
      <button // native-ok: 整行展开学习概览，含图标、标题和说明
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-3xl px-3.5 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 sm:px-4"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-50">
          <Image
            src={homeIllustrations.progress}
            alt=""
            width={34}
            height={34}
            unoptimized
          />
        </span>
        <span className="grid min-w-0 grow gap-0.5 sm:flex sm:items-baseline sm:gap-3">
          <span className="text-text-primary text-[15px] leading-tight font-black">
            学习概览
          </span>
          <span className="text-text-secondary text-xs leading-snug font-semibold">
            查看各科进度
          </span>
        </span>
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-900"
        >
          <span
            className={`size-2 rounded-[1px] border-r-2 border-b-2 border-current transition-transform motion-reduce:transition-none ${expanded ? 'mt-1 -rotate-135' : '-mt-1 rotate-45'}`}
          />
        </span>
      </button>

      <div id={panelId} hidden={!expanded}>
        {expanded && (
          <div className="px-3.5 pb-3.5 sm:px-4">
            <Suspense
              fallback={
                <div
                  role="status"
                  className="text-text-secondary flex items-center gap-2 py-3 text-sm"
                >
                  <Spinner />
                  正在加载学习概览…
                </div>
              }
            >
              <HomeStatsGrid />
            </Suspense>
          </div>
        )}
      </div>
    </StickerCard>
  )
}
