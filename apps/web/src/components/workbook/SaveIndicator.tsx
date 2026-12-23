'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import { Badge, Button } from '@rosie/ui/themes'
import { bookByPage, progress, type Page } from '@rosie/workbook'
import { type Practice, type Status } from '../workbook-preview/practice'

export type Target = {
  owner: string
  page: Page
  revision: number
  initial: Practice
  wrong: number[]
}

type Snapshot = {practice: Practice; statuses: Status[]}

// 从答题页立即返回书架时，等离开页面触发的最后一次写入结束再读进度。
const pending = new Map<string, Set<Promise<void>>>()
export function waitForWorkbookSave(owner: string) {
  return Promise.all(pending.get(owner) ?? [])
}

function queue(target: Target, notify:(label:string)=>void, onSaved?: (practice: Practice)=>void) {
  let revision = target.revision
  let wrong = target.wrong
  let waiting: Snapshot | undefined
  let saving = false
  let conflict = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = target.initial
  function flush() {
    if (saving || conflict || !waiting) return
    clearTimeout(timer)
    const request = save()
    if (!bookByPage.get(target.page.key)?.continuous) return
    const writes = pending.get(target.owner) ?? new Set<Promise<void>>()
    pending.set(target.owner,writes)
    writes.add(request)
    void request.finally(() => {
      writes.delete(request)
      if (!writes.size) pending.delete(target.owner)
    })
  }
  async function save() {
    saving=true
    try {
      while (waiting) {
        const item: Snapshot = waiting
        const {practice,statuses} = item
        const summary = progress(statuses,practice.checked,wrong)
        const {data:{session}} = await supabase.auth.getSession()
        if (session?.user.id !== target.owner) throw Error('account')
        const {data,error} = await supabase.rpc('save_workbook_page',{
          p_page:target.page.key,p_revision:revision,p_attempt:practice,p_summary:summary,
        })
        if (error || typeof data !== 'number') throw Error('write')
        if (!data) {
          conflict=true
          notify('其他设备已保存新版。本页未覆盖，请保留笔迹后重新打开。')
          return
        }
        revision=data
        if (waiting===item) waiting=undefined
      }
      notify('已同步')
      onSaved?.(last)
    } catch {
      notify('未保存，请重试')
    } finally { saving=false }
  }
  return {
    stage(item: Snapshot) {
      if (conflict || last===item.practice) return
      // Browsing an older page must not replace its stored score with a new calculation.
      if (target.initial.priorSummary && item.practice.answers === target.initial.answers &&
          item.practice.checked === target.initial.checked && item.practice.reviews === target.initial.reviews) {
        onSaved?.(item.practice)
        return
      }
      last=item.practice
      clearTimeout(timer)
      // Do not restore a spinner for an inference job that died with its tab.
      const answers = Object.fromEntries(Object.entries(last.answers).map(([key,a]) => [key,a?.reading ? {...a,reading:false} : a]))
      const reviews = Object.fromEntries(Object.entries(last.reviews).filter(([,r])=> !r?.pending))
      wrong=progress(item.statuses,last.checked,wrong).wrong
      waiting = { ...item,practice:{ ...last,answers,reviews } }
      notify('保存中…')
      timer=setTimeout(flush,650)
    },
    flush,
    leaving(e: BeforeUnloadEvent) {
      if (waiting) { void flush(); e.preventDefault(); e.returnValue=true }
    },
  }
}

export function SaveIndicator({target,practice,statuses,onSaved}: Snapshot & {target:Target;onSaved?:(practice:Practice)=>void}) {
  const [label,setLabel] = useState(target.revision ? '已同步' : '自动保存')
  const [writer] = useState(() => queue(target,setLabel,onSaved))
  const latest = useRef(statuses)
  useEffect(() => { latest.current=statuses },[statuses])
  useEffect(() => { writer.stage({practice,statuses:latest.current}) },[writer,practice])
  useEffect(() => {
    window.addEventListener('beforeunload',writer.leaving)
    window.addEventListener('pagehide',writer.flush)
    return () => {
      window.removeEventListener('beforeunload',writer.leaving)
      window.removeEventListener('pagehide',writer.flush)
      void writer.flush()
    }
  },[writer])
  return <div className="flex flex-wrap items-center gap-2" role="status">
    <Badge color={label.includes('未') ? 'red' : 'teal'}>{label}</Badge>
    {label.includes('重试') && <Button size="1" onClick={writer.flush}>重试</Button>}
  </div>
}
