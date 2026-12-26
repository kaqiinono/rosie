'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { useAuth } from '@rosie/core'
import { AppDialog } from '@rosie/ui'
import { Button, Switch } from '@rosie/ui/themes'
import CharWriter, { type WritingSummary } from './components/chars/CharWriter'
import { FavoriteButton } from './favorites/FavoriteButton'
import { writingFavorite } from './favorites/questions'
import { creditCharacters } from './utils/chineseRewards'
import { useChineseWrong } from './hooks/useChineseWrong'
import { writingOrigin } from './final-review/dailyScope'
import { optionalWritingReading } from './utils/optional-writing-reading'

const defaults = {
  autoSkip: true,
  showMarks: true,
  allowChallenge: true,
  scoreChallenge: false,
  collectWrong: false,
}

type Options = typeof defaults
const settings: [keyof Options, string][] = [
  ['autoSkip', '自动给出选写字'],
  ['showMarks', '显示选写标记'],
  ['allowChallenge', '允许自主挑战'],
  ['scoreChallenge', '单独显示挑战得分'],
  ['collectWrong', '挑战写错时记入错题本'],
]

function readOptions(key: string): Options {
  const value = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    for (const [field] of settings) if (typeof saved?.[field] === 'boolean') value[field] = saved[field]
  } catch { /* 本机存储不可用时使用默认值。 */ }
  return value
}

const OptionsContext = createContext<{ options: Options; update?: (options: Options) => void }>({ options: defaults })

export function WritingOptionsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (!user) return children
  return <AccountOptions key={user.id} id={user.id}>{children}</AccountOptions>
}

function AccountOptions({ id, children }: { id: string; children: ReactNode }) {
  const key = 'chinese:g2a:optional-writing:' + id
  const [options, setOptions] = useState(() => readOptions(key))
  function update(next: Options) {
    setOptions(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* 仍对本次练习生效。 */ }
  }
  return <OptionsContext.Provider value={{ options, update }}>{children}</OptionsContext.Provider>
}

export function useWritingOptions() {
  const { options } = useContext(OptionsContext)
  return options.allowChallenge ? options : { ...options, autoSkip: true, scoreChallenge: false, collectWrong: false }
}

export function WritingOptionsButton() {
  const { update, options } = useContext(OptionsContext)
  const shown = useWritingOptions()
  if (!update) return null
  return <AppDialog title="选写字设置" presentation="bottom-drawer" compactBottomDrawer
    trigger={<Button type="button" color="gray" variant="soft">选写设置</Button>}>
    <div className="mx-auto max-w-xl space-y-3 pb-3">
      <p className="text-sm leading-6 text-text-secondary">字词和诗文按一上、一下、二上的写字表逐字判断。本册后面学写的字也要写。设置保存在本机当前账号，已保存的作答会保留。</p>
      <div className="divide-y divide-orange-100">{settings.map(([field, label]) =>
        <label key={field} className="flex min-h-13 items-center justify-between gap-3 font-bold">
          {label}
          <Switch size="3" color="teal" aria-label={label} checked={shown[field]}
            disabled={!options.allowChallenge && field !== 'showMarks' && field !== 'allowChallenge'}
            onCheckedChange={v => update({ ...options, [field]: v })} />
        </label>)}</div>
      <p className="text-sm leading-6 text-text-secondary">挑战只看这个字的笔顺，和原题分开。写完后点“写好了”才记录。看提示、跟写或跳过都不扣原题的分。</p>
    </div>
  </AppDialog>
}

type HintProps = {
  char: string
  word?: string
  position?: number
  pinyin?: string
  disabled?: boolean
  onReveal?: () => void
  challengeOnly?: boolean
}

export function OptionalWritingHint({ char, word, position, pinyin, disabled, onReveal, challengeOnly }: HintProps) {
  const { allowChallenge } = useWritingOptions()
  const [open, setOpen] = useState(false)
  if (challengeOnly && !allowChallenge) return null
  const reading = pinyin || optionalWritingReading(char, word, position)
  return <AppDialog title={challengeOnly ? '选写挑战' : '看看怎么写'} presentation="bottom-drawer"
    open={open} onOpenChange={v => { if (v) onReveal?.(); setOpen(v) }}
    trigger={<Button type="button" disabled={disabled} color={challengeOnly ? 'teal' : 'orange'} variant="soft">
      {challengeOnly ? '挑战' : '提示'}
    </Button>}
    footer={<div className="flex justify-end">
      <Button color="gray" variant="soft" onClick={() => setOpen(false)}>回到练习</Button>
    </div>}>
    {open && <PracticeCharacter key={char} char={char} pinyin={reading} challengeOnly={challengeOnly} />}
  </AppDialog>
}

function PracticeCharacter({ char, pinyin, challengeOnly }: HintProps) {
  const { user } = useAuth()
  const { addWrong, markResolved, unresolved } = useChineseWrong(user)
  const { allowChallenge, scoreChallenge, collectWrong } = useWritingOptions()
  const [challenge, setChallenge] = useState(!!challengeOnly)
  const [result, setResult] = useState<WritingSummary>()
  const [unavailable, setUnavailable] = useState(false)
  const key = 'g2a::' + char + '::challenge'

  function finish(summary: WritingSummary) {
    setResult(summary)
    if (summary.totalMistakes > 0) {
      if (collectWrong) void addWrong(key, 'char', 'stroke')
    } else if (!summary.assisted) {
      if (user && challengeOnly) void creditCharacters(user.id, 'g2a', ['write:' + char])
        .catch(error => console.error('[chinese] 选写挑战奖励保存失败', error))
      if (unresolved.some(row => row.itemKey === key && row.wrongKind === 'stroke')) void markResolved(key, 'stroke')
    }
  }

  return <div className="mx-auto max-w-[340px] space-y-3 pb-3 text-center">
    <div className="flex items-baseline justify-center gap-3">
      {challenge && <FavoriteButton compact question={writingFavorite('g2a',char)} />}
      {(!challenge || !!result || !pinyin || unavailable) && <strong className="text-4xl">{char}</strong>}
      {pinyin && <span className="text-2xl font-bold">{pinyin}</span>}
    </div>
    {unavailable ? <p>笔顺暂时加载不了，先看范字，稍后再试。</p> : result ?
      <div role="status" className="space-y-2">
        <p className="font-bold">{result.totalMistakes > 0 ? '这次改了 ' + result.totalMistakes + ' 处，再试一次吧。'
          : result.assisted ? '跟着提示写好了。' : '每一笔都独立写对了！'}</p>
        {scoreChallenge && !result.assisted && <p>本次挑战得分 {result.totalMistakes ? 0 : 1} / 1</p>}
        {collectWrong && result.totalMistakes > 0 && <p>可以到语文错题本再练这个字。</p>}
      </div>
      : <CharWriter key={challenge ? 'challenge' : 'hint'} char={char} mode={challenge ? 'quiz' : 'animate'}
          edgeToEdge showOutline={!challenge} onLoadError={() => setUnavailable(true)}
          onQuizComplete={challenge ? finish : undefined} />}
    <div className="flex flex-wrap justify-center gap-2">
      {challenge && <Button type="button" color="orange" variant="soft" onClick={() => {
        setResult(undefined); setChallenge(false); setUnavailable(false)
      }}>看笔顺</Button>}
      {allowChallenge && (!challenge || result || unavailable) && <Button type="button" color="teal" onClick={() => {
        setResult(undefined); setChallenge(true); setUnavailable(false)
      }}>{challenge ? '再试一次' : '挑战写一写'}</Button>}
    </div>
    {(!challenge || !!result) && <p className="text-sm text-text-secondary">{writingOrigin(char)}。选写不影响原题成绩。</p>}
  </div>
}
