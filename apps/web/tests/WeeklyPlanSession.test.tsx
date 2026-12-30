import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WordEntry, WeeklyPlan } from '@rosie/core'
import { todayStr, practicePendingLocalKey } from '@rosie/core'

// ── External-system mocks ────────────────────────────────────────────────────
vi.mock('@rosie/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@rosie/core')>()
  return {
    ...actual,
    patchWeeklyPlanCloudProgress: vi.fn(async (_user, _plan, patch) => patch({})),
    patchWeeklyPendingSession: vi.fn(async () => ({})),
    useAuth: () => ({ user: mockUser }),
    useImmersive: () => ({ isImmersive: false, setIsImmersive: mockSetIsImmersive }),
    supabase: {
      from: () => ({
        update: () => ({
          eq: () => ({ eq: () => Promise.resolve({ error: null }) }),
        }),
        upsert: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
        delete: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
        select: () => ({
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
        }),
      }),
    },
  }
})

// ── Context mocks ────────────────────────────────────────────────────────────
const mockUser = { id: 'user-1', email: 'test@example.com' }
const mockSetIsImmersive = vi.fn()

const mockRecordBatch = vi.fn()
// Mock the WordsContext module itself: WeeklyPlanSession imports useWordsContext
// from '../../WordsContext' internally, so mocking the '@rosie/english' barrel
// export would not intercept that call.
vi.mock('@rosie/english/WordsContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@rosie/english/WordsContext')>()
  return {
    ...actual,
    useWordsContext: () => ({
      masteryMap: {},
      recordBatch: mockRecordBatch,
      practiceButtonStyle: 'candy',
      setPracticeButtonStyle: vi.fn(),
    }),
  }
})

const mockAwardStars = vi.fn(() => Promise.resolve())
vi.mock('@rosie/rewards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@rosie/rewards')>()
  return {
    ...actual,
    useStarHud: () => ({
      yellowBalance: 0,
      redBalance: 0,
      blueBalance: 0,
      session: { yellow: 0, red: 0, blue: 0 },
      bursts: [],
      awardStars: mockAwardStars,
      consumeBurst: vi.fn(),
      refresh: vi.fn(() => Promise.resolve()),
    }),
    StarProgressBar: () => <div data-testid="star-progress" />,
  }
})

// ── Child-component mocks ────────────────────────────────────────────────────
// These components are relative-imported inside @rosie/english, so the mocks
// must target the same files via the package's subpath exports.
type AnyProps = Record<string, unknown>

vi.mock('@rosie/english/components/words/StudyPhase', () => ({
  default: (props: AnyProps) => {
    const entry = props.entry as WordEntry
    return (
      <div data-testid="study-phase">
        <div data-testid="study-word">{entry?.word ?? ''}</div>
        <div data-testid="study-idx">{String(props.currentIdx)}</div>
        <div data-testid="study-total">{String(props.totalCount)}</div>
        <button data-testid="study-back" onClick={props.onBack as () => void}>
          back
        </button>
        <button data-testid="study-complete" onClick={props.onComplete as () => void}>
          {String(props.completeButtonText)}
        </button>
      </div>
    )
  },
}))

// QuizCard was replaced by QuizQuestionBody + useQuizRunner; keep the old test
// surface by driving the runner directly.
vi.mock('@rosie/english/components/words/QuizQuestionBody', () => ({
  default: (props: AnyProps) => {
    const question = props.question as { word: WordEntry; type: string }
    const runner = props.runner as {
      handleMCAnswer: (word: string) => void
      requestAdvance: () => void
    }
    return (
      <div data-testid="quiz-card">
        <div data-testid="quiz-word">{question.word.word}</div>
        <div data-testid="quiz-type">{question.type}</div>
        <div data-testid="quiz-idx">{String(props.questionKey)}</div>
        <div data-testid="quiz-total">{String(props.total)}</div>
        <button
          data-testid="quiz-answer-correct"
          onClick={() => runner.handleMCAnswer(question.word.word)}
        >
          mark correct
        </button>
        <button data-testid="quiz-next" onClick={() => runner.requestAdvance()}>
          next
        </button>
      </div>
    )
  },
}))

vi.mock('@rosie/english/components/words/DoneSummary', () => ({
  default: (props: AnyProps) => (
    <div data-testid="done-summary">
      <div data-testid="done-score">{String(props.score)}</div>
      <div data-testid="done-total">{String(props.total)}</div>
    </div>
  ),
}))

vi.mock('@rosie/english/components/words/MasteryStatusPanel', () => ({
  default: () => <div data-testid="mastery-panel" />,
}))

// Import after mocks
import { WeeklyPlanSession, wordEntriesStore } from '@rosie/english'
import { matchesPlanAnswers, planAssignmentKey, writeLocalSessionSnapshot } from '@rosie/english/utils/weeklyPlanProgress'
import * as planSave from '@rosie/english/utils/saveConfiguredPlanProgress'
import { wordKey } from '@rosie/english'

function makeWord(word: string): WordEntry {
  return { unit: 'U1', lesson: 'L1', word, explanation: `def of ${word}` }
}

const words: WordEntry[] = [makeWord('alpha'), makeWord('beta'), makeWord('gamma')]
const vocab: WordEntry[] = [
  ...words,
  makeWord('delta'),
  makeWord('epsilon'),
  makeWord('zeta'),
  makeWord('eta'),
]

const SELECTED_DATE = '2026-05-28' // a Thursday — week start

function makePlan(): WeeklyPlan {
  return {
    id: 'plan-1',
    weekStart: SELECTED_DATE,
    unit: 'U1',
    lesson: 'L1',
    weekStartDay: 4,
    newWordsPerDay: 3,
    days: Array.from({ length: 7 }, (_, i) => {
      const day = 28 + i
      return {
        date: `2026-05-${String(day).padStart(2, '0')}`,
        newWordKeys: i === 0 ? words.map(wordKey) : [],
      }
    }),
    progress: {},
  }
}

const STORAGE_KEY = practicePendingLocalKey(mockUser.id, 'english_weekly', 'plan-1')
function seedQuizSnapshot(index: number, version = 3) {
  const stash = { ...makeQuizSnapshot(index), version }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, date: todayStr(), savedAt: stash.savedAt, stash }))
}
const onBack = vi.fn()

beforeEach(() => {
  // Session stashes moved from sessionStorage to localStorage (day-scoped TTL).
  sessionStorage.clear()
  localStorage.clear()
  mockRecordBatch.mockClear()
  mockSetIsImmersive.mockClear()
  mockAwardStars.mockClear()
  onBack.mockClear()
})

function makeQuizSnapshot(curQ: number) {
  const quizQs = [
    { key: wordKey(words[0]), type: 'A' as const, kind: 'consolidate' as const },
    { key: wordKey(words[1]), type: 'A' as const, kind: 'consolidate' as const },
    { key: wordKey(words[2]), type: 'A' as const, kind: 'consolidate' as const },
  ]
  const quizResults = Array.from({ length: curQ }, (_, i) => ({
    key: wordKey(words[i % words.length]),
    correct: i % 2 === 0,
  }))
  return {
    version: 3,
    savedAt: new Date().toISOString(),
    phase: 'quiz' as const,
    selectedDate: SELECTED_DATE,
    subTask: 'all' as const,
    studyIdx: 0,
    words: words.map((w) => ({
      key: wordKey(w),
      kind: 'consolidate' as const,
    })),
    quizQs,
    curQ,
    quizResults,
  }
}

describe('Configured daily plan resume', () => {
  afterEach(() => { vi.restoreAllMocks() })

  function dailyRound() {
    const plan: WeeklyPlan = {
      ...makePlan(), planKind: 'daily', days: makePlan().days.slice(0, 1),
      practice: { mode: 'all', consolidateTypes: ['A'], previewTypes: ['A'] },
    }
    const snap = makeQuizSnapshot(2)
    const draft = {
      ...snap, version: 3 as const, dailyAssignment: planAssignmentKey(plan), rewardRoundId: 'round',
      quizResults: snap.quizResults.map((result, index) => ({
        ...result, planAttempt: {
          ...result, id: String(index), task: 'A' as const, at: snap.savedAt, day: SELECTED_DATE, independent: true,
        },
      })),
    }
    writeLocalSessionSnapshot(mockUser.id, plan.id!, draft)
    return { plan, draft }
  }

  it('keeps all answers across a reload before the vocabulary arrives', async () => {
    const { plan, draft } = dailyRound()
    const library = vi.spyOn(wordEntriesStore, 'useSessionData')
      .mockReturnValue({ data: [], isLoading: true, error: null })
    const page = <WeeklyPlanSession initialPlan={plan} vocab={[]} onBack={onBack} />
    const loading = render(page)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).stash).toEqual(draft)
    loading.unmount()
    library.mockReturnValue({ data: vocab, isLoading: false, error: null })
    render(page)
    expect(screen.getByTestId('quiz-word')).toHaveTextContent('gamma')
    await userEvent.click(screen.getByRole('button', { name: /暂存/ }))
    expect(await screen.findByText(/本轮已答 2\/3 题/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).stash.quizResults).toEqual(draft.quizResults)
  })

  it('uses the intact cloud answers when a newer local copy lost them in the same round', () => {
    const { plan, draft } = dailyRound()
    plan.pendingSession = draft
    writeLocalSessionSnapshot(mockUser.id, plan.id!, {
      ...draft, savedAt: new Date(Date.parse(draft.savedAt) + 10).toISOString(), quizResults: [],
    })
    vi.spyOn(wordEntriesStore, 'useSessionData').mockReturnValue({ data: vocab, isLoading: false, error: null })
    render(<WeeklyPlanSession initialPlan={plan} vocab={[]} onBack={onBack} />)
    expect(screen.getByTestId('quiz-idx')).toHaveTextContent('2')
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).stash.quizResults).toEqual(draft.quizResults)
  })

  it('does not score a round with missing answers or silently start over', () => {
    const { plan, draft } = dailyRound()
    writeLocalSessionSnapshot(mockUser.id, plan.id!, { ...draft, quizResults: [] })
    vi.spyOn(wordEntriesStore, 'useSessionData').mockReturnValue({ data: vocab, isLoading: false, error: null })
    render(<WeeklyPlanSession initialPlan={plan} vocab={[]} onBack={onBack} autoStart />)
    expect(screen.getByText(/暂存的答题记录不完整/)).toBeInTheDocument()
    expect(screen.queryByTestId('quiz-card')).toBeNull()
    expect(screen.queryByTestId('done-summary')).toBeNull()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).stash.curQ).toBe(2)
    expect(mockRecordBatch).not.toHaveBeenCalled()
  })

  it('resumes the final answer during feedback and scores every slot once', async () => {
    const { plan, draft } = dailyRound()
    vi.spyOn(wordEntriesStore, 'useSessionData').mockReturnValue({ data: vocab, isLoading: false, error: null })
    const save = vi.spyOn(planSave, 'saveConfiguredPlanProgress').mockResolvedValue({
      progress: {}, pendingSession: undefined, weekCompletion: undefined,
    })
    const page = <WeeklyPlanSession initialPlan={plan} vocab={[]} onBack={onBack} />
    const first = render(page)
    await userEvent.click(screen.getByTestId('quiz-answer-correct'))
    first.unmount()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).stash.quizResults).toHaveLength(3)
    render(page)
    await userEvent.click(screen.getByTestId('quiz-next'))
    expect(await screen.findByTestId('done-score')).toHaveTextContent('2')
    expect(screen.getByTestId('done-total')).toHaveTextContent('3')
    expect(save).toHaveBeenCalledTimes(1)
    const attempts = save.mock.calls[0][3]
    expect(attempts.slice(0, 2)).toEqual(draft.quizResults.map(result => result.planAttempt))
    expect(attempts).toHaveLength(3)
    expect(mockAwardStars).toHaveBeenCalledTimes(1)
  })

  it('rejects a partial or mismatched 42-question settlement even if all remaining answers are correct', () => {
    const slots = Array.from({ length: 42 }, (_, i) => ({
      key: String(i % 21), type: 'C' as const, kind: 'consolidate' as const,
      pair: { id: String(i % 21), level: 3 as const, position: i < 21 ? 1 as const : 2 as const },
    }))
    const results = slots.map(({ key, pair }, index) => ({
      key, correct: true, planAttempt: {
        key, pair, id: String(index), task: 'C' as const, day: SELECTED_DATE,
        at: new Date().toISOString(), correct: true, independent: true,
      },
    }))
    expect(matchesPlanAnswers(slots, results.slice(35))).toBe(false)
    expect(matchesPlanAnswers(slots, results)).toBe(true)
    expect(matchesPlanAnswers(slots, [...results.slice(21), ...results.slice(0, 21)])).toBe(false)
  })
})

describe('WeeklyPlanSession — session restore on accidental exit', () => {
  it('restores to the exact quiz question that was in progress', () => {
    seedQuizSnapshot(1)

    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />)

    expect(screen.getByTestId('quiz-card')).toBeInTheDocument()
    expect(screen.queryByTestId('study-phase')).toBeNull()
    expect(screen.getByTestId('quiz-idx')).toHaveTextContent('1')
    expect(screen.getByTestId('quiz-total')).toHaveTextContent('3')
    expect(screen.getByTestId('quiz-word')).toHaveTextContent('beta')
  })

  it('discards snapshots with a mismatched version', () => {
    seedQuizSnapshot(2, 999)

    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />)
    // Falls back to week-view (no quiz, no study, no done — that's the default)
    expect(screen.queryByTestId('quiz-card')).toBeNull()
    expect(screen.queryByTestId('study-phase')).toBeNull()
  })

  it('persists the active quiz to localStorage so reload picks up where you left off', () => {
    seedQuizSnapshot(1)

    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />)

    // After mount, the persistence effect re-writes the snapshot. Validate shape.
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').stash
    expect(persisted.version).toBe(3)
    expect(persisted.phase).toBe('quiz')
    expect(persisted.selectedDate).toBe(SELECTED_DATE)
    expect(persisted.curQ).toBe(1)
    expect(persisted.quizQs.length).toBe(3)
  })
})

describe('WeeklyPlanSession — 回到记忆 restarts the quiz', () => {
  it('does not create a draft on an untouched first card or first question', async () => {
    const user = userEvent.setup()
    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack}
      autoStart startDate={SELECTED_DATE} />)
    expect(screen.getByTestId('study-idx')).toHaveTextContent('0')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    await user.click(screen.getByTestId('study-complete'))
    expect(screen.getByTestId('quiz-idx')).toHaveTextContent('0')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('clears quizQs/curQ/score and returns to study word 0', async () => {
    const user = userEvent.setup()
    seedQuizSnapshot(2)

    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />)
    expect(screen.getByTestId('quiz-card')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /回到记忆/ }))

    expect(screen.getByTestId('study-phase')).toBeInTheDocument()
    expect(screen.queryByTestId('quiz-card')).toBeNull()
    expect(screen.getByTestId('study-idx')).toHaveTextContent('0')
    expect(screen.getByTestId('study-word')).toHaveTextContent('alpha')

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').stash
    expect(persisted.phase).toBe('study')
    expect(persisted.studyIdx).toBe(0)
    expect(persisted.quizQs).toEqual([])
    expect(persisted.curQ).toBe(0)
    expect(persisted.quizResults).toEqual([])
    // The session's word list survives — only quiz progress is cleared
    expect(persisted.words.length).toBe(3)
  })

  it('after 回到记忆, a fresh mount (simulated reload) does NOT resume the prior quiz', async () => {
    const user = userEvent.setup()
    seedQuizSnapshot(2)

    const { unmount } = render(
      <WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />,
    )
    await user.click(screen.getByRole('button', { name: /回到记忆/ }))
    unmount()

    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />)
    expect(screen.getByTestId('study-phase')).toBeInTheDocument()
    expect(screen.queryByTestId('quiz-card')).toBeNull()
    expect(screen.getByTestId('study-idx')).toHaveTextContent('0')
  })

  it('生成全新题目 — starting the quiz after 回到记忆 builds a brand-new question list', async () => {
    const user = userEvent.setup()
    seedQuizSnapshot(2)

    render(<WeeklyPlanSession initialPlan={makePlan()} vocab={vocab} onBack={onBack} />)
    await user.click(screen.getByRole('button', { name: /回到记忆/ }))

    await user.click(screen.getByTestId('study-complete'))

    expect(screen.getByTestId('quiz-card')).toBeInTheDocument()
    expect(screen.getByTestId('quiz-idx')).toHaveTextContent('0')

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').stash
    expect(persisted.phase).toBe('quiz')
    expect(persisted.curQ).toBe(0)
    expect(persisted.quizResults).toEqual([])
    expect(persisted.quizQs.length).toBeGreaterThan(0)
  })
})
