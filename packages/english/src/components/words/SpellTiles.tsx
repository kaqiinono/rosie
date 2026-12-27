'use client'

import { useState, useMemo, useEffect } from 'react'
import { pickMessage, RETRY_SPELL_MESSAGES, type WordEntry } from '@rosie/core'
import { CandyButton, CANDY_PRESETS, DEFAULT_PRESET_ORDER } from '@rosie/ui'
import { JellyButton, pickNonAdjacentJellyPresets, type JellyPresetKey } from '@rosie/ui'
import { MAGIC_STAR_COLOR } from './MagicWand'
import type { SpellingLevel } from '@rosie/core'
import { levels, spellingPool } from '../../utils/spellingTraining'
import { acceptedSpellings, normalizeSpelling, shuffle } from '../../utils/english-helpers'
import { Button } from '@rosie/ui/themes'

export type SpellButtonStyle = 'candy' | 'jelly'

interface SpellTilesProps {
  spellingLevel?: SpellingLevel
  hideSpellingLength?: boolean
  pairId?: string
  alternatives?: string[]
  word: string
  entry?: WordEntry
  onSubmit: (val: string) => void
  answered: boolean
  isCorrect: boolean | null
  /** 字母池按钮样式：'candy' = SVG 水果造型（默认），'jelly' = 圆角果冻砖 */
  buttonStyle?: SpellButtonStyle
  /** 来自 useQuizRunner 的尝试态；默认 'first' */
  attempt?: 'first' | 'retry' | 'done'
  /** retry 飞回动画结束后调用，让上游清掉 isCorrect 以便二次提交 */
  onRetryAcknowledged?: () => void
  /** 半字母露出提示：预填并锁定前 N 个字母（按 word 顺序） */
  revealedHalf?: number
  /** 保留原有组合选择模式。计划挖空题只传掩码，逐个填字母。 */
  letterGap?: { mask: string; mode: 'letters'; previousAnswer?: string }
    | { mask: string; mode?: 'choices'; options: string[]; preserveOrder?: boolean }
  magicDemo?: { answer: string; count: number; fading: boolean; holding: boolean }
  externalFeedback?: boolean
  magicReset?: number
}

type CandyPresetKey = keyof typeof CANDY_PRESETS
const CANDY_TILE_SIZE = 96

// Subtle scattered rotations — gives a "bag of candies" feel
const TILE_ROTATIONS = [-2, 1.5, -1, 2.5, -1.5, 0.5, -2, 1]

function pickNonAdjacentCandyPresets(count: number): CandyPresetKey[] {
  const all = DEFAULT_PRESET_ORDER
  const out: CandyPresetKey[] = []
  for (let i = 0; i < count; i++) {
    const prev = out[i - 1]
    const avail = all.filter((p) => p !== prev)
    out.push(avail[Math.floor(Math.random() * avail.length)])
  }
  return out
}

type PoolState =
  | { style: 'candy'; pool: string[]; tilePresets: CandyPresetKey[] }
  | { style: 'jelly'; pool: string[]; tilePresets: JellyPresetKey[] }

export default function SpellTiles({
  word,
  entry,
  onSubmit,
  spellingLevel,
  hideSpellingLength = false,
  pairId,
  alternatives,
  answered,
  isCorrect,
  buttonStyle = 'candy',
  attempt = 'first',
  onRetryAcknowledged,
  revealedHalf,
  letterGap,
  magicDemo,
  externalFeedback = false,
  magicReset = 0,
}: SpellTilesProps) {
  const freeSpelling = hideSpellingLength && spellingLevel === 6 && !letterGap
  // The catalog may store a British spelling plus an AmE alternative. Do not
  // make the learner spell the annotation itself; size the board for either
  // real spelling and allow submission as soon as one is complete.
  const spellingAnswers = useMemo(
    () => letterGap
      ? [word]
      : acceptedSpellings(entry ?? word).filter((answer) => !/[()]/.test(answer)),
    [entry, letterGap, word],
  )
  const slotTemplate = useMemo(
    () =>
      spellingAnswers.reduce(
        (longest, answer) => (answer.length > longest.length ? answer : longest),
        spellingAnswers[0] ?? word,
      ),
    [spellingAnswers, word],
  )
  const primarySpelling = spellingAnswers[0] ?? word
  const lockedCount =
    !freeSpelling && magicReset === 0 && revealedHalf && revealedHalf > 0
      ? Math.min(revealedHalf, primarySpelling.length)
      : 0
  const fillLetters = letterGap?.mode === 'letters'
  const runs = fillLetters ? [] : letterGap?.mask.match(/_+/g) ?? []
  const optionLabel = (option: string) => {
    if (runs.length <= 1) return option
    let start = 0
    return runs.map(({ length }) => {
      const part = option.slice(start, start + length)
      start += length
      return part
    }).join('_')
  }

  const [groups, setGroups] = useState<Record<number, number>>({})
  const [poolState] = useState<PoolState>(() => {
    if (spellingLevel) {
      // A fresh pair varies the distractors even when the word stays at the same level.
      const seed = pairId ? Number.parseInt(pairId.slice(0, 8), 16) : undefined
      const options = spellingPool(spellingAnswers, entry, spellingLevel, letterGap?.mask, alternatives, seed)
      const pool = shuffle(options, seed)
      return buttonStyle === 'jelly'
        ? { style: 'jelly', pool, tilePresets: pickNonAdjacentJellyPresets(pool.length) }
        : { style: 'candy', pool, tilePresets: pickNonAdjacentCandyPresets(pool.length + 1) }
    }
    if (letterGap && letterGap.mode !== 'letters') {
      const pool = letterGap.preserveOrder || Math.random() < 0.5 ? letterGap.options : [...letterGap.options].reverse()
      return buttonStyle === 'jelly'
        ? { style: 'jelly', pool, tilePresets: pickNonAdjacentJellyPresets(pool.length) }
        : { style: 'candy', pool, tilePresets: pickNonAdjacentCandyPresets(pool.length) }
    }

    const letters = letterGap
      ? word.split('').filter((_, index) => letterGap.mask[index] === '_')
      : spellingAnswers.join('').replace(/ /g, '').split('')
    const uniqueLetters = [...new Set(letters)].sort()
    const wordLetterSet = new Set(uniqueLetters)
    const alphabet = 'abcdefghijklmnopqrstuvwxyz'

    const consecutivePairs = new Set<string>()
    for (let i = 0; i < letters.length - 1; i++) {
      consecutivePairs.add(letters[i] + letters[i + 1])
    }

    const chosen = new Set<string>()

    for (let i = 0; i < uniqueLetters.length - 1; i++) {
      const a = uniqueLetters[i],
        b = uniqueLetters[i + 1]
      if (consecutivePairs.has(a + b)) {
        const ai = alphabet.indexOf(a),
          bi = alphabet.indexOf(b)
        for (let j = ai + 1; j < bi; j++) {
          const ch = alphabet[j]
          if (!wordLetterSet.has(ch) && !chosen.has(ch)) {
            chosen.add(ch)
            break
          }
        }
      }
    }

    const target = fillLetters
      ? Math.max(3, 6 - uniqueLetters.length)
      : letters.length >= 10
        ? 0
        : Math.min(Math.ceil(letters.length * 0.5), 10 - uniqueLetters.length)

    if (chosen.size < target) {
      const candidates = alphabet.split('').filter((c) => !wordLetterSet.has(c) && !chosen.has(c))
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
      }
      for (const ch of candidates) {
        if (chosen.size >= target) break
        chosen.add(ch)
      }
    }

    const hasDangerousPair = (arr: string[]) => {
      for (let i = 0; i < arr.length - 1; i++) {
        if (consecutivePairs.has(arr[i] + arr[i + 1])) return true
      }
      return false
    }

    const sorted = [...uniqueLetters, ...chosen].sort()
    let pool: string[] = sorted
    if (hasDangerousPair(sorted)) {
      const arr = [...sorted]
      for (let shufflePass = 0; shufflePass < 20; shufflePass++) {
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[arr[i], arr[j]] = [arr[j], arr[i]]
        }
        if (!hasDangerousPair(arr)) {
          pool = arr
          break
        }
      }
    }

    if (buttonStyle === 'jelly') {
      // jelly 模式空格砖单独用 cyan 色，所以这里只给字母分配色
      return {
        style: 'jelly',
        pool,
        tilePresets: pickNonAdjacentJellyPresets(pool.length),
      }
    }
    // candy 模式空格砖也走糖果造型，所以多分一个 preset
    return {
      style: 'candy',
      pool,
      tilePresets: pickNonAdjacentCandyPresets(pool.length + 1),
    }
  })

  // A hint or partial correction can split a grapheme.
  const splitGroups = !freeSpelling && !!spellingLevel && (attempt === 'retry' || lockedCount > 0)
  const pool = useMemo(() => splitGroups
    ? [...new Set(poolState.pool.join('').split(''))].sort()
    : poolState.pool, [poolState, splitGroups])

  const [placed, setPlaced] = useState<(string | null)[]>(() => {
    if (freeSpelling) return []
    if (letterGap) {
      const previous = letterGap.mode === 'letters' && attempt === 'retry' ? letterGap.previousAnswer : undefined
      return letterGap.mask.split('').map((char, i) =>
        char !== '_' ? char : previous?.[i] === word[i] ? word[i] : null)
    }
    const arr: (string | null)[] = Array(slotTemplate.length).fill(null)
    for (let i = 0; i < lockedCount; i++) arr[i] = primarySpelling[i]
    return arr
  })

  const enteredSpelling = placed.filter((letter) => letter !== null).join('')
  const canSubmit = freeSpelling
    ? enteredSpelling.trim().length > 0
    : normalizeSpelling(enteredSpelling).length >= spellingAnswers.reduce(
        (minimum, answer) => Math.min(minimum, normalizeSpelling(answer).length),
        Number.POSITIVE_INFINITY,
      )
  const allFilled = !freeSpelling && placed.length === slotTemplate.length && placed.every((p) => p !== null)
  // Independent spelling has just one trailing blank, including the wand's next landing spot.
  const slotCount = !freeSpelling ? slotTemplate.length
    : magicDemo ? Math.min(magicDemo.count + 1, magicDemo.answer.length)
    : placed.length + (answered ? 0 : 1)

  const tileSizeSmall = fillLetters
    ? 'size-10 text-lg sm:size-14 sm:text-xl'
    : 'w-14 h-14 text-[1.25rem] sm:w-16 sm:h-16 sm:text-[1.4rem] md:w-[4.5rem] md:h-[4.5rem] md:text-[1.6rem]'

  const placeholderSize = 'text-[.95rem]'

  const [correctionSlots, setCorrectionSlots] = useState<Set<number> | null>(() =>
    fillLetters && attempt === 'retry'
      ? new Set(placed.flatMap((char, index) => char === null ? [index] : []))
      : null)
  const handlePoolTap = (choice: string) => {
    if (magicDemo || answered || allFilled || retryFeedback) return
    if (freeSpelling) {
      setPlaced(previous => choice === ' ' && (!previous.length || previous.at(-1) === ' ')
        ? previous : [...previous, choice])
      return
    }
    const firstEmpty = placed.indexOf(null)
    if (firstEmpty === -1) return
    const next = [...placed]
    if (letterGap && letterGap.mode !== 'letters') {
      let choiceIndex = 0
      next.forEach((letter, i) => {
        if (letter === null) next[i] = choice[choiceIndex++]
      })
    } else if (spellingLevel && choice.length > 1) {
      const end = firstEmpty + choice.length
      if (end > placed.length || placed.slice(firstEmpty, end).some(letter => letter !== null)) return
      next.splice(firstEmpty, choice.length, ...choice.split(''))
      setGroups(previous => ({ ...previous, [firstEmpty]: choice.length }))
    } else {
      next[firstEmpty] = choice
    }
    setPlaced(next)
    const value = next.join('')
    if (!next.includes(null) || (!letterGap && spellingAnswers.some(
      answer => normalizeSpelling(answer) === normalizeSpelling(value),
    ))) onSubmit(value)
  }

  const handlePlacedTap = (slotIdx: number) => {
    if (magicDemo || answered || retryFeedback || slotIdx < lockedCount) return
    if (freeSpelling) {
      setPlaced(previous => previous.filter((_, index) => index !== slotIdx))
      return
    }
    const start = Object.keys(groups).map(Number).find(i => i <= slotIdx && slotIdx < i + groups[i])
    if (start !== undefined) {
      const nextGroups = { ...groups }
      delete nextGroups[start]
      setGroups(nextGroups)
      setPlaced(prev => prev.map((letter, i) => i >= start && i < start + groups[start] ? null : letter))
      return
    }
    setPlaced((prev) => {
      const next = [...prev]
      next[slotIdx] = null
      return next
    })
  }

  const handleConfirm = () => {
    if (magicDemo || answered || retryFeedback || !canSubmit || (fillLetters && !allFilled)) return
    onSubmit(placed.join(''))
  }

  const [retryFeedback, setRetryFeedback] = useState<{
    correct: Set<number>
    wrong: Set<number>
  } | null>(null)

  const [previousMagicReset, setPreviousMagicReset] = useState(magicReset)
  if (previousMagicReset !== magicReset) {
    setPreviousMagicReset(magicReset)
    setGroups({})
    setPlaced(freeSpelling ? [] : Array(slotTemplate.length).fill(null))
    setRetryFeedback(null)
  }

  // Compute which tiles are right/wrong at the moment we enter the retry state.
  // Derived during render (with a transition guard) — not via a setState-in-effect.
  // At this transition `placed` still holds the just-submitted arrangement.
  const [prevAttempt, setPrevAttempt] = useState(attempt)
  if (prevAttempt !== attempt) {
    setPrevAttempt(attempt)
    setGroups({})
    if (freeSpelling && attempt === 'retry') {
      // Per-letter corrections would disclose where the answer ends.
      setPlaced([])
    } else if (fillLetters && attempt === 'retry') {
      const missed = new Set<number>()
      const corrected = placed.map((letter, index) => {
        if (letterGap?.mask[index] !== '_' || letter === word[index]) return letter
        missed.add(index)
        return null
      })
      setCorrectionSlots(missed)
      setPlaced(corrected)
    } else if (attempt === 'retry') {
      const correct = new Set<number>()
      const wrong = new Set<number>()
      const submitted = placed.filter((letter) => letter !== null).join('')
      const comparisonAnswer = spellingAnswers.reduce((best, answer) => {
        const bestMatches = Array.from(best).filter(
          (char, index) => submitted[index]?.toLowerCase() === char.toLowerCase(),
        ).length
        const answerMatches = Array.from(answer).filter(
          (char, index) => submitted[index]?.toLowerCase() === char.toLowerCase(),
        ).length
        return answerMatches > bestMatches ? answer : best
      }, spellingAnswers[0] ?? primarySpelling)
      for (let i = 0; i < slotTemplate.length; i++) {
        const ch = placed[i]
        if (ch == null) continue
        if (ch.toLowerCase() === comparisonAnswer[i]?.toLowerCase()) correct.add(i)
        else wrong.add(i)
      }
      setRetryFeedback({ correct, wrong })
    } else {
      setRetryFeedback(null)
    }
  }

  // Genuine side effect: after briefly showing the feedback, fly the wrong tiles
  // back to the tray. setStates here run inside a timeout (async), not synchronously.
  useEffect(() => {
    if (attempt !== 'retry') return
    if (freeSpelling) {
      onRetryAcknowledged?.()
      return
    }
    if (!retryFeedback) return
    const wrong = retryFeedback.wrong
    const t = setTimeout(() => {
      setPlaced((prev) => {
        const next = [...prev]
        wrong.forEach((i) => {
          if (i >= lockedCount) next[i] = null
        })
        return next
      })
      setRetryFeedback(null)
      onRetryAcknowledged?.()
    }, 700)
    return () => clearTimeout(t)
  }, [attempt, freeSpelling, retryFeedback, lockedCount, onRetryAcknowledged])

  const [retryHintSpell] = useState(() => pickMessage(RETRY_SPELL_MESSAGES))

  return (
    <div inert={!!magicDemo} className="flex w-full flex-col gap-2.5">
      {spellingLevel && <div className="text-center text-sm font-bold text-violet-200">
        {levels[spellingLevel].label}
        {pool.some(t => t.length > 1) && ' · 点组合可整组撤回'}
      </div>}
      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        {Array.from({ length: slotCount }, (_, slotIdx) => {
          const letter = magicDemo
            ? slotIdx < magicDemo.count
              ? (magicDemo.answer[slotIdx] ?? null)
              : null
            : placed[slotIdx] ?? null

          const magicLit =
            !!magicDemo && slotIdx < magicDemo.count && slotIdx < magicDemo.answer.length
          const grouped = Object.keys(groups).some(key => +key <= slotIdx && slotIdx < +key + groups[+key])
          const isCorrectSlot = retryFeedback?.correct.has(slotIdx)
          const isWrongSlot = retryFeedback?.wrong.has(slotIdx)
          const isLockedSlot = letterGap
            ? letterGap.mask[slotIdx] !== '_' || (correctionSlots !== null && !correctionSlots.has(slotIdx))
            : slotIdx < lockedCount

          if (letterGap && isLockedSlot && letter !== null && !/[a-z]/i.test(letter)) {
            return <span key={slotIdx} className="min-w-2 whitespace-pre font-bold">{letter}</span>
          }

          let cls = 'border-white/[.38] bg-white/[.05]'
          if (answered && isCorrect) {
            cls = 'border-[#4ade80] bg-[rgba(74,222,128,.08)]'
          } else if (correctionSlots?.has(slotIdx) && letter === null) {
            cls = 'border-rose-400 bg-rose-400/15 text-rose-200'
          } else if (isCorrectSlot) {
            cls = 'border-[#4ade80] bg-[rgba(74,222,128,.18)]'
          } else if (isWrongSlot) {
            cls =
              'border-[var(--rescue-flash-warn)] bg-[rgba(251,191,36,.12)] animate-[shakeReturn_.3s_ease]'
          } else if (answered) {
            // 最终答错（被吃）：保持安静中性，怪兽弹层会接管，不显示可点击态
            cls = 'border-white/[.18] bg-white/[.04]'
          } else if (isLockedSlot) {
            cls = 'border-[#a78bfa]/50 bg-[rgba(167,139,250,.08)]'
          } else if (letter) {
            cls = 'border-[#a78bfa] bg-[rgba(167,139,250,.1)] cursor-pointer'
          }

          return (
            <div
              key={slotIdx}
              data-magic-slot={slotIdx}
              style={
                magicLit
                  ? {
                      borderColor: MAGIC_STAR_COLOR,
                      backgroundColor: 'rgba(162,238,255,.1)',
                      boxShadow: '0 3px 0 rgba(162,238,255,.3)',
                    }
                  : undefined
              }
              onClick={() => {
                if (letter && !answered && !isLockedSlot) handlePlacedTap(slotIdx)
              }}
              className={`${tileSizeSmall} ${grouped ? 'underline decoration-violet-300 decoration-2 underline-offset-4' : ''} font-nunito flex touch-manipulation items-center justify-center rounded-lg border-2 font-black text-[#f0f0ff] transition-[transform,background,border-color] duration-150 ease-out select-none [-webkit-tap-highlight-color:transparent] ${letter && !answered && !isLockedSlot ? 'animate-pop-in cursor-pointer active:scale-90' : ''} ${cls}`}
            >
              <span
                style={magicDemo ? { color: MAGIC_STAR_COLOR } : undefined}
                className={`transition-opacity duration-200 ${magicDemo?.fading ? 'opacity-0' : 'opacity-100'} `}
              >
                {freeSpelling && letter === ' ' ? '␣' : letter ?? <span className={`text-white/35 ${placeholderSize}`}>_</span>}
              </span>
            </div>
          )
        })}
      </div>

      {magicDemo?.holding && (
        <div className="text-center text-sm font-bold text-amber-200">记住了吗？轮到你啦</div>
      )}

      {/* Pool tiles — render mode depends on buttonStyle */}
      {!answered &&
        (letterGap && pool.some((option) => optionLabel(option).length > 5) ? (
          <div className="mt-1 flex w-full flex-wrap justify-center gap-3">
            {pool.map((option) => (
              <Button key={option} type="button" size="3" onClick={() => handlePoolTap(option)}>
                {optionLabel(option)}
              </Button>
            ))}
          </div>
        ) : poolState.style === 'candy' ? (
          <div
            className={`mt-6 grid w-full justify-center transition-opacity ${allFilled ? 'opacity-60' : ''}`}
            style={{ gridTemplateColumns: `repeat(auto-fit, ${CANDY_TILE_SIZE}px)` }}
          >
            {(letterGap ? pool : [...pool, ' ']).map((letter, i) => {
              const isSpace = letter === ' '
              const label = isSpace ? '␣' : optionLabel(letter)
              return (
                <CandyButton
                  key={i}
                  config={{
                    ...CANDY_PRESETS[poolState.tilePresets[i % poolState.tilePresets.length]],
                    id: isSpace ? 'pool-space' : `pool-${i}-${letter}`,
                    emoji: label,
                    textSize: isSpace ? 30 : Math.min(38, 72 / label.length),
                    textColor: '#ffffff',
                    textWeight: 900,
                  }}
                  label={isSpace ? '空格' : label}
                  showLabel={false}
                  size={CANDY_TILE_SIZE}
                  rotation={TILE_ROTATIONS[i % TILE_ROTATIONS.length]}
                  particleBurst="local"
                  onClick={() => handlePoolTap(letter)}
                />
              )
            })}
          </div>
        ) : (
          <div className="mt-1 flex w-full flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            {pool.map((letter, i) => (
              <JellyButton
                key={i}
                preset={poolState.tilePresets[i % poolState.tilePresets.length]}
                onClick={() => handlePoolTap(letter)}
                rotation={TILE_ROTATIONS[i % TILE_ROTATIONS.length]}
                animationDelay={i * 35}
              >
                <span className={letter.length > 1 ? 'text-base' : undefined}>{optionLabel(letter)}</span>
              </JellyButton>
            ))}
            {!letterGap && (
              <JellyButton
                preset="cyan"
                onClick={() => handlePoolTap(' ')}
                rotation={TILE_ROTATIONS[pool.length % TILE_ROTATIONS.length]}
                animationDelay={pool.length * 35}
                ariaLabel="空格"
              >
                <span className="text-[clamp(1.1rem,3.5vw,1.4rem)] tracking-[.4em] [text-shadow:0_2px_0_rgba(8,51,68,.3)]">
                  ␣
                </span>
              </JellyButton>
            )}
          </div>
        ))}

      {freeSpelling && !answered && !magicDemo && (
        <div className="mt-1 flex flex-wrap justify-center gap-3">
          <Button type="button" variant="soft" color="gray" size="3" className="min-h-12"
            disabled={!placed.length} onClick={() => handlePlacedTap(placed.length - 1)}>
            撤回
          </Button>
          <Button type="button" color="amber" size="3" className="min-h-12 flex-1"
            disabled={!canSubmit} onClick={handleConfirm}>
            确认拼写
          </Button>
        </div>
      )}
      {/* A shorter alternative may be complete before the last slot. */}
      {!freeSpelling && !retryFeedback && !allFilled && !letterGap && canSubmit && !answered && !magicDemo && (
        <Button
          type="button"
          onClick={handleConfirm}
          variant="outline"
          color="amber"
          size="3"
          className={fillLetters || spellingLevel
            ? 'relative mt-1 min-h-12 w-full bg-[#ffcf52]! font-bold text-[#422600]!'
            : 'relative mt-1 min-h-[68px]'}
        >
          ✓ 确认答案
        </Button>
      )}

      {/* Feedback */}
      {!externalFeedback && attempt === 'done' && isCorrect === true && (
        <div className="rounded-[10px] bg-[rgba(74,222,128,.12)] p-2.5 text-center text-[.86rem] font-bold text-[#4ade80]">
          ✓ 正确！🎉
        </div>
      )}
      {!externalFeedback && attempt === 'retry' && (
        <div
          role="status"
          aria-live="polite"
          className="animate-[fade-up_.2s_ease] rounded-2xl border border-[var(--rescue-flash-warn)]/40 bg-[rgba(251,191,36,.08)] px-4 py-3 text-center text-[.88rem] font-bold text-[#fbbf24]"
        >
          {freeSpelling ? '再试一次，拼好后点「确认拼写」。' : retryHintSpell}
        </div>
      )}
    </div>
  )
}
