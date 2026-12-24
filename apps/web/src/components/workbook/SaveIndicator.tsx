'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import { Badge, Button } from '@rosie/ui/themes'
import { progress, type Page } from '@rosie/workbook'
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
  let draft: Snapshot | undefined
  let waiting: Snapshot | undefined
  let saving = false
  let conflict = false
  let last = target.initial
  function flush() {
    if (conflict) return
    if (draft) {
      waiting = draft
      draft = undefined
    }
    if (saving || !waiting) return
    notify('保存中…')
    const request = save()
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
        // 离开时仍在运行的识别任务不能随笔迹恢复。
        const answers = Object.fromEntries(Object.entries(practice.answers).map(([key,a]) => [key,a?.reading ? {...a,reading:false} : a]))
        const reviews = Object.fromEntries(Object.entries(practice.reviews).filter(([,r])=> !r?.pending))
        const {data:{session}} = await supabase.auth.getSession()
        if (session?.user.id !== target.owner) throw Error('account')
        const {data,error} = await supabase.rpc('save_workbook_page',{
          p_page:target.page.key,p_revision:revision,p_attempt:{...practice,answers,reviews},p_summary:summary,
        })
        if (error || typeof data !== 'number') throw Error('write')
        if (!data) {
          conflict=true
          notify('其他设备已保存新版。本页未覆盖，请保留笔迹后重新打开。')
          return
        }
        revision=data
        wrong=summary.wrong
        if (waiting===item) waiting=undefined
      }
      notify(draft ? '本题作答中' : '已同步')
      if (!draft) onSaved?.(last)
    } catch {
      notify('未保存，请重试')
    } finally { saving=false }
  }
  return {
    stage(item: Snapshot) {
      if (conflict || last===item.practice) return
      const previous = last
      last = item.practice
      // 只浏览题目不重写成绩。笔迹和本地识别结果只替换内存草稿。
      if (!draft && last.answers === previous.answers && last.checked === previous.checked && last.reviews === previous.reviews) {
        if (!waiting) onSaved?.(last)
        return
      }
      draft = item
      // 重新批改已交页时所有题都已标记，仍要确认这次批改的最新快照。
      const checked = last.checked !== previous.checked && (
        Object.keys(last.checked).some(key => last.checked[+key] && !previous.checked[+key]) ||
        item.statuses.every((status,i) => status === '选写' || last.checked[i])
      )
      const reviewed = last.reviews !== previous.reviews &&
        Object.keys(last.reviews).some(key => last.checked[+key] && last.reviews[+key] !== previous.reviews[+key])
      if (last.index !== previous.index || ((checked || reviewed) && !Object.values(last.reviews).some(r=>r?.pending))) flush()
      else if (!waiting) notify('本题作答中')
    },
    flush,
    leaving(e: BeforeUnloadEvent) {
      if (draft || waiting) { flush(); e.preventDefault(); e.returnValue=true }
    },
  }
}

export function SaveIndicator({target,practice,statuses,onSaved}: Snapshot & {target:Target;onSaved?:(practice:Practice)=>void}) {
  const [label,setLabel] = useState(target.revision ? '已同步' : '切题时保存')
  const [writer] = useState(() => queue(target,setLabel,onSaved))
  const latest = useRef(statuses)
  useEffect(() => { latest.current=statuses },[statuses])
  useEffect(() => { writer.stage({practice,statuses:latest.current}) },[writer,practice])
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) writer.flush() }
    document.addEventListener('visibilitychange',onVisibility)
    window.addEventListener('beforeunload',writer.leaving)
    window.addEventListener('pagehide',writer.flush)
    return () => {
      document.removeEventListener('visibilitychange',onVisibility)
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
