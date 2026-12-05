'use client'

import { Fragment, useState } from 'react'
import { useHardWords } from '../../hooks/useHardWords'
import { hardWordHighlight, type HardWordMatch } from '../../utils/hard-words'
import HardWordDetails from '../words/HardWordDetails'

type Props = {
  english: string
  chinese?: string
  showTranslation?: boolean
  largeText?: boolean
}

/** Shared sentence presentation for reading listening and homework previews. */
export default function ListeningClipText({ english, chinese, showTranslation = true, largeText = false }: Props) {
  const { match, savedWords } = useHardWords()
  const [selected, setSelected] = useState<{ sentence: string; word: HardWordMatch }>()
  let cursor = 0
  const parts = match(english).map((word) => {
    const before = english.slice(cursor, word.index)
    cursor = word.index + word.text.length
    return <Fragment key={word.index}>
      {before}
      {/* native-ok: 句子里的行内难词高亮需要随句子自然换行 */}
      <button type="button" className={hardWordHighlight + ' inline cursor-pointer'} title="难词本 · 查看详情"
        onClick={() => setSelected({ sentence: english, word })}>{word.text}</button>
    </Fragment>
  })
  return <>
    <p lang="en" className={`${largeText ? 'text-3xl sm:text-4xl' : 'text-2xl'} leading-[1.45] font-semibold text-slate-900`}>
      <mark className="rounded-sm bg-amber-100 box-decoration-clone text-inherit">
        {parts}{english.slice(cursor)}
      </mark>
    </p>
    {showTranslation && chinese && (
      <p lang="zh-CN" className={`mt-2 ${largeText ? 'text-lg' : 'text-base'} leading-relaxed text-slate-600`}>{chinese}</p>
    )}
    {selected && <HardWordDetails term={selected.word.text} sources={savedWords.get(selected.word.key)?.sources}
      context={{ title: '听记句子', sentence: selected.sentence, matchedForm: selected.word.text }}
      onClose={() => setSelected(undefined)} />}
  </>
}
