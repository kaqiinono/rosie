'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState, type ReactNode } from 'react'
import { AppDialog, Check, ChevronRight, Info, Play, StickerCard, Trash2 } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { TodayPlanSyncStatus } from '@rosie/core'
import type { TodayPlanCardModel } from './TodayPlanOverview'

type Props = {
  card: TodayPlanCardModel
  details?: ReactNode
  illustration?: string
  sync: TodayPlanSyncStatus
  waiting: boolean
  resumeHref?: string | null
  onClear?: (button: HTMLButtonElement) => void
  footerDisplay?: string
}

const tones = { calc: 'violet', english: 'mint', math: 'peach', chinese: 'warning' } as const
const cell = 'flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 px-1 text-[13px] font-bold no-underline'

function LessonNote({ card, caption, details }: Pick<Props, 'card' | 'details'> & { caption: string }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={trigger} type="button" variant="ghost" size="1" color="gray"
        className="m-0! h-auto! min-h-8 min-w-0 flex-1 justify-start! gap-1! px-1! py-0!"
        onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`查看${card.label}计划详情，${caption}`}
      >
        <span className="truncate text-xs">{caption}</span>
        <Info size={13} aria-hidden className="shrink-0" />
      </Button>
      <AppDialog title={card.label + ' · 今日计划'} open={open} onOpenChange={setOpen}
        returnFocusRef={trigger} presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
        footer={card.href && <div><Button asChild><Link href={card.href}>进入{card.label}</Link></Button></div>}>
        <p className="text-text-primary text-sm leading-relaxed wrap-anywhere">{card.subtitle}</p>
        {open && details && <div className="mt-3">{details}</div>}
      </AppDialog>
    </>
  )
}

export function HomePlanCard({ card, details, illustration, sync, waiting, resumeHref, onClear, footerDisplay }: Props) {
  const { label, done, total, allDone, tone } = card
  const loading = card.loading
  const hasCount = typeof done === 'number' && total !== null && total > 0
  const pct = Math.min(100, Math.max(0, card.pct))
  const checkIn = card.homeworkChecked
  const showNote = card.subtitle && !loading && !checkIn && !(hasCount && card.subtitleRepeatsProgress)
  // Use the same detail trigger even when a short or redundant note would normally be hidden.
  const drawer = !loading && Boolean(details || (showNote && card.subtitle.length > (sync === 'none' ? 9 : 5)))
  const noteCaption = showNote ? card.subtitle : card.key === 'math' ? '题目列表' : '单词列表'
  // The stretched link covers the matching caption without a duplicate focus target.
  const match = !onClear && footerDisplay
  const repeated = match ? match === 'flex' ? 'sr-only' : 'md:sr-only' : ''
  const note = waiting ? '成绩待确认' : loading ? '正在读取…' : checkIn ? '作业已打卡'
    : allDone ? '已完成' : !card.href ? '暂无计划' : done === 0 ? '开始练习' : '去练习'

  const summary = (
    <div className="flex min-h-[56px] flex-col justify-center gap-1.5 px-2.5 py-2 md:gap-2 md:px-3 md:py-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">
        {illustration && <Image src={illustration} alt="" width={24} height={24} unoptimized
          className="size-5 min-[360px]:size-6 lg:size-7" />}
        <span className="text-sm font-black min-[360px]:text-[15px] lg:text-base">{label}</span>
        {loading ? (
          <span className="ml-auto h-4 w-10 animate-pulse rounded-lg bg-black/10 motion-reduce:animate-none" role="status">
            <span className="sr-only">正在读取进度</span>
          </span>
        ) : hasCount ? (
          <span className="ml-auto whitespace-nowrap text-xs font-semibold tabular-nums lg:text-sm">
            <strong className="text-lg leading-none font-black lg:text-xl">{done}</strong>/{total}{card.unit}
          </span>
        ) : allDone ? (
          <Check size={17} className="ml-auto" aria-hidden />
        ) : null}
      </div>
      {(hasCount || allDone || loading) && (
        <div className="h-1.5 overflow-hidden rounded-full bg-black/10" role="progressbar"
          aria-label={label + '进度'} aria-valuenow={loading ? undefined : Math.floor(pct)}>
          <div className="h-full rounded-full transition-[width] motion-reduce:transition-none"
            style={{ background: tone.bar, width: loading ? '0%' : pct + '%' }} />
        </div>
      )}
      {((showNote && !drawer) || sync !== 'none' || allDone) && (
        <div className="flex flex-wrap items-center justify-between gap-x-1 text-[11px] leading-4 font-semibold lg:text-xs">
          {showNote && !drawer && <span className="wrap-anywhere">{card.subtitle}</span>}
          {allDone && !waiting && <span className={repeated}>{note}</span>}
          {sync !== 'none' && <span className={waiting ? repeated : sync === 'unsynced' ? 'text-amber-900' : 'text-emerald-800'}>
            {waiting ? '成绩待确认' : sync === 'unsynced' ? '未备份' : '已备份'}
          </span>}
        </div>
      )}
    </div>
  )

  const caption = match && (
    <span aria-hidden={!!card.href} className={footerDisplay + ' pointer-events-none min-h-11 items-center justify-center gap-1 border-t bg-white/40 text-[13px] font-bold'}
      style={{ borderColor: tone.idleBorder }}>
      {allDone && !waiting && <Check size={15} aria-hidden />}
      {note}
      {!allDone && !waiting && !loading && card.href && <ChevronRight size={15} aria-hidden />}
    </span>
  )
  const bodyClass = 'flex min-w-0 flex-1 flex-col justify-center text-inherit no-underline focus-visible:outline-2 focus-visible:-outline-offset-2'
  return (
    <StickerCard as="article" tone={allDone ? 'success' : tones[card.key]} radius="md" size="none"
      elevation="sm" className="relative flex min-w-0 flex-col overflow-hidden"
      style={{ color: allDone ? '#116940' : tone.label, background: tone.idleBg, borderColor: tone.idleBorder, boxShadow: tone.idleShadow }}>
      {card.href ? (
        <Link href={card.href} className={bodyClass + ' after:absolute after:inset-0 hover:bg-white/30'}>
          {summary}
        </Link>
      ) : <div className={bodyClass}>{summary}</div>}
      {drawer && <div className="relative flex min-w-0 px-1.5">
        <LessonNote card={card} caption={noteCaption} details={details} />
      </div>}
      {caption}
      {onClear && (
        <div className="relative flex items-stretch border-t bg-white/50" style={{ borderColor: tone.idleBorder }}>
          {resumeHref && (
            <Link href={resumeHref} className={cell + ' hover:bg-white/60'} style={{ color: tone.label }}
              aria-label={`继续${label}练习`}><Play size={13} aria-hidden />继续</Link>
          )}
          {/* native-ok: 分段操作栏使用同宽的整格点击区域，和旁边的继续链接共用边线。 */}
          <button type="button" className={cell + ' cursor-pointer text-rose-800 hover:bg-rose-50'}
            style={{ borderLeft: resumeHref ? '1px solid ' + tone.idleBorder : undefined }}
            aria-label={`清除${label}暂存`} onClick={(event) => onClear(event.currentTarget)}>
            <Trash2 size={14} aria-hidden />{resumeHref ? '清除' : '清除暂存'}
          </button>
        </div>
      )}
    </StickerCard>
  )
}
