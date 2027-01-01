import { useMemo, useState } from 'react'
import type { WordEntry } from '@rosie/core'
import { useWordsContext } from '../WordsContext'
import { usePrintPictures } from './usePrintPictures'
import type { EnglishPrintSection } from '../utils/english-practice-print-helpers'
import {
  definitionId, markRange, originalMarks, toKeywords, type Brush, type Mark, type PrintSettings,
} from '../utils/print-highlights'

type Changes = Map<string, Mark[]>

export function usePrintHighlights(sections: EnglishPrintSection[]) {
  const { saveWordKeywords, entryScopeReady } = useWordsContext()
  const illustrations = usePrintPictures()
  const { pictures } = illustrations
  const [size, setSize] = useState<PrintSettings['size']>('大号')
  const [brush, setBrush] = useState<Brush>({ fill: 'gold', style: 'none', lineColor: 'red' })
  const [editing, setEditing] = useState(false)
  const [visible, setVisible] = useState(true)
  const [history, setHistory] = useState<Changes[]>([new Map()])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const definitions = useMemo(() => {
    const words = new Map<string, WordEntry>()
    for (const section of sections) {
      for (const q of section.questions) {
        if (q.type === 'A' || q.type === 'C') words.set(definitionId(q.word), q.word)
        for (const opt of q.options) {
          if (opt.definition) words.set(definitionId(opt.definition), opt.definition)
        }
      }
    }
    return words
  }, [sections])

  const originals = useMemo(() => {
    const map: Changes = new Map()
    for (const [id, word] of definitions) map.set(id, originalMarks(word))
    return map
  }, [definitions])
  const changes = history[history.length - 1]
  const settings = useMemo<PrintSettings>(() => ({
    size, pictures, marks: visible ? new Map([...originals, ...(changes ?? [])]) : new Map(),
  }), [size, pictures, visible, originals, changes])

  function commit(next: Changes) {
    setMessage('')
    setHistory(prev => [...prev.slice(-49), next])
  }

  function edit(word: WordEntry, start: number, end: number) {
    const id = definitionId(word)
    const next = markRange(word.explanation, settings.marks.get(id) ?? [], start, end, brush)
    commit(new Map(changes).set(id, next))
  }

  function clear() {
    const next = new Map(changes)
    for (const id of definitions.keys()) {
      if (settings.marks.get(id)?.length) next.set(id, [])
    }
    commit(next)
  }

  function undo() {
    setMessage('')
    setHistory(prev => prev.slice(0, -1))
  }

  const pending = useMemo(() => {
    const words: WordEntry[] = []
    for (const [id, marks] of changes ?? []) {
      const word = definitions.get(id)
      if (!word) continue
      const keywords = toKeywords(word.explanation, marks)
      const previous = toKeywords(word.explanation, originals.get(id) ?? [])
      if (JSON.stringify(previous) !== JSON.stringify(keywords)) words.push({ ...word, keywords })
    }
    return words
  }, [changes, definitions, originals])

  async function save() {
    if (!entryScopeReady || !pending.length || saving) return
    if (!window.confirm(`将更新共享词库中的 ${pending.length} 条释义。相同短语会一起标记。词库保存底色，无底色时保存线色。线型仅本次打印生效。确定保存吗？`)) return
    setSaving(true)
    setMessage('')
    try {
      await saveWordKeywords(pending)
      // Keep the current paper's line styles but don't undo across a shared save.
      setHistory([changes])
      setMessage('关键词和颜色已保存到词库')
    } catch (error) {
      const code = (error as { code?: string }).code
      setMessage(code === '40001' ? '词库有更新，请刷新后重新标记'
        : code === 'CATALOG_RELOAD' ? '已保存，请刷新页面'
        : pending.length > 500 ? '一次最多保存 500 条释义' : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return {
    settings, illustrations, setSize, brush, setBrush, editing, setEditing, visible, setVisible,
    hasDefinitions: definitions.size > 0, hasMarks: [...settings.marks.values()].some(m => m.length),
    edit: editing && !saving ? edit : undefined, clear, undo, canUndo: history.length > 1,
    saving, save, message, canSave: entryScopeReady && pending.length > 0,
  }
}
