'use client'

import { useState } from 'react'
import { refreshSessionStore, type CompanionPreferences } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import { Button, Checkbox, Spinner } from '@rosie/ui/themes'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { spiritRequest } from '@/lib/spirit-pets/request'

const labels = { follow:'始终使用随行伙伴', actions:'答题动作反馈', speech:'鼓励气泡', streaks:'连对庆祝',
  evolution:'自动播放升级仪式', daily:'今日计划完成庆祝与纪念卡', reduce:'减少动画（系统开启时始终减少）' }
const modes = { quiet:'安静陪伴', lively:'活泼陪伴', off:'关闭陪伴' }

export function CompanionSettings({ owner }: { owner: string }) {
  const { state,error,refresh } = useSpiritPets()
  if (!state) return error ? <Button onClick={() => void refresh()}>重新读取陪伴设置</Button> : <Spinner />
  return <PreferenceForm owner={owner} prefs={state.preferences} />
}
function PreferenceForm({ owner, prefs }: { owner: string; prefs: CompanionPreferences }) {
  const [draft,setDraft] = useState<CompanionPreferences>()
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const current = draft ?? prefs
  async function save() {
    setBusy(true)
    try {
      await spiritRequest(owner,'celebration',{ kind:'settings',prefs:current })
      await refreshSessionStore('spirit_pets',owner)
      setDraft(undefined)
      setNotice('陪伴偏好已保存。')
    } catch { setNotice('暂时无法确认设置，请重试。') }
    finally { setBusy(false) }
  }
  return <StickerCard className="grid gap-3">
    <h2 className="text-xl font-bold">学习陪伴</h2>
    <div className="flex flex-wrap gap-2">{(Object.keys(modes) as (keyof typeof modes)[]).map(mode =>
      <Button key={mode} disabled={busy} aria-pressed={current.mode === mode}
        variant={current.mode === mode ? 'solid' : 'soft'} onClick={() => {
          setDraft({ ...current,mode }); setNotice('')
        }}>{modes[mode]}</Button>)}</div>
    <p className="text-text-secondary text-sm">安静模式只在连对、订正和完成时庆祝。关闭陪伴仍会自动成长，升级仪式单独控制。</p>
    {(Object.keys(labels) as (keyof typeof labels)[]).map(k =>
      <label key={k} className="flex items-center gap-2">
        <Checkbox size="3" checked={current[k]} disabled={busy || (current.mode === 'off' && k !== 'evolution' && k !== 'reduce')}
          onCheckedChange={v => { setDraft({ ...current,[k]:v === true }); setNotice('') }} />{labels[k]}
      </label>)}
    <Button size="3" loading={busy} disabled={!draft || busy} onClick={() => void save()}>保存陪伴偏好</Button>
    {notice && <p role="status">{notice}</p>}
  </StickerCard>
}
