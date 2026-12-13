'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'

export type ReadingSelectionSentence = { sourceKey: string; index: number; text: string }
type SaveSelection = (sentence: ReadingSelectionSentence, term: string) => Promise<boolean>
type Props = {
  root: RefObject<HTMLDivElement | null>
  language: 'en' | 'zh'
  sentenceForRange: (range: Range, sourceKey: string, selected: string) => ReadingSelectionSentence | undefined
  onSave?: SaveSelection
  onExcerpt?: SaveSelection
  saveLabel: string
  maxTermLength?: number
  onLookUp?: (selection: LookupTerm) => void
  lookupButtonRef?: RefObject<HTMLButtonElement | null>
}

type LookupTerm = { term: string; sourceKey: string }
type SelectedTerm = LookupTerm & {
  top: number; left: number; width: number; portal: HTMLElement; canLookUp: boolean; canSave: boolean; sentence?: ReadingSelectionSentence
}
const lookupButtonHeight = 44
const lookupButtonGap = 8

// Inline recall badges, ruby annotations and audio controls are outside the prose.
export function selectedProse(range: Range) {
  const content = range.cloneContents()
  content.querySelectorAll('rt, rp, [aria-hidden="true"], button[aria-label]').forEach(node => node.remove())
  return content.textContent ?? ''
}

function readSelection(rootRef: Props['root'], language: Props['language'], lookupEnabled: boolean,
  sentenceForRange: Props['sentenceForRange'] | undefined, maxTermLength: number, excerptEnabled: boolean): SelectedTerm | null {
  const root = rootRef.current
  const selection = window.getSelection()
  if (!root || !selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const ancestor = range.commonAncestorContainer
  const element = ancestor instanceof Element ? ancestor : ancestor.parentElement
  const article = element?.closest<HTMLElement>('article[data-reading-source]')
  const sourceKey = article?.dataset.readingSource
  if (!article || !sourceKey || !root.contains(article)) return null
  if (element?.closest('rt, rp, [aria-hidden="true"], button[aria-label]')) return null
  const selected = selectedProse(range)
  const term = selected.normalize('NFKC').replace(/’/g, "'")
    .replace(/[‐‑–]/g, '-').replace(/\s+/g, ' ').replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '')
  const canLookUp = lookupEnabled && (language === 'zh' ? [...term].length <= 16 && /^\p{Script=Han}+(?:[·・]\p{Script=Han}+)*$/u.test(term)
    : term.length <= 48 && /^[a-z]+(?:[' -][a-z]+)*$/i.test(term))
  const canSave = [...term].length <= maxTermLength && /^[\p{L}\p{N}][\p{L}\p{N}\p{M}\p{P} ]*$/u.test(term)
  const canClip = excerptEnabled && term.length > 0 && term.length <= 500
  const sentence = canSave || canClip ? sentenceForRange?.(range, sourceKey, selected) : undefined
  if (!canLookUp && !sentence) return null
  const rect = range.getBoundingClientRect()
  const viewport = window.visualViewport
  const passage = root.getBoundingClientRect()
  const screenTop = viewport?.offsetTop ?? 0
  const screenLeft = viewport?.offsetLeft ?? 0
  const viewportTop = Math.max(screenTop, passage.top)
  const viewportLeft = Math.max(screenLeft, passage.left)
  const viewportBottom = Math.min(screenTop + (viewport?.height ?? window.innerHeight), passage.bottom)
  const viewportRight = Math.min(screenLeft + (viewport?.width ?? window.innerWidth), passage.right)
  if (!rect.height || rect.bottom <= viewportTop || rect.top >= viewportBottom) return null
  const preferredWidth = (canLookUp ? 88 : 0) + (sentence && canSave ? 128 : 0) + (sentence && excerptEnabled ? 76 : 0)
  // Keep the existing dictionary and difficult-word actions within narrow readers.
  const width = Math.min(preferredWidth, viewportRight - viewportLeft - 2 * lookupButtonGap)
  if (width < Math.min(preferredWidth, 128)) return null
  const rows = width < preferredWidth ? (width < 204 && preferredWidth > 216 ? 3 : 2) : 1
  const height = rows * lookupButtonHeight + (rows - 1) * lookupButtonGap
  const above = rect.top - height - lookupButtonGap
  const below = rect.bottom + lookupButtonGap
  const inset = width / 2 + lookupButtonGap
  const minTop = viewportTop + lookupButtonGap
  const maxTop = viewportBottom - height - lookupButtonGap
  if (maxTop < minTop) return null
  return {
    term, sourceKey, sentence, width, canLookUp, canSave,
    top: above >= minTop ? above : Math.min(below, maxTop),
    left: Math.max(viewportLeft + inset, Math.min(viewportRight - inset, (rect.left + rect.right) / 2)),
    portal: article.closest<HTMLElement>('.radix-themes') ?? document.body,
  }
}

export default function ReadingSelectionToolbar({ root, language, sentenceForRange, onSave, saveLabel, onExcerpt,
  maxTermLength = 48, onLookUp, lookupButtonRef }: Props) {
  const [selection, setSelection] = useState<SelectedTerm | null>(null)
  const [saveState, setSaveState] = useState<{ key: string; status: 'saving' | 'saved' | 'error' } | null>(null)
  const [clipState, setClipState] = useState<typeof saveState>(null)
  const selectionActions = useRef<HTMLDivElement>(null)
  const hasSelection = selection !== null
  const canAdd = Boolean(onSave)
  const canClip = Boolean(onExcerpt)
  const lookupEnabled = Boolean(onLookUp)
  const selectionKey = selection?.sentence ? JSON.stringify([selection.sentence, selection.term]) : null
  const saveStatus = saveState && saveState.key === selectionKey ? saveState.status : null
  const clipStatus = clipState && clipState.key === selectionKey ? clipState.status : null

  const updateSelection = useCallback(() => {
    const next = readSelection(root, language, lookupEnabled, canAdd || canClip ? sentenceForRange : undefined,
      canAdd ? maxTermLength : 0, canClip)
    if (!next && selectionActions.current?.contains(document.activeElement)) return
    setSelection((current) => {
      if (next?.term === current?.term && next?.sourceKey === current?.sourceKey
        && next?.sentence?.text === current?.sentence?.text
        && next?.sentence?.index === current?.sentence?.index && next?.width === current?.width
        && next?.top === current?.top && next?.left === current?.left && next?.portal === current?.portal) return current
      return next
    })
  }, [root, language, lookupEnabled, canAdd, canClip, sentenceForRange, maxTermLength])

  useEffect(() => {
    document.addEventListener('selectionchange', updateSelection)
    return () => document.removeEventListener('selectionchange', updateSelection)
  }, [updateSelection])

  useEffect(() => {
    if (!hasSelection) return
    const viewport = window.visualViewport
    window.addEventListener('scroll', updateSelection, { capture: true, passive: true })
    window.addEventListener('resize', updateSelection)
    viewport?.addEventListener('resize', updateSelection)
    viewport?.addEventListener('scroll', updateSelection)
    return () => {
      window.removeEventListener('scroll', updateSelection, true)
      window.removeEventListener('resize', updateSelection)
      viewport?.removeEventListener('resize', updateSelection)
      viewport?.removeEventListener('scroll', updateSelection)
    }
  }, [hasSelection, updateSelection])

  async function saveSelectedWord(clip = false) {
    const save = clip ? onExcerpt : onSave
    const setState = clip ? setClipState : setSaveState
    if (!selection?.sentence || !selectionKey || !save) return
    const key = selectionKey
    setState({ key, status: 'saving' })
    const saved = await save(selection.sentence, selection.term).catch(() => false)
    setState((current) => current?.key === key ? { key, status: saved ? 'saved' : 'error' } : current)
  }

  return selection && createPortal(
    <div ref={selectionActions} className="fixed z-50 -translate-x-1/2" style={{
      top: selection.top, left: selection.left, width: selection.width,
    }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) updateSelection() }}>
      <div className="flex flex-wrap gap-2">
        {selection.canLookUp && <Button ref={lookupButtonRef} className="min-h-11 min-w-20 flex-1" type="button" size="2" color="amber" variant="surface" radius="full"
          aria-haspopup="dialog" aria-label={`查词 ${selection.term}`}
          onPointerDown={(event) => event.preventDefault()} onClick={() => onLookUp?.(selection)}>
          <BookOpen size={16} aria-hidden />
          查词
        </Button>}
        {selection.sentence && selection.canSave && <Button className="min-h-11 min-w-28 flex-1" type="button" size="2" color="orange" variant="solid"
          loading={saveStatus === 'saving'} disabled={saveStatus === 'saved'}
          onPointerDown={(event) => event.preventDefault()} onClick={() => void saveSelectedWord()}>
          {saveStatus === 'saved' ? '已' + saveLabel : saveLabel}
        </Button>}
        {selection.sentence && onExcerpt && <Button className="min-h-11" type="button" size="2" color="green"
          aria-label={clipStatus === 'saved' ? '已存入作文素材本' : '摘句到作文素材本'}
          loading={clipStatus === 'saving'} disabled={clipStatus === 'saved' || clipStatus === 'saving'}
          onPointerDown={event => event.preventDefault()} onClick={() => void saveSelectedWord(true)}>
          {clipStatus === 'saved' ? '已摘' : '摘句'}
        </Button>}
      </div>
      {saveStatus === 'error' && <p role="status" className="mt-1 rounded-full bg-white px-2 py-1 text-sm font-bold text-rose-700">添加失败，请重试。</p>}
      {clipStatus === 'error' && <p role="status" className="mt-1 rounded-full bg-white px-2 py-1 text-sm font-bold text-rose-700">摘句没存好，请重试。</p>}
    </div>, selection.portal,
  )
}
