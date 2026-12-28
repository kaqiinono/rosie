'use client'

import { useId, useState, type ReactNode } from 'react'
import { Apple, ChevronDown, File, Grid2X2, Grip, NotebookPen, Pencil, Trash2 } from 'lucide-react'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, IconButton, Select } from '@rosie/ui/themes'
import './plan-scratch.css'

const paperTypes = [
  { id: 'dots', label: '点阵', Icon: Grip },
  { id: 'grid', label: '方格', Icon: Grid2X2 },
  { id: 'blank', label: '白纸', Icon: File },
]

type Props = {
  title: string
  children: ReactNode
  surface: ReactNode
  toolbar: ReactNode
  collapsedAction?: ReactNode
  onClear: () => void
}

export default function PlanScratchWorkspace({ title, children, surface, toolbar, collapsedAction, onClear }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [paper, setPaper] = useState('dots')
  const questionId = useId()
  const parts = title.match(/^(.+?)\s+·\s+(.+)$/)
  const name = parts?.[2] ?? title
  const source = parts?.[1]?.replace(/^(例题|练习)(\d)/, '$1 $2')

  return (
    <div className="plan-scratch bg-kid-paper text-text-primary absolute inset-0 flex">
      <StickerCard
        as="article"
        size="none"
        id={questionId}
        data-scratch-question=""
        className={collapsed ? 'hidden' : 'plan-scratch-question flex min-h-0 min-w-0 flex-col overflow-hidden'}
      >
        <div className="plan-scratch-heading flex shrink-0 items-center gap-2">
          {name.includes('苹果') ? (
            <span className="plan-scratch-apple relative mr-1 ml-2 shrink-0" aria-hidden="true">
              <Apple className="size-full fill-red-400" strokeWidth={1.8} />
            </span>
          ) : (
            <span className="shrink-0"><LearningIcon name="calculator" size={38} /></span>
          )}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="min-w-0 leading-snug font-bold wrap-anywhere">{name}</h2>
            {source && <Badge color="yellow" size={{ initial: '2', lg: '3' }} radius="full" highContrast>{source}</Badge>}
          </div>
          <IconButton
            type="button"
            color="gray"
            variant="ghost"
            size="3"
            className="min-h-11 min-w-11 shrink-0"
            title="收起题目"
            aria-label="收起题目"
            aria-expanded
            aria-controls={questionId}
            onClick={() => setCollapsed(true)}
          >
            <ChevronDown size={24} strokeWidth={3} />
          </IconButton>
        </div>
        {children}
      </StickerCard>

      <StickerCard
        as="section"
        aria-label="我的草稿纸"
        size="none"
        elevation="flat"
        className="plan-scratch-paper relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        <div className="plan-scratch-paper-heading flex shrink-0 flex-wrap items-center gap-2" data-collapsed={collapsed}>
          {collapsed && (
            <Button
              type="button"
              variant="soft"
              color="indigo"
              size="2"
              className="min-h-11 shrink-0"
              aria-expanded={false}
              aria-controls={questionId}
              onClick={() => setCollapsed(false)}
            >
              <NotebookPen aria-hidden size={18} />
              展开题目
            </Button>
          )}
          {collapsed && collapsedAction}
          <h2 className="plan-scratch-paper-title flex min-w-0 items-center gap-2 font-bold whitespace-nowrap">
            <span className="plan-scratch-pencil relative mr-2 shrink-0" aria-hidden>
              <Pencil className="fill-amber-300" size={36} strokeWidth={1.8} />
            </span>
            我的草稿纸
          </h2>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Select.Root value={paper} onValueChange={setPaper} size={{ initial: '2', lg: '3' }}>
              <Select.Trigger radius="large" aria-label="草稿纸样式" className="min-h-11" />
              <Select.Content position="popper" color="indigo">
                {paperTypes.map(({ id, label, Icon }) => (
                  <Select.Item key={id} value={id} className="min-h-11">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <Icon aria-hidden size={18} />{label}
                    </span>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
            <Button
              type="button"
              variant="outline"
              size={{ initial: '2', lg: '3' }}
              radius="large"
              color="gray"
              className="min-h-11"
              aria-label="清空草稿纸"
              title="清空草稿纸，可撤销"
              onClick={onClear}
            >
              <Trash2 size={18} aria-hidden />
              <span className="plan-scratch-clear-label">清空</span>
            </Button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1" data-paper={paper}>
          {surface}
        </div>
        <div className="plan-scratch-tools pointer-events-none absolute inset-x-0 bottom-4 z-30">
          {toolbar}
        </div>
      </StickerCard>
    </div>
  )
}
