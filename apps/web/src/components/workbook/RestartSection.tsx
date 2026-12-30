'use client'

import { useState, type RefObject } from 'react'
import { supabase } from '@rosie/core'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { progressKey, type Page, type RecordRow } from '@rosie/workbook'
import type { WorkbookSaveHandle } from './SaveIndicator'

type Props = {
  pages: Page[]
  disabled?: boolean
} & ({
  current: Page
  records?: RecordRow[]
  saveRef: RefObject<WorkbookSaveHandle | null>
  singlePage?: boolean
  shelf?: never
} | {
  shelf: { owner: string }
  records: RecordRow[]
  current?: never
  saveRef?: never
  singlePage?: never
})

export default function RestartSection({current,pages,records,saveRef,disabled,singlePage,shelf}:Props) {
  const [open,setOpen] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const first = pages[0]
  if (!first || first.accumulation) return null
  const saved = new Map(records?.map(row => [row.page_key,row]))
  if (pages.some(p => p.key !== current?.key && !saved.get(p.key)?.summary.done)) return null

  async function restart() {
    const writer = saveRef?.current
    const owner = shelf?.owner ?? writer?.owner
    if (!owner || busy || disabled) return
    setBusy(true)
    setError('')
    try {
      const status = writer ? await writer.saveBeforeSwitch() : 'saved'
      if (writer !== saveRef?.current) return
      if (status !== 'saved') {
        setError(status === 'conflict' ? '其他设备已更新进度，请重新打开练习。' : '本页还没保存好，请稍后重试。')
        return
      }
      const {error} = await supabase.rpc('restart_workbook_section',{
        p_owner:owner,
        p_pages:pages.map(p => ({
          page_key:progressKey(p.key),
          revision:p.key === current?.key ? writer?.revision : saved.get(p.key)?.revision,
        })),
      })
      if (error) {
        setError(error.code === '40001' ? '专项进度或开放范围已变化，请重新打开练习。' : '未能开始新一轮，请重新打开练习确认进度。')
        return
      }
      // 同页重练也要重新初始化题面、识别队列和保存版本。
      if (shelf) window.location.assign('/workbook/'+first.key)
      else if (writer === saveRef?.current) window.location.replace('/workbook/'+first.key)
    } catch {
      setError('网络连接中断，请重新打开练习确认进度。')
    } finally {
      setBusy(false)
    }
  }

  if (shelf) return <>
    <Button color="teal" loading={busy} disabled={disabled || busy} onClick={() => void restart()}>再练一轮</Button>
    {error && <p role="alert" className="basis-full text-sm text-red-800">{error}</p>}
  </>
  return <AppDialog presentation="bottom-drawer" title="再练一轮？" open={open} closeDisabled={busy}
    trigger={<Button variant="soft" color="teal" disabled={disabled}>{singlePage ? '重练本页' : '再练一轮'}</Button>}
    onOpenChange={value => { setOpen(value); setError('') }}>
    <p>《{first.group}》{singlePage ? '仅重练第 '+first.page+' 页' : pages.length > 1 ? '重练全部 '+pages.length+' 个开放页' : '重练本组'}，从第一题开始。上一轮的作答和成绩会保留。</p>
    {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
    <div className="mt-4 flex justify-end gap-3">
      <Button variant="soft" color="gray" disabled={busy} onClick={() => setOpen(false)}>取消</Button>
      <Button color="teal" disabled={busy || disabled} onClick={() => void restart()}>{busy ? '正在保存…' : '确认开始'}</Button>
    </div>
  </AppDialog>
}
