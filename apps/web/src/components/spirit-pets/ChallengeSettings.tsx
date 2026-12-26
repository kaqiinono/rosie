'use client'

import { useEffect, useRef, useState } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, Spinner, TextField } from '@rosie/ui/themes'
import { subjectNames, type Subject } from '@/lib/spirit-pets'
import { fields, sources, subjects, scopeLabel, type Catalog, type Estimate, type Field,
  type Option, type Rule, type Settings } from '@/lib/spirit-pets/challenge-rules'
import { spiritRequest } from '@/lib/spirit-pets/request'
import { ParentPin } from './ShopControls'

const sourceFields: Record<string, Field[]> = {
  strategy:['strategy'], lesson:['lesson','section','stars','problem'], workbook:['workbook','page'],
  words:['stage','unit','wordKind'], houhai:['houhai','grammarKind'], cambridge:['cambridge','grammarKind'],
  chars:['book','cnUnit','cnLesson','cnKind'], special:['book','cnUnit','cnLesson','special'],
  review:['book','cnUnit','cnLesson','review'],
}
const parents: Partial<Record<Field,Field>> = { problem:'lesson',page:'workbook',unit:'stage',cnLesson:'book' }

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter(v => v !== value) : [...values,value]
}

function Filter({ field, options, rule, change }: {
  field: Field; options: Option[]; rule: Rule; change: (next: Rule) => void
}) {
  const [query,setQuery] = useState('')
  const [limit,setLimit] = useState(30)
  const selected = rule.filters[field] ?? []
  const parent = parents[field]
  const allowed = parent && rule.filters[parent]
  const visible = options.filter(o => (!allowed?.length || !o.parent || allowed.includes(o.parent)) &&
    o.label.toLowerCase().includes(query.trim().toLowerCase()))
  const single = field === 'strategy'
  function update(ids: string[]) {
    const filters = { ...rule.filters,[field]:ids }
    for (const [child,key] of Object.entries(parents)) if (key === field) delete filters[child as Field]
    change({ ...rule,filters })
  }
  return <details className="py-1">
    <summary className="cursor-pointer font-bold">{fields[field]}　<span className="text-sm text-text-secondary">
      {selected.length ? single ? options.find(o => o.id === selected[0])?.label ?? '策略已移除'
        : '已选 ' + selected.length : single ? '跟随当前启用策略' : '全部'}</span></summary>
    <div className="mt-3 grid gap-2">
      {options.length > 12 && <TextField.Root aria-label={'查找' + fields[field]} placeholder="输入名称或编号查找"
        value={query} onChange={e => { setQuery(e.target.value); setLimit(30) }} />}
      <div className="flex flex-wrap gap-2">
        <Button size="1" variant="soft" onClick={() => update([])}>{single ? '跟随当前启用策略' : '不限范围'}</Button>
        {!single && !!visible.length && visible.length <= 2000 &&
          <Button size="1" variant="outline" onClick={() => update([...new Set([...selected,...visible.map(o => o.id)])])}>全选当前列表</Button>}
      </div>
      <div className="grid max-h-60 gap-1 overflow-y-auto">
        {visible.slice(0,limit).map(o => <label key={o.id} className="flex min-h-10 items-center gap-2 text-sm">
          <Checkbox checked={selected.includes(o.id)} onCheckedChange={() => update(single ?
            selected.includes(o.id) ? [] : [o.id] : toggle(selected,o.id))} />{o.label}
        </label>)}
        {!visible.length && <p className="text-sm">没有匹配的选项</p>}
        {visible.length > limit && <Button variant="ghost" onClick={() => setLimit(limit+50)}>显示更多</Button>}
      </div>
    </div>
  </details>
}

function ScopeEditor({ owner,subject,rule,change }: {
  owner:string; subject:Subject; rule:Rule; change:(next:Rule) => void
}) {
  const [catalog,setCatalog] = useState<Catalog>()
  const [stats,setStats] = useState<Estimate>()
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [retry,setRetry] = useState(0)
  const request = useRef(0)
  const custom = !!rule.sources.length
  useEffect(() => {
    if (!custom || catalog) return
    let ignore = false
    spiritRequest<Catalog>(owner,'challenge',{ verb:'catalog',subject }).then(data => {
      if (!ignore) setCatalog(data)
    }).catch(e => { if (!ignore) setError(e.message) })
    return () => { ignore = true }
  },[custom,catalog,owner,subject,retry])
  function update(next: Rule) {
    request.current++
    setBusy(false)
    setStats(undefined)
    setError('')
    if (!catalog && error) setRetry(n => n+1)
    change(next)
  }
  async function estimate() {
    const id = ++request.current
    setBusy(true)
    setError('')
    try {
      const result = await spiritRequest<Estimate>(owner,'challenge',{ verb:'estimate',subject,rule })
      if (id === request.current) setStats(result)
    } catch (e) {
      if (id === request.current && e instanceof Error) setError(e.message)
    } finally { if (id === request.current) setBusy(false) }
  }
  const visible = [...new Set(rule.sources.flatMap(source => sourceFields[source]))]
  return <div className="grid gap-3">
    <label className="flex items-center gap-2 font-bold">
      <Checkbox size="3" checked={rule.enabled} onCheckedChange={v => update({ ...rule,enabled:v===true })} />
      开放{subjectNames[subject]}挑战
    </label>
    {rule.enabled && <>
      <div className="flex items-center gap-3">
        每轮题量
        <Button aria-label="减少一题" variant="soft" disabled={rule.count<=1} onClick={() => update({ ...rule,count:rule.count-1 })}>−</Button>
        <strong>{rule.count} 题</strong>
        <Button aria-label="增加一题" variant="soft" disabled={rule.count>=10} onClick={() => update({ ...rule,count:rule.count+1 })}>＋</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={custom ? 'outline' : 'solid'} aria-pressed={!custom}
          onClick={() => update({ ...rule,sources:[],filters:{} })}>已学范围</Button>
        {Object.entries(sources[subject]).map(([key,label]) => <Button key={key} aria-pressed={rule.sources.includes(key)}
          variant={rule.sources.includes(key) ? 'solid' : 'outline'} onClick={() => {
            const next = toggle(rule.sources,key)
            const active = new Set(next.flatMap(k => sourceFields[k]))
            const filters = Object.fromEntries(Object.entries(rule.filters).filter(([k]) => active.has(k as Field)))
            update({ ...rule,sources:next,filters })
          }}>{label}</Button>)}
      </div>
      <p className="text-sm text-text-secondary">{custom ?
        '可多选题源。未限制的项目包含全部内容，练习册单独按册和页码选择。' : '根据已经练习过的内容选题，点选其他题源可自定范围。'}</p>
      {rule.sources.includes('review') && <p className="text-sm">分项自测提供二上可独立判分的选择题。</p>}
      {custom && !catalog && !error && <Spinner />}
      {catalog && visible.map(field => <Filter key={field} field={field} options={catalog[field] ?? []} rule={rule} change={update} />)}
      {custom && !catalog && error ? <Button onClick={() => { setError(''); setRetry(n => n+1) }}>重读目录</Button> :
        <Button loading={busy} variant="soft" disabled={custom && !catalog} onClick={estimate}>预估可用题量</Button>}
      {stats && <div role="status" className="grid gap-1 text-sm">
        <strong>{subject === 'calc' ? '本次试抽' : '可用'} {stats.total} 题</strong>
        <span>错题 {stats.wrong} · 收藏未练 {stats.favorites} · 其他未练 {stats.fresh} · 已答对 {stats.solved}</span>
        {stats.total < rule.count && <strong className="text-orange-800">不够组成一轮，请扩大范围或减少题量。</strong>}
      </div>}
      {error && <p role="alert">{error}</p>}
    </>}
  </div>
}

export function ChallengeSettings({ owner }: { owner:string }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open,setOpen] = useState(false)
  const [value,setValue] = useState<Settings>()
  const [active,setActive] = useState<Subject>('math')
  const [busy,setBusy] = useState(false)
  const [pin,setPin] = useState('')
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      setValue(await spiritRequest<Settings>(owner,'challenge',{ verb:'read' }))
      setOpen(true)
    } catch (e) { if (e instanceof Error) setMessage(e.message) }
    finally { setBusy(false) }
  }
  async function save() {
    setBusy(true)
    setError('')
    try {
      await spiritRequest(owner,'challenge',{ verb:'save',...value,pin })
      setOpen(false)
      setMessage('已保存。已交首题的挑战继续使用原题单。')
    } catch (e) { if (e instanceof Error) setError(e.message) }
    finally { setBusy(false); setPin('') }
  }
  return <StickerCard className="grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold">每日挑战</h2>
      <Button ref={trigger} variant="soft" loading={busy && !open} onClick={load}>设置挑战范围</Button>
    </div>
    <p className="text-sm text-text-secondary">先练错题，再练收藏未答对的题，然后随机选未答对的题。题量不足时，从范围内已答对的题中补足。</p>
    {message && <p role="status">{message}</p>}
    <AppDialog title="每日挑战设置" presentation="bottom-drawer" centerBottomDrawerOnDesktop size="form"
      returnFocusRef={trigger} open={open} closeDisabled={busy} onOpenChange={v => { if (!busy && !v) { setOpen(false); setPin('') } }}>
      {open && value && <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-2">
          {subjects.map(s => <Button key={s} color={active === s ? 'teal' : 'gray'} variant={active === s ? 'solid' : 'soft'}
            aria-pressed={active===s} onClick={() => setActive(s)}>
            {subjectNames[s]} · {value.rules[s].enabled ? value.rules[s].count + ' 题' : '关闭'}
          </Button>)}
        </div>
        <Badge className="justify-self-start">{scopeLabel(active,value.rules[active])}</Badge>
        <ScopeEditor key={active} owner={owner} subject={active} rule={value.rules[active]}
          change={rule => { setValue({ ...value,rules:{ ...value.rules,[active]:rule } }); setError('') }} />
        {!subjects.some(s => value.rules[s].enabled) && <p role="alert">请至少开放一科。</p>}
        <ParentPin admin={false} value={pin} change={setPin} />
        {error && <p role="alert">{error}</p>}
        <Button loading={busy} disabled={pin.length!==6 || !subjects.some(s => value.rules[s].enabled)} onClick={save}>保存四科设置</Button>
      </div>}
    </AppDialog>
  </StickerCard>
}
