'use client'

import { useState, useMemo, useEffect } from 'react'
import { pickMessage, RETRY_SPELL_MESSAGES, type WordEntry } from '@rosie/core'
import { CandyButton, CANDY_PRESETS, DEFAULT_PRESET_ORDER } from '@rosie/ui'
import { JellyButton, JELLY_TILE_SIZE_DEFAULT, pickNonAdjacentJellyPresets, type JellyPresetKey } from '@rosie/ui'
import { MAGIC_STAR_COLOR } from './MagicWand'
import LetterGapBoard from './LetterGapBoard'
import WordSubmitButton from './WordSubmitButton'
import type { SpellingLevel } from '@rosie/core'
import { avoidCombinationAnswerOrder, combinationTileCounts, levels, spellingPool, writingChunks } from '../../utils/spellingTraining'
import { acceptedSpellings, gapSpellings, normalizeSpelling, shuffle } from '../../utils/english-helpers'
import { Button } from '@rosie/ui/themes'
import { DEFAULT_SPELL_BUTTON_STYLE, type SpellButtonStyle } from './spellButtonStyle'

export type { SpellButtonStyle } from './spellButtonStyle'

type SpellTilesProps = {
  spellingLevel?: SpellingLevel
  hideSpellingLength?: boolean
  pairId?: string
  entry?: WordEntry
  onSubmit: (val: string) => void
  answered: boolean
  submittedAnswer?: string | null
  isCorrect: boolean | null
  /** C4 组合拼写使用等字号果冻砖，其他练习沿用所选样式。 */
  buttonStyle?: SpellButtonStyle
  /** 来自 useQuizRunner 的尝试态；默认 'first' */
  attempt?: 'first' | 'retry' | 'done'
  /** retry 飞回动画结束后调用，让上游清掉 isCorrect 以便二次提交 */
  onRetryAcknowledged?: () => void
  /** 半字母露出提示：预填并锁定前 N 个字母（按 word 顺序） */
  revealedHalf?: number
  /** 挖空题逐个填字母，重试时保留已填对的字母。 */
  letterGap?: { mask: string; mode: 'letters'; previousAnswer?: string }
  magicDemo?: { answer: string; count: number; fading: boolean; holding: boolean }
  externalFeedback?: boolean
  magicReset?: number
} & (
  | { word: string; letterPool?: never }
  // A challenge supplies only shuffled letters. Its answer and length stay on the server.
  | { word?: never; letterPool: string[]; spellingLevel: 6; hideSpellingLength: true; letterGap?: never; entry?: never }
)

type CandyPresetKey = keyof typeof CANDY_PRESETS
const CANDY_TILE_SIZE = 96
// Size a team by its text. The empty slot uses the same font and padding to keep the tray still.
const TEAM_TILE_SIZE =
  'w-max min-w-[clamp(3.75rem,17vw,5.5rem)] h-[clamp(3.5rem,15vw,4.5rem)] shrink-0 ' +
  'sm:min-w-[clamp(4.5rem,14vw,6.5rem)] sm:h-[clamp(4rem,12vw,5rem)] ' +
  'px-4 font-nunito text-[clamp(1.55rem,5.5vw,2rem)] font-black whitespace-nowrap'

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

function closestSpelling(answers: string[], submitted: string, fallback: string) {
  const matches = (answer: string) => Array.from(answer).filter(
    (char, i) => submitted[i]?.toLowerCase() === char.toLowerCase(),
  ).length
  return answers.reduce((best, answer) => matches(answer) > matches(best) ? answer : best, fallback)
}

export default function SpellTiles({
  word = '',
  letterPool,
  entry,
  onSubmit,
  spellingLevel,
  hideSpellingLength = false,
  pairId,
  answered,
  submittedAnswer,
  isCorrect,
  buttonStyle = DEFAULT_SPELL_BUTTON_STYLE,
  attempt = 'first',
  onRetryAcknowledged,
  revealedHalf,
  letterGap,
  magicDemo,
  externalFeedback = false,
  magicReset = 0,
}: SpellTilesProps) {
  const freeSpelling = hideSpellingLength && spellingLevel === 6 && !letterGap
  // Only letters are available in the gap tray. Keep separators in the answer
  // even when restoring a question that marked a space or punctuation as blank.
  const gapMask = letterGap && word.replace(/[a-z]/gi, (letter, i: number) => letterGap.mask[i] === '_' ? '_' : letter)
  // The catalog may store a British spelling plus an AmE alternative. Do not
  // make the learner spell the annotation itself; size the board for either
  // real spelling and allow submission as soon as one is complete.
  const spellingAnswers = useMemo(
    () => gapMask !== undefined
      ? entry ? gapSpellings(entry, word, gapMask) : [word]
      : acceptedSpellings(entry ?? word).filter((answer) => !/[()]/.test(answer)),
    [entry, gapMask, word],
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
  const chunkLevel = !letterGap && (spellingLevel === 4 || spellingLevel === 5) ? spellingLevel : undefined
  const showSpace = !letterGap && (spellingLevel !== 4 || spellingAnswers.some(answer => answer.includes(' ')))
  const lockedCount = useMemo(() => {
    if (freeSpelling || magicReset || !revealedHalf || letterGap) return 0
    // A hint must leave every spelling possible, even when the catalog title
    // includes the AmE annotation or the two spellings have different lengths.
    let count = Math.min(revealedHalf, ...spellingAnswers.map(answer => Math.ceil(answer.length / 2)))
    const chunks = chunkLevel ? spellingAnswers.flatMap(answer => writingChunks(answer, entry, chunkLevel)) : []
    while (count > 0 && (spellingAnswers.some(answer => !answer.startsWith(primarySpelling.slice(0, count))) ||
      chunks.some(({ positions }) => positions[0] < count && positions.includes(count)))) count--
    return count
  }, [chunkLevel, entry, freeSpelling, letterGap, magicReset, primarySpelling, revealedHalf, spellingAnswers])
  const fillLetters = gapMask !== undefined

  const tileLimits = useMemo(
    () => chunkLevel === 4 ? combinationTileCounts(spellingAnswers, entry, lockedCount) : null,
    [chunkLevel, spellingAnswers, entry, lockedCount],
  )
  const [groups, setGroups] = useState<Record<number, number>>({})
  const [poolState] = useState<PoolState>(() => {
    if (letterPool) {
      return { style: 'jelly', pool: letterPool, tilePresets: pickNonAdjacentJellyPresets(letterPool.length) }
    }
    const poolLevel = letterGap ? 3 : spellingLevel
    if (poolLevel) {
      // A fresh pair varies the distractors even when the word stays at the same level.
      const seed = pairId ? Number.parseInt(pairId.slice(0, 8), 16) : undefined
      const options = spellingPool(spellingAnswers, entry, poolLevel, gapMask, [], seed)
      const shuffled = shuffle(options, seed)
      const pool = chunkLevel === 4
        ? avoidCombinationAnswerOrder(shuffled, spellingAnswers, entry, lockedCount)
        : shuffled
      return chunkLevel === 4 || buttonStyle === 'jelly'
        ? { style: 'jelly', pool, tilePresets: pickNonAdjacentJellyPresets(pool.length) }
        : { style: 'candy', pool, tilePresets: pickNonAdjacentCandyPresets(pool.length + 1) }
    }
    const letters = spellingAnswers.join('').replace(/ /g, '').split('')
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

    const target = letters.length >= 10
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

  const pool = poolState.pool

  const [placed, setPlaced] = useState<(string | null)[]>(() => {
    if (answered && submittedAnswer) return submittedAnswer.split('')
    if (freeSpelling) return []
    if (fillLetters) {
      const previous = attempt === 'retry' ? letterGap?.previousAnswer : undefined
      const target = previous ? closestSpelling(spellingAnswers, previous, word) : word
      return gapMask.split('').map((char, i) =>
        char !== '_' ? char : previous?.[i] === target[i] ? target[i] : null)
    }
    const arr: (string | null)[] = Array(slotTemplate.length).fill(null)
    for (let i = 0; i < lockedCount; i++) arr[i] = primarySpelling[i]
    return arr
  })

  // Derive stock from the board so undo, retries and wand resets cannot drift.
  // A placed "tion" uses one tile, never the separate t, i, o or n tiles.
  const remaining = tileLimits && new Map(tileLimits)
  if (remaining) {
    for (let i = lockedCount; i < placed.length;) {
      const length = groups[i] ?? 1
      if (placed[i] !== null) {
        const tile = placed.slice(i, i + length).join('')
        remaining.set(tile, (remaining.get(tile) ?? 0) - 1)
      }
      i += length
    }
  }
  const isSpent = (tile: string) => remaining !== null && (remaining.get(tile) ?? 0) <= 0

  const enteredSpelling = placed.filter((letter) => letter !== null).join('')
  const allFilled = !freeSpelling && placed.length === slotTemplate.length && placed.every((p) => p !== null)
  const canSubmit = letterGap ? allFilled : freeSpelling
    ? enteredSpelling.trim().length > 0
    : normalizeSpelling(enteredSpelling).length >= spellingAnswers.reduce(
        (minimum, answer) => Math.min(minimum, normalizeSpelling(answer).length),
        Number.POSITIVE_INFINITY,
      )
  // Independent spelling has just one trailing blank, including the wand's next landing spot.
  const slotCount = !freeSpelling ? slotTemplate.length
    : magicDemo ? Math.min(magicDemo.count + 1, magicDemo.answer.length)
    : placed.length + (answered ? 0 : 1)

  const challengeTile = letterPool ? 'size-12 text-2xl sm:size-16' : undefined
  const tileSizeSmall = letterPool ? 'size-10 text-lg sm:size-12' : 'w-14 h-14 text-[1.25rem] sm:w-16 sm:h-16 sm:text-[1.4rem] md:w-[4.5rem] md:h-[4.5rem] md:text-[1.6rem]'

  const placeholderSize = 'text-[.95rem]'

  const [correctionSlots, setCorrectionSlots] = useState<Set<number> | null>(() =>
    fillLetters && attempt === 'retry'
      ? new Set(placed.flatMap((char, index) => char === null ? [index] : []))
      : null)
  const [gapCursor, setGapCursor] = useState(0)
  // Use the same destination for the pencil and the next tap. After filling
  // the last gap, wrap to any skipped slots. Full spelling still starts at 0.
  const nextEmpty = placed.indexOf(null, fillLetters ? gapCursor : 0)
  const inputSlot = nextEmpty === -1 && gapCursor > 0 ? placed.indexOf(null) : nextEmpty

  const selectGap = (index: number) => {
    setGapCursor(index)
    if (placed[index] !== null) setPlaced(prev => prev.map((letter, i) => i === index ? null : letter))
  }

  const handlePoolTap = (choice: string) => {
    if (magicDemo || answered || retryFeedback || isSpent(choice)) return
    if (freeSpelling) {
      setPlaced(previous => (letterPool && previous.length >= 160) || (choice === ' ' && (!previous.length || previous.at(-1) === ' '))
        ? previous : [...previous, choice])
      return
    }
    if (inputSlot === -1) return
    const next = [...placed]
    if (spellingLevel && choice.length > 1) {
      const end = inputSlot + choice.length
      if (end > placed.length || placed.slice(inputSlot, end).some(letter => letter !== null)) return
      next.splice(inputSlot, choice.length, ...choice.split(''))
      setGroups(previous => ({ ...previous, [inputSlot]: choice.length }))
    } else {
      next[inputSlot] = choice
    }
    if (fillLetters) setGapCursor(inputSlot + 1)
    setPlaced(next)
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
    if (magicDemo || answered || retryFeedback || !canSubmit) return
    onSubmit(placed.join(''))
  }

  const [retryFeedback, setRetryFeedback] = useState<{
    correct: Set<number>
    wrong: Set<number>
    retained: Record<number, number>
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
    if (!chunkLevel || attempt !== 'retry') setGroups({})
    if (freeSpelling && attempt === 'retry') {
      // Per-letter corrections would disclose where the answer ends.
      setPlaced([])
    } else if (fillLetters && attempt === 'retry') {
      const missed = new Set<number>()
      const target = closestSpelling(spellingAnswers, enteredSpelling, word)
      const corrected = placed.map((letter, index) => {
        if (gapMask[index] !== '_' || letter === target[index]) return letter
        missed.add(index)
        return null
      })
      setGapCursor(0)
      setCorrectionSlots(missed)
      setPlaced(corrected)
    } else if (attempt === 'retry') {
      const correct = new Set<number>()
      const wrong = new Set<number>()
      const comparisonAnswer = closestSpelling(spellingAnswers, enteredSpelling, primarySpelling)
      for (let i = 0; i < slotTemplate.length; i++) {
        const ch = placed[i]
        if (ch == null) continue
        if (ch.toLowerCase() === comparisonAnswer[i]?.toLowerCase()) correct.add(i)
        else wrong.add(i)
      }
      const retained: Record<number, number> = {}
      if (chunkLevel) {
        // Keep only complete correct tiles. A partially correct team must be
        // replaceable using the same candy tray on the second attempt.
        for (const { positions } of writingChunks(comparisonAnswer, entry, chunkLevel)) {
          if (positions.every(i => correct.has(i))) {
            retained[positions[0]] = positions.length
          } else {
            for (const i of positions) {
              if (correct.delete(i)) wrong.add(i)
            }
          }
        }
      }
      setRetryFeedback({ correct, wrong, retained })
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
      setGroups(retryFeedback.retained)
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
      {!letterPool && !fillLetters && spellingLevel && <div className="text-center text-sm font-bold text-violet-200">
        {levels[spellingLevel].label}
        {pool.some(t => t.length > 1) && ' · 点组合可整组撤回'}
      </div>}
      {fillLetters ? (
        <LetterGapBoard mask={gapMask} placed={placed} active={inputSlot} corrections={correctionSlots}
          answered={answered} isCorrect={isCorrect} onSelect={selectGap} />
      ) : <div className="flex w-full flex-wrap items-center justify-center gap-2">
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
          const isLockedSlot = slotIdx < lockedCount

          let cls = 'border-white/[.38] bg-white/[.05]'
          if (answered && isCorrect) {
            cls = 'border-[#4ade80] bg-[rgba(74,222,128,.08)]'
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
      </div>}

      {magicDemo?.holding && (
        <div className="text-center text-sm font-bold text-amber-200">记住了吗？轮到你啦</div>
      )}

      {/* C4 keeps one unbroken tile per team. Other modes use the selected style. */}
      {!answered &&
        (poolState.style === 'candy' ? (
          <div
            className={`mt-6 grid w-full justify-center transition-opacity ${allFilled ? 'opacity-60' : ''}`}
            style={{ gridTemplateColumns: `repeat(auto-fit, ${CANDY_TILE_SIZE}px)` }}
          >
            {(showSpace ? [...pool, ' '] : pool).map((letter, i) => {
              const isSpace = letter === ' '
              const label = isSpace ? '␣' : letter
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
            {pool.map((letter, i) => isSpent(letter) ? (
              <span key={i} aria-hidden="true" className={`${TEAM_TILE_SIZE} rounded-3xl border-2 border-dashed border-violet-200/20`}>
                <span className="invisible">{letter}</span>
              </span>
            ) : (
              <JellyButton
                key={i}
                preset={poolState.tilePresets[i % poolState.tilePresets.length]}
                sizeClassName={chunkLevel === 4 ? TEAM_TILE_SIZE : challengeTile}
                onClick={() => handlePoolTap(letter)}
                rotation={TILE_ROTATIONS[i % TILE_ROTATIONS.length]}
                animationDelay={i * 35}
              >
                {chunkLevel !== 4 && letter.length > 1 ? <span className="text-base">{letter}</span> : letter}
              </JellyButton>
            ))}
            {showSpace && (isSpent(' ') ? (
              <span aria-hidden="true" className={`${JELLY_TILE_SIZE_DEFAULT} rounded-3xl border-2 border-dashed border-violet-200/20`} />
            ) : (
              <JellyButton
                preset="cyan"
                sizeClassName={challengeTile}
                onClick={() => handlePoolTap(' ')}
                rotation={TILE_ROTATIONS[pool.length % TILE_ROTATIONS.length]}
                animationDelay={pool.length * 35}
                ariaLabel="空格"
              >
                <span className="text-[clamp(1.1rem,3.5vw,1.4rem)] tracking-[.4em] [text-shadow:0_2px_0_rgba(8,51,68,.3)]">
                  ␣
                </span>
              </JellyButton>
            ))}
          </div>
        ))}

      {!answered && !magicDemo && (
        <div className="mt-1 flex flex-wrap justify-center gap-3">
          {freeSpelling && <Button type="button" variant="soft" color="gray" size="3" className="min-h-12"
            disabled={!placed.length} onClick={() => handlePlacedTap(placed.length - 1)}>
            撤回
          </Button>}
          <WordSubmitButton className="flex-1" disabled={!canSubmit || !!retryFeedback} onClick={handleConfirm} />
        </div>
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
          {freeSpelling ? '再试一次，拼好后点「提交答案」。' : retryHintSpell}
        </div>
      )}
    </div>
  )
}
