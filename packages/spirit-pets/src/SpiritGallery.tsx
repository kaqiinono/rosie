'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, RadioCards, Switch } from '@rosie/ui/themes'
import { asPet, asStage, levels, spirits, type Spirit } from './catalog'
import { progressFor, type Experience, type PetId, type Stage } from './growth'
import { SpiritAvatar } from './SpiritAvatar'
import { SpiritMotion } from './SpiritMotion'

// 横向切换时只移动这一排，不改变整个页面的滚动位置。
function Rail({ active, children }: { active: string | number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = ref.current
    if (!row) return
    function reveal() {
      const selected = row?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      if (!row || !selected) return
      const item = selected.getBoundingClientRect()
      const bounds = row.getBoundingClientRect()
      if (item.left < bounds.left + 3 || item.right > bounds.right - 3) {
        row.scrollLeft += item.left - bounds.left + (item.width - bounds.width) / 2
      }
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(row)
    return () => observer.disconnect()
  }, [active])
  return <div ref={ref} className="min-w-0 overflow-x-auto p-1">{children}</div>
}

type GalleryProps = {
  pet: Spirit
  experience: Experience
  stage: Stage
  placement?: ReactNode
  previewTools?: ReactNode
  peak?: number
  previewAll?: boolean
  nicknames?: Partial<Record<PetId, string>>
  suspended: boolean
  sequence: boolean
  setSequence: (value: boolean) => void
  onPet: (id: PetId) => void
  onStage: (stage: Stage) => void
  onMode?: (transparent: boolean) => void
  children: ReactNode
}

export function SpiritGallery({
  pet, experience, stage: selected, placement, previewTools, peak, previewAll = false, nicknames, suspended, sequence, setSequence,
  onPet, onStage, onMode, children,
}: GalleryProps) {
  const viewer = useRef<HTMLDivElement>(null)
  const actual = progressFor(experience[pet.id] ?? 0).stage
  const last = previewAll ? 8 : asStage(peak ?? actual)
  const stage = selected > last ? actual : selected
  const pose = pet.stages[stage - 1]
  const previewing = actual !== stage
  const previous = useRef({ id: pet.id, actual })

  useEffect(() => {
    const evolved = previous.current.id === pet.id && actual > previous.current.actual
    previous.current = { id: pet.id, actual }
    if (evolved && viewer.current && viewer.current.getBoundingClientRect().top < 55) {
      viewer.current.scrollIntoView({ block: 'start' })
    }
  }, [pet.id, actual])

  return (
    <section className="min-w-0 space-y-3 sm:space-y-4" aria-label="灵宠图鉴">
      <Rail active={pet.id}>
        <RadioCards.Root
          columns={{ initial: 'repeat(7, 78px)', sm: '7' }} gap="2" size="1" color="teal"
          aria-label="选择灵宠" value={pet.id} onValueChange={v => {
            setSequence(false)
            onPet(asPet(v))
          }}
        >
          {spirits.map(item => {
            const total = experience[item.id]
            const level = progressFor(total ?? 0).stage
            return (
              <RadioCards.Item key={item.id} value={item.id} aria-label={`${item.name} · ${nicknames?.[item.id] ?? item.nick}`}>
                <span className="flex w-full min-w-0 flex-col items-center justify-center gap-1 text-center lg:flex-row lg:gap-2 lg:text-left">
                  <SpiritAvatar id={item.id} stage={previewAll && total === null ? asStage(item.cover + 1) : level} size={54} />
                  <span>
                    <span className="block whitespace-nowrap text-sm font-bold">{item.name}</span>
                    <span className="text-text-secondary block whitespace-nowrap text-xs">
                      {total === null ? item.nick : `Lv.${level}`}
                    </span>
                  </span>
                </span>
              </RadioCards.Item>
            )
          })}
        </RadioCards.Root>
      </Rail>

      {previewTools && <div ref={viewer} className="scroll-mt-20">{previewTools}</div>}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(340px,1fr)]">
        <StickerCard size="none" className="min-w-0 overflow-hidden">
          <div ref={previewTools ? undefined : viewer} className="scroll-mt-20">
            {placement ?? (
              <SpiritMotion
                key={pet.id + stage} pet={pet} stage={stage} suspended={suspended}
                playNext={sequence && last > 1 ? () => onStage(stage === last ? 1 : asStage(stage + 1)) : undefined}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 sm:px-5 sm:pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge color={previewing ? 'violet' : 'teal'} size="2" radius="full">
                  {previewing ? previewAll ? '试看 ' : '回看 ' : ''}Lv.{stage}
                </Badge>
                <h2 className="text-lg font-bold">{pose.name}</h2>
              </div>
              <p className="text-text-secondary mt-1 text-sm">{pose.action}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {previewing && (
                <Button size="2" color="gray" variant="soft" onClick={() => {
                  setSequence(false)
                  onStage(actual)
                }}>回到 Lv.{actual}</Button>
              )}
              {onMode && <Button size="2" variant="soft" color="teal" onClick={() => {
                setSequence(false)
                onMode(!placement)
              }}>{placement ? '看场景动画' : '透明试放'}</Button>}
            </div>
          </div>
        </StickerCard>
        {children}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-1">
          <h2 className="text-base font-bold wrap-anywhere">{nicknames?.[pet.id] ?? pet.nick}的八个成长瞬间</h2>
          {!placement && last > 1 && (
            <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
              <Switch size="2" color="teal" checked={sequence} onCheckedChange={setSequence} />
              {last === 8 ? '连播八阶' : '连播已解锁'}
            </label>
          )}
        </div>
        <Rail active={pet.id + stage}>
          <RadioCards.Root
            columns={{ initial: 'repeat(8, 92px)', md: '8' }} gap="2" size="1" color="teal"
            value={String(stage)} aria-label="预览成长形态"
            onValueChange={v => {
              setSequence(false)
              onStage(asStage(v))
              if (viewer.current && viewer.current.getBoundingClientRect().top < 55) {
                viewer.current.scrollIntoView({ block: 'start' })
              }
            }}
          >
            {levels.map(level => {
              const locked = level > last
              const name = locked ? '待解锁' : pet.stages[level - 1].name
              return (
                <RadioCards.Item key={level} value={String(level)} disabled={locked} aria-label={`Lv.${level} ${name}`}>
                  <span className="flex w-full flex-col items-center gap-1 text-center text-xs font-bold">
                    <span className={level === actual ? 'text-teal-800' : 'text-text-secondary'}>
                      Lv.{level} {level === actual && experience[pet.id] !== null && '· 当前'}
                    </span>
                    {locked ? (
                      <span aria-hidden className="grid h-[66px] place-items-center text-3xl">？</span>
                    ) : <SpiritAvatar id={pet.id} stage={level} size={66} />}
                    <span className="whitespace-nowrap text-sm">{name}</span>
                  </span>
                </RadioCards.Item>
              )
            })}
          </RadioCards.Root>
        </Rail>
        <p className="text-text-secondary px-1 pt-1 text-sm">
          {previewAll ? '点选形态自由试看。' : '可回看已解锁的形态。'}每次练习最多进化一级，最高 Lv.8。
        </p>
      </div>
    </section>
  )
}
