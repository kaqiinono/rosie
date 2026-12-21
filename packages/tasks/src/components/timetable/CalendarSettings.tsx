'use client'

import { useState } from 'react'
import { Button, TextField } from '@rosie/ui/themes'
import { FormSelect } from '@rosie/ui'
import type { TimetablePreferences } from '../../types'
import { DEFAULT_TIMETABLE_PREFERENCES } from '../../timetable'
import { useFormValidation, Field, useTimetable } from '../shared'
import TimetableDialog from './TimetableDialog'

export type CalendarSettingsProps = {
  calendarId?: string | null
  onCalendarChange?: (id: string) => void
}
export default function CalendarSettings({ calendarId, onCalendarChange }: CalendarSettingsProps) {
  const { api, notify } = useTimetable()
  const { validateForm, fieldProps, clearValidation } = useFormValidation('calendar-settings-error')
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [termDirty, setTermDirty] = useState(false),
    [settingsDirty, setSettingsDirty] = useState(false),
    [discard, setDiscard] = useState(false)
  const [newTermId, setNewTermId] = useState(() => crypto.randomUUID())
  const [pendingTerm, setPendingTerm] = useState<string | null>(null)
  const [settings, setSettings] = useState<TimetablePreferences>(DEFAULT_TIMETABLE_PREFERENCES)
  const [termId, setTermId] = useState(''),
    [name, setName] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState(''),
    [copyFrom, setCopyFrom] = useState('')
  const selectTerm = (id: string) => {
    const c = api.data.calendars.find((r) => r.id === id)
    setNewTermId(crypto.randomUUID())
    setTermId(c?.id || '')
    setName(c?.name || '')
    setStart(c?.starts_on || '')
    setEnd(c?.ends_on || '')
    setCopyFrom('')
    setTermDirty(false)
    setPendingTerm(null)
  }
  const close = () => {
    if (!busy) {
      if (termDirty || settingsDirty) setDiscard(true)
      else setOpen(false)
    }
  }
  const change = <K extends keyof TimetablePreferences>(key: K, value: TimetablePreferences[K]) => {
    setSettings((previous) => ({ ...previous, [key]: value }))
    setSettingsDirty(true)
  }
  async function saveTerm() {
    if (busy) return
    if (!name.trim() || !start || (end && end < start)) {
      setError('填写课表名称和有效起止日期')
      return
    }
    setBusy(true)
    setError('')
    try {
      let selected: string
      if (copyFrom && !termId) {
        const source = api.data.calendars.find((c) => c.id === copyFrom)
        if (!source) throw new Error('来源课表已不存在')
        const delta = Math.round(
          (Date.parse(`${start}T00:00:00Z`) - Date.parse(`${source.starts_on}T00:00:00Z`)) /
            86400000,
        )
        if (delta % 7 !== 0)
          throw new Error('复制学期的开始日须与原学期为同一星期，以保持重复周规则；请调整开始日')
        selected = await api.copyCalendar(copyFrom, newTermId, name.trim(), start, end || null)
      } else {
        const row = await api.save('calendars', {
          id: termId || newTermId,
          name: name.trim(),
          starts_on: start,
          ends_on: end || null,
        })
        selected = row.id
      }
      setTermId(selected)
      setCopyFrom('')
      setTermDirty(false)
      onCalendarChange?.(selected)
      notify('课表已保存')
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请重试')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button
        variant="soft"
        onClick={() => {
          setSettings({ ...DEFAULT_TIMETABLE_PREFERENCES, ...api.data.preferences[0]?.settings })
          const c = api.data.calendars.find((row) => row.id === calendarId)
          setNewTermId(crypto.randomUUID())
          setTermId(c?.id || '')
          setName(c?.name || '')
          setStart(c?.starts_on || '')
          setEnd(c?.ends_on || '')
          setCopyFrom('')
          setTermDirty(false)
          setSettingsDirty(false)
          setPendingTerm(null)
          setDiscard(false)
          clearValidation()
          setError('')
          setOpen(true)
        }}
      >
        课表与设置
      </Button>
      {open && (
        <TimetableDialog title="课表 / 学期与显示设置" onClose={close}>
          <fieldset disabled={busy} className="space-y-6">
            <form
              noValidate
              className="border-kid-line space-y-3 rounded-xl border-2 p-3"
              onChange={(e) => {
                // FormSelect 的隐藏原生 select 也会冒泡 change，下拉的脏标记在各自的 onValueChange 里处理
                if (!(e.target instanceof HTMLSelectElement)) setTermDirty(true)
              }}
              onSubmit={(e) => {
                e.preventDefault()
                if (!validateForm(e.currentTarget)) {
                  setError('请检查必填项、日期范围和输入长度')
                  return
                }
                void saveTerm()
              }}
            >
              <h3 className="font-semibold">命名课表 / 学期</h3>
              <Field label="编辑课表">
                <FormSelect
                  size="2"
                  ariaLabel="编辑课表"
                  value={termId}
                  onValueChange={(value) => {
                    if (termDirty) setPendingTerm(value)
                    else selectTerm(value)
                  }}
                  options={[
                    { value: '', label: '创建新课表' },
                    ...api.data.calendars.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                />
              </Field>
              {pendingTerm !== null && (
                <div className="rounded-xl bg-amber-50 p-3 text-sm">
                  <p>切换课表会放弃当前未保存的学期资料。</p>
                  <Button
                    size="2"
                    variant="soft"
                    color="gray"
                    type="button"
                    onClick={() => setPendingTerm(null)}
                  >
                    继续编辑
                  </Button>
                  <Button
                    size="2"
                    variant="soft"
                    color="gray"
                    type="button"
                    onClick={() => selectTerm(pendingTerm)}
                  >
                    放弃并切换
                  </Button>
                </div>
              )}
              <Field label="课表名称">
                <TextField.Root {...fieldProps('calendarName')}
                  size="2"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="学期开始">
                  <TextField.Root {...fieldProps('termStart')}
                    size="2"
                    required
                    type="date"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </Field>
                <Field label="学期结束（可选）">
                  <TextField.Root {...fieldProps('termEnd')}
                    size="2"
                    type="date"
                    min={start}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </Field>
              </div>
              {!termId && (
                <Field label="复制现有课表（可选）">
                  <FormSelect
                    size="2"
                    ariaLabel="复制现有课表"
                    value={copyFrom}
                    onValueChange={(value) => {
                      setCopyFrom(value)
                      setTermDirty(true)
                    }}
                    options={[
                      { value: '', label: '空白课表' },
                      ...api.data.calendars.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </Field>
              )}
              {copyFrom && (
                <p className="text-sm text-amber-800">
                  按两个学期开始日的天数差平移课程和调课日期，两个开始日须为同一星期，以保留星期与重复周安排；原课表保留。
                </p>
              )}
              {termId && (
                <p className="text-xs text-slate-500">
                  学期日期用于组织课表；已有课程的有效期由课程编辑器单独管理。
                </p>
              )}
              <Button size="2" variant="solid" type="submit" disabled={busy}>
                {busy ? '处理中…' : copyFrom ? '复制到新课表' : '保存课表'}
              </Button>
            </form>
            <form
              noValidate
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault()
                if (busy) return
                if (!validateForm(e.currentTarget)) {
                  setError('请检查小时、显示高度和提醒分钟范围')
                  return
                }
                if (settings.start_hour >= settings.end_hour) {
                  setError('结束小时必须大于开始小时')
                  return
                }
                setBusy(true)
                setError('')
                try {
                  await api.saveDisplayPreferences(settings)
                  setSettingsDirty(false)
                  notify('显示设置已保存')
                } catch (reason) {
                  setError(reason instanceof Error ? reason.message : '保存失败')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <h3 className="font-semibold">显示与提醒</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="每周开始">
                  <FormSelect
                    size="2"
                    ariaLabel="每周开始"
                    value={String(settings.week_start)}
                    onValueChange={(value) => change('week_start', value === '0' ? 0 : 1)}
                    options={[
                      { value: '1', label: '周一' },
                      { value: '0', label: '周日' },
                    ]}
                  />
                </Field>
                <Field label="时钟格式">
                  <FormSelect
                    size="2"
                    ariaLabel="时钟格式"
                    value={settings.hour12 ? '12' : '24'}
                    onValueChange={(value) => change('hour12', value === '12')}
                    options={[
                      { value: '24', label: '24 小时' },
                      { value: '12', label: '12 小时' },
                    ]}
                  />
                </Field>
                <Field label="开始小时">
                  <TextField.Root {...fieldProps('startHour')}
                    size="2"
                    type="number"
                    min={0}
                    max={23}
                    value={settings.start_hour}
                    onChange={(e) => change('start_hour', Number(e.target.value))}
                  />
                </Field>
                <Field label="结束小时">
                  <TextField.Root {...fieldProps('endHour')}
                    size="2"
                    type="number"
                    min={1}
                    max={24}
                    value={settings.end_hour}
                    onChange={(e) => change('end_hour', Number(e.target.value))}
                  />
                </Field>
                <Field label="每小时高度（像素）">
                  <TextField.Root {...fieldProps('hourHeight')}
                    size="2"
                    type="number"
                    min={40}
                    max={160}
                    value={settings.hour_height}
                    onChange={(e) => change('hour_height', Number(e.target.value))}
                  />
                </Field>
                <Field label="新课程默认提前提醒（分钟，留空关闭）">
                  <TextField.Root {...fieldProps('reminder')}
                    size="2"
                    type="number"
                    min={0}
                    max={10080}
                    value={settings.default_reminder_minutes ?? ''}
                    onChange={(e) =>
                      change(
                        'default_reminder_minutes',
                        e.target.value === '' ? null : Number(e.target.value),
                      )
                    }
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-4">
                {(['show_weekends', 'show_teacher', 'show_location'] as const).map((key, index) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => change(key, e.target.checked)}
                    />
                    {['显示周末', '显示教师', '显示地点'][index]}
                  </label>
                ))}
              </div>
              <p className="text-xs text-slate-500">打开课程表时会显示课前提醒。</p>
              <Button size="2" variant="solid" type="submit" disabled={busy}>
                {busy ? '保存中…' : '保存显示设置'}
              </Button>
            </form>
            {error && (
              <p id="calendar-settings-error" role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            {discard && (
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="mb-2 text-sm">放弃尚未保存的修改？</p>
                <Button
                  size="2"
                  variant="soft"
                  color="gray"
                  type="button"
                  onClick={() => setDiscard(false)}
                >
                  继续编辑
                </Button>
                <Button
                  size="2"
                  variant="soft"
                  color="gray"
                  type="button"
                  onClick={() => {
                    setDiscard(false)
                    setOpen(false)
                  }}
                >
                  放弃修改
                </Button>
              </div>
            )}
            <Button
              size="2"
              variant="soft"
              color="gray"
              type="button"
              disabled={busy}
              onClick={close}
            >
              关闭
            </Button>
          </fieldset>
        </TimetableDialog>
      )}
    </>
  )
}
