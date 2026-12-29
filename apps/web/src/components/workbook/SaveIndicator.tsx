'use client'

import { capturePracticeGain } from '@rosie/rewards/practice-gains'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { refreshSessionStore, supabase } from '@rosie/core'
import { Badge, Button } from '@rosie/ui/themes'
import { bookByPage, progress, type Page } from '@rosie/workbook'
import type { Sheet } from '../workbook-preview/sheets'
import { canAutoCheck, selfMarked, type Practice, type Status } from '../workbook-preview/practice'

export type Target = {
  owner: string
  storageKey?: string
  page: Page
  revision: number
  initial: Practice
  wrong: number[]
}

type Snapshot = {practice: Practice; statuses: Status[]}
export type WorkbookSaveHandle = {
  readonly owner: string
  readonly revision: number
  saveBeforeSwitch: () => Promise<'saved' | 'conflict' | 'failed'>
}

// 从答题页立即返回书架时，等离开页面触发的最后一次写入结束再读进度。
const pending = new Map<string, Set<Promise<void>>>()
export function waitForWorkbookSave(owner: string) {
  return Promise.all(pending.get(owner) ?? [])
}

export function workbookRewardKind(sheet: Sheet, i: number) {
  const q = sheet.questions[i]
  return q.daily ? 'word:' + q.daily.word
    : q.stroke || q.readingControl || (sheet.readingPage && !q.open) ||
      q.fields.some(field => field.options || field.kind === 'choice') ? 'choice'
    : q.languageTask?.startsWith('组词') ? 'choice'
    : q.open || q.region ? 'sentence' : 'write'
}

export function chineseAnswers(sheet: Sheet, practice: Practice, statuses: Status[]) {
  const answers: Record<number, string> = {}
  statuses.forEach((status, i) => {
    const q = sheet.questions[i]
    const review = practice.reviews[i]
    if (status !== '答对了' || !practice.checked[i] || review?.manualId || selfMarked(review) ||
        q.guide || q.reviewOnly || q.selfOnly || review?.skipped) return
    answers[i] = workbookRewardKind(sheet,i)
  })
  return { cloudAnswers: answers }
}

function queue(target: Target, sheet: Sheet | undefined, notify:(label:string)=>void, onSaved?: (practice: Practice)=>void) {
  let revision = target.revision
  let wrong = target.wrong
  let draft: Snapshot | undefined
  let waiting: Snapshot | undefined
  let saving = false
  let conflict = false
  let last = target.initial
  let persisted = target.initial
  let scratchTimer: ReturnType<typeof setTimeout> | undefined
  function flush() {
    clearTimeout(scratchTimer)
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
        const summary = progress(statuses,practice.checked,practice.mathReview?.wrong ?? wrong)
        if (practice.accumulation) summary.accumulation = practice.accumulation.scores
        // 离开时仍在运行的识别任务不能随笔迹恢复。
        const answers = Object.fromEntries(Object.entries(practice.answers).map(([key,a]) => [key,a?.reading ? {...a,reading:false} : a]))
        const reviews = Object.fromEntries(Object.entries(practice.reviews).filter(([,r])=> !r?.pending))
        const {data:{session}} = await supabase.auth.getSession()
        if (session?.user.id !== target.owner) throw Error('account')
        const rewards = target.page.accumulation && practice.accumulation
          ? { cloudAnswers: practice.accumulation.cloudAnswers }
          : sheet && bookByPage.get(target.page.key)?.subject === '语文' ? chineseAnswers(sheet,practice,statuses) : {}
        const page = target.storageKey ?? target.page.key
        const attempt = {...practice,answers,reviews,...rewards}
        const math = !sheet && bookByPage.get(target.page.key)?.subject === '数学'
        const indices = math ? statuses.flatMap((status,i) =>
          status === '答对了' && practice.checked[i] && !reviews[i]?.self &&
          (!persisted.checked[i] || persisted.reviews[i] !== practice.reviews[i]) ? [i] : []) : []
        const gain = capturePracticeGain(target.owner, math ? 'math' : 'chinese', 'workbook')
        let data: unknown
        if (indices.length) {
          const response = await fetch('/api/workbook/math', {
            method:'POST', headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
            body:JSON.stringify({page:target.page.key,revision,attempt,summary,indices}),
          })
          if (!response.ok) throw Error('grade')
          data = await response.json()
        } else {
          const result = await supabase.rpc('save_workbook_page',{
            p_page:page,p_revision:revision,p_attempt:attempt,p_summary:summary,
          })
          if (result.error) throw result.error
          data = result.data
        }
        if (typeof data !== 'number') throw Error('write')
        if (!data) {
          conflict=true
          notify('其他设备已保存新版。本页未覆盖，请保留笔迹后重新打开。')
          return
        }
        revision=data
        const cloud = 'cloudAnswers' in rewards && rewards.cloudAnswers &&
          Object.keys(rewards.cloudAnswers).some(key => !persisted.checked[+key] ||
            persisted.reviews[+key] !== practice.reviews[+key] || persisted.answers !== practice.answers)
        persisted = practice
        if (indices.length || cloud) {
          gain('workbook:'+page+':'+revision)
          void Promise.allSettled(['calc_wallet','spirit_pets'].map(key => refreshSessionStore(key,target.owner)))
        }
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
    owner: target.owner,
    get revision() { return revision },
    stage(item: Snapshot) {
      if (conflict || last===item.practice) return
      const previous = last
      last = item.practice
      if (last.scratch !== previous.scratch && last.answers === previous.answers && last.checked === previous.checked) {
        draft = item
        clearTimeout(scratchTimer)
        scratchTimer = setTimeout(flush,1500)
        if (!waiting) notify('草稿待同步')
        return
      }
      if (!sheet) {
        draft = item
        if (last.index !== previous.index || last.checked !== previous.checked ||
          last.mathReview !== previous.mathReview) flush()
        else if (!waiting) notify('本题作答中')
        return
      }
      // 只浏览题目不重写成绩。笔迹和本地识别结果只替换内存草稿。
      if (!draft && last.answers === previous.answers && last.checked === previous.checked && last.reviews === previous.reviews) {
        if (!waiting) onSaved?.(last)
        return
      }
      draft = item
      // 重新批改已交页时所有题都已标记，仍要确认这次批改的最新快照。
      const checked = last.checked !== previous.checked && (
        (last.checked[last.index] && canAutoCheck(sheet.questions[last.index]) && last.answers !== previous.answers) ||
        Object.keys(last.checked).some(key => last.checked[+key] && !previous.checked[+key]) ||
        item.statuses.every((status,i) => status === '选写' || last.checked[i])
      )
      const reviewed = last.reviews !== previous.reviews &&
        Object.keys(last.reviews).some(key => last.checked[+key] && last.reviews[+key] !== previous.reviews[+key])
      if (last.index !== previous.index || ((checked || reviewed) && !Object.values(last.reviews).some(r=>r?.pending))) flush()
      else if (!waiting) notify('本题作答中')
    },
    flush,
    async saveBeforeSwitch(): ReturnType<WorkbookSaveHandle['saveBeforeSwitch']> {
      flush()
      await waitForWorkbookSave(target.owner)
      if (conflict) return 'conflict'
      return draft || waiting || saving ? 'failed' : 'saved'
    },
    leaving(e: BeforeUnloadEvent) {
      if (draft || waiting) { flush(); e.preventDefault(); e.returnValue=true }
    },
  }
}

export function SaveIndicator({target,sheet,practice,statuses,onSaved,saveRef}: Snapshot & {
  target:Target; sheet?:Sheet; onSaved?:(practice:Practice)=>void; saveRef?:Ref<WorkbookSaveHandle>
}) {
  const [label,setLabel] = useState(target.revision ? '已同步' : '切题时保存')
  const [writer] = useState(() => queue(target,sheet,setLabel,onSaved))
  useImperativeHandle(saveRef, () => writer, [writer])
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
