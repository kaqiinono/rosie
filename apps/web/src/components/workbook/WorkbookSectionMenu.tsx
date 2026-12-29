'use client'

import { useEffect, useRef, useState, useTransition, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import { AppDialog, ChevronDown, ChevronRight, List, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { resumePage, type Book, type Page, type RecordRow, type Summary } from '@rosie/workbook'
import RestartSection from './RestartSection'
import type { WorkbookSaveHandle } from './SaveIndicator'

type Props = {
  book: Book
  pages: Page[]
  current: Page
  progress: Summary
  records?: RecordRow[]
  saveRef: RefObject<WorkbookSaveHandle | null>
  disabled: boolean
  onOpen: () => void
}

export function useSectionSwitch(current:Page,saveRef:Props['saveRef'],disabled=false) {
  const router = useRouter()
  const [open,setOpen] = useState(false)
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  const [navigating,startNavigation] = useTransition()
  const busy = saving || navigating

  async function go(page:Page,focus?:number) {
    if (busy || disabled) return
    if (page.key === current.key) return setOpen(false)
    setError('')
    setSaving(true)
    const writer = saveRef.current
    const result = await writer?.saveBeforeSwitch()
    if (writer !== saveRef.current) return
    setSaving(false)
    if (result !== 'saved') {
      setError(result === 'conflict' ? '其他设备已保存新版。请保留本页笔迹，重新打开后再切换。' : '本页尚未保存，请检查网络后重新选择。')
      return
    }
    startNavigation(() => router.push('/workbook/'+page.key+(focus===undefined?'':'?q='+focus)))
  }

  const footer = error ? <p role="alert" className="text-red-800">{error}</p> :
    busy ? <p role="status">{saving ? '正在保存本页…' : '正在打开练习…'}</p> : undefined
  return {open,busy,footer,go,setOpen:(next:boolean)=>{setError('');setOpen(next)}}
}

export default function WorkbookSectionMenu({book,pages,current,progress,records,saveRef,disabled,onOpen}:Props) {
  const {open,busy,footer,go,setOpen} = useSectionSwitch(current,saveRef,disabled)
  const [expanded,setExpanded] = useState(current.group)
  const selected = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => selected.current?.scrollIntoView({block:'center'}))
    return () => cancelAnimationFrame(frame)
  }, [open])

  const groups = new Map<string,Page[]>()
  for (const page of pages) {
    if (!groups.has(page.group)) groups.set(page.group,[])
    groups.get(page.group)!.push(page)
  }
  if (groups.size < 2) return null
  const saved = new Map(records?.map(row => [row.page_key,row.summary]))
  saved.set(current.key,progress)

  return <AppDialog title="选择专项" presentation="bottom-drawer" open={open} closeDisabled={busy}
    description="点专项名称继续练习，也可以展开选择页码。"
    trigger={<Button variant="soft" color="teal" disabled={!records || disabled}>
      <List size={16} aria-hidden/>专项
    </Button>}
    onOpenChange={next => {
      if (next) {
        onOpen()
        setExpanded(current.group)
      }
      setOpen(next)
    }}
    footer={footer}>
    <div className="space-y-3">
      {open && records && Array.from(groups,([name,items]) => {
        const active = name === current.group
        const done = items.filter(p => saved.get(p.key)?.done).length
        const first = items[0].page
        const last = items[items.length-1].page
        const range = items.length === 1 ? 'P'+first : last-first+1 === items.length ? 'P'+first+'–'+last : items.length+' 页开放'
        const latest = records.find(row => items.some(p => p.key === row.page_key))
        const destination = active ? current :
          resumePage({...book,pages:items},records,new Set()) ?? items.find(p => p.key === latest?.page_key) ?? items[0]
        const status = done === items.length ? '已完成' : latest || done ? '练习中' : '未开始'
        const showPages = name === expanded
        return <StickerCard key={name} size="sm" tone={active ? 'mint' : 'paper'} className="space-y-2">
          <div className="flex items-center gap-2">
            <Button ref={active ? selected : undefined} variant="ghost" color={active ? 'teal' : 'gray'}
              className="min-w-0 flex-1" style={{height:'auto',minHeight:52,whiteSpace:'normal',justifyContent:'start'}}
              aria-current={active ? 'step' : undefined} disabled={busy || disabled} onClick={() => void go(destination)}>
              <span className="grid gap-1 text-left">
                <strong className="text-base">{name}</strong>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge color={active ? 'teal' : done === items.length ? 'green' : 'gray'}>{active ? '当前专项' : status}</Badge>
                  {range} · 已完成 {done}/{items.length} 页
                  {items.length > 1 && <span>{active ? '当前' : done === items.length ? '回顾' : latest ? '继续' : '开始'} P{destination.page}</span>}
                </span>
              </span>
            </Button>
            {items.length > 1 && <Button variant="soft" size="3" color="gray" aria-expanded={showPages}
              aria-label={name+'选页'} onClick={() => setExpanded(showPages ? '' : name)}>
              选页 {showPages ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}
            </Button>}
          </div>
          {done === items.length && <RestartSection current={current} pages={items} records={records}
            saveRef={saveRef} disabled={busy || disabled}/>}
          {items.length > 1 && showPages && <div className="flex flex-wrap gap-2">
            {items.map(p => {
              const here = p.key === current.key
              const summary = saved.get(p.key)
              return <Button key={p.key} size="3" variant={here ? 'solid' : 'soft'} disabled={busy || disabled}
                aria-current={here ? 'page' : undefined} color={here ? 'teal' : summary?.done ? 'green' : 'gray'}
                onClick={() => void go(p)}>
                P{p.page} {here ? '当前页' : summary?.done ? '已完成' : summary ? summary.complete+'/'+summary.count : ''}
              </Button>
            })}
          </div>}
        </StickerCard>
      })}
    </div>
  </AppDialog>
}
