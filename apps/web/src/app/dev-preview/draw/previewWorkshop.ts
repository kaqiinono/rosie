import type { WorkshopCommand, WorkshopResponse, WorkshopSnapshot } from '@rosie/rewards'
import defaults from '@/app/api/draw-wheel/workshop/defaults.json'

type Entry = WorkshopSnapshot['entries'][number]
type PreviewCommand = WorkshopCommand | { action: 'read'; refresh?: boolean }

function presetEntries(kind: Entry['kind']): Entry[] {
  return defaults.filter(entry => entry.kind === kind).map(entry => ({
    ...entry, kind, id: `${kind}-${entry.position}`, enabled: true, reserved: false, treeEligible: kind === 'reward',
  }))
}

function shuffled(entries: Entry[]) {
  const ordered = [...entries]
  for (let index = ordered.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    const current = ordered[index]
    ordered[index] = ordered[swap]
    ordered[swap] = current
  }
  return ordered.map((entry, position) => ({ ...entry, position }))
}

export function createPreviewWorkshop() {
  let snapshot: WorkshopSnapshot = {
    revision: 0,
    entries: [...presetEntries('reward'), ...presetEntries('penalty')],
    history: [],
    preferences: { mode: 'reward', soundOn: true, voiceOn: false, mysteryMode: false, noRepeatMode: false },
  }

  return async function request(command: PreviewCommand): Promise<WorkshopResponse> {
    if (command.action === 'read') return { snapshot, result: null }
    const { action, kind, payload, revision } = command
    if (revision !== snapshot.revision) throw new Error('预览奖池已更新，请重新读取。')
    let { entries, history, preferences } = snapshot
    let result: WorkshopResponse['result'] = null
    const current = entries.filter(entry => entry.kind === kind)
    switch (action) {
      case 'preferences':
        preferences = { ...preferences, ...payload }
        break
      case 'add': {
        const text = String(payload.text).trim()
        if (current.length >= 100) throw new Error('每个转盘最多添加 100 个条目。')
        if (current.some(entry => entry.text === text)) throw new Error('池中已有这个名称。')
        entries = [...entries, { id: crypto.randomUUID(), kind, text, emoji: String(payload.emoji), color: String(payload.color),
          weight: Number(payload.weight), position: current.length, enabled: true, reserved: false, treeEligible: kind === 'reward' }]
        break
      }
      case 'edit': {
        const text = typeof payload.text === 'string' ? payload.text.trim() : undefined
        if (text && current.some(entry => entry.id !== payload.id && entry.text === text)) throw new Error('池中已有这个名称。')
        entries = entries.map(entry => entry.kind === kind && entry.id === payload.id ? {
          ...entry,
          ...(text ? { text } : {}),
          ...(typeof payload.emoji === 'string' ? { emoji: payload.emoji } : {}),
          ...(typeof payload.color === 'string' ? { color: payload.color } : {}),
          ...(typeof payload.weight === 'number' ? { weight: payload.weight } : {}),
          ...(typeof payload.enabled === 'boolean' ? { enabled: payload.enabled } : {}),
        } : entry)
        break
      }
      case 'delete':
        entries = entries.filter(entry => entry.kind !== kind || entry.id !== payload.id)
        break
      case 'shuffle':
        entries = [...entries.filter(entry => entry.kind !== kind), ...shuffled(current)]
        break
      case 'enableAll':
        entries = entries.map(entry => entry.kind === kind ? { ...entry, enabled: true } : entry)
        break
      case 'reset':
        entries = [...entries.filter(entry => entry.kind !== kind), ...presetEntries(kind)]
        break
      case 'draw': {
        const items = current.filter(entry => entry.enabled)
        if (!items.length) throw new Error('当前没有可抽取的条目。')
        const total = items.reduce((sum, entry) => sum + entry.weight, 0)
        let target = Math.random() * total
        const winner = items.find(entry => (target -= entry.weight) < 0) ?? items[items.length - 1]
        const record: WorkshopSnapshot['history'][number] = {
          id: crypto.randomUUID(), entryId: winner.id, mode: kind === 'reward' ? 'reward' : 'punishment',
          text: winner.text, emoji: winner.emoji, pct: Math.round(1000 * winner.weight / total) / 10,
          done: false, createdAt: new Date().toISOString(),
        }
        result = { ...record, items }
        history = [record, ...history].slice(0, 80)
        if (preferences.noRepeatMode) entries = entries.map(entry => entry.id === winner.id ? { ...entry, enabled: false } : entry)
        break
      }
      case 'stamp':
        history = history.map(record => record.id === payload.id ? { ...record, done: payload.done === true } : record)
        break
      case 'clearHistory':
        history = []
        break
    }
    snapshot = { revision: revision + 1, entries, history, preferences }
    return { snapshot, result }
  }
}
