'use client'

import { Button, IconButton, TextField } from '@rosie/ui/themes'

export function Quantity({ value, change }: { value: number; change: (n: number) => void }) {
  return <div className="flex flex-wrap items-center justify-center gap-2">
    <IconButton size="3" variant="soft" aria-label="减少一份" disabled={value <= 1} onClick={() => change(value - 1)}>−</IconButton>
    <TextField.Root size="3" inputMode="numeric" aria-label="食物数量" value={value || ''} className="w-16"
      onChange={e => { if (/^\d{0,2}$/.test(e.target.value)) change(Number(e.target.value)) }} />
    <IconButton size="3" variant="soft" aria-label="增加一份" disabled={value >= 99} onClick={() => change(value + 1)}>＋</IconButton>
    {[1, 5, 10].map(n => <Button key={n} variant={value === n ? 'solid' : 'soft'} onClick={() => change(n)}>{n} 份</Button>)}
  </div>
}

export function ParentPin({ admin, value, change }: { admin: boolean; value: string; change: (v: string) => void }) {
  return admin ? <p className="text-sm">当前账号有管理员权限，可直接确认。</p> : <label className="grid gap-1 text-sm font-bold">
    请家长确认
    <TextField.Root size="3" type="password" inputMode="numeric" maxLength={6} autoComplete="off"
      placeholder="输入六位家长 PIN" value={value} onChange={e => change(e.target.value.replace(/\D/g, ''))} />
  </label>
}
