// @rosie/chinese — 生字认读/会写 + 古诗背诵
import './chinese.css'

export { FavoriteButton as ChineseFavoriteButton } from './favorites/FavoriteButton'
export { ChineseFavoritesPage } from './favorites/FavoritesPage'
export type { WorkbookQuestion as ChineseWorkbookQuestion } from './favorites/questions'

export { CharacterChoiceExercise } from './special/ChoiceBoard'
export { textbookStrokeNames } from './utils/strokeName'

// Context
export { ChineseProvider, useChineseContext } from './context/ChineseContext'

// Hooks
export { useCharMastery } from './hooks/useCharMastery'
export type { CharMasteryMap, CharMasteryResult } from './hooks/useCharMastery'
export { useChineseCharData, buildLessonGroups } from './hooks/useChineseCharData'
export {
  useChineseRoadmapProgress,
  chineseRoadmapCatalogStore,
  ensureBookCatalog,
} from './hooks/useChineseRoadmapProgress'
export type {
  ChineseRoadmapProgress,
  ChineseRoadmapCatalog,
} from './hooks/useChineseRoadmapProgress'
export { useChineseBookLessons } from './hooks/useChineseBookLessons'
export { useChineseSpecialPlans, chineseSpecialPlanProgressStore } from './special/plans'
export { specialPracticeHref } from './special/selection'
export { recognizeInk, matchesInkStrokeCount, verifyOrderedInk, inspectOrderedInk, type InkInspection } from './special/recognizeInk'
export {
  useChineseRoadmapPlan,
  chineseRoadmapPlansStore,
  chineseRoadmapPlanRunsStore,
} from './hooks/useChineseRoadmapPlan'
export type {
  CreateChineseRoadmapPlanInput,
} from './hooks/useChineseRoadmapPlan'
export { useChineseCharAdmin } from './hooks/useChineseCharAdmin'
export type { CharEntryPatch, LessonPatch } from './hooks/useChineseCharAdmin'
export { useChineseWeeklyPlan } from './hooks/useChineseWeeklyPlan'
export { useActiveChineseBook, setActiveChineseBook } from './hooks/useActiveChineseBook'
export { useChineseWrong } from './hooks/useChineseWrong'
export type { ChineseWrongRow, ChineseWrongKind, ChineseWrongItemType } from './hooks/useChineseWrong'
export {
  useChineseReadingRecordings,
  chineseReadingRecordingsStore,
} from './hooks/useChineseReadingRecordings'
export * from './utils/chinese-reading-recording-helpers'
export type { ChineseReadingRecording } from './utils/chinese-reading-recording-helpers'

// Types
export type {
  ChineseCharProfile,
  ChineseLessonRow,
  ChineseLessonCharRow,
} from './types/chineseCharData'

// Utils
export * from './utils/chinese-helpers'
export * from './utils/chinese-phrase-helpers'
export * from './utils/chinese-accumulation-helpers'
export * from './utils/chinese-garden-helpers'
export * from './utils/chinese-lesson-passage-helpers'
export * from './utils/chinese-lesson-display'
export * from './utils/chinese-mastery-stats'
export * from './utils/chinese-roadmap'
export {
  CHINESE_PLAN_QUIZ_TYPES,
  type ChineseRoadmapPlanStatus,
  type ChinesePlanQuizType,
  type ChinesePlanRunSource,
  type PlanSessionPhase,
  type ChineseRoadmapPlan,
  type ChineseRoadmapPlanLessonRun,
  type ChineseRoadmapPlanRow,
  type ChineseRoadmapPlanLessonRunRow,
} from './utils/chineseRoadmapPlanTypes'
export {
  mapPlanRowToModel,
  mapPlanModelToRow,
  mapRunRowToModel,
  mapRunModelToRow,
} from './utils/chineseRoadmapPlanMappers'
export {
  resolveChinesePlanCreateStatus,
  buildChinesePlanPracticeHref,
  orderedPlanLessonKeys,
  currentBatchLessonKeys,
  isLessonCompleteForPlan,
  poemMatchesLessonMeta,
  presentPhasesForLesson,
  summarizeLessonPhases,
  computeAdvanceAfterBatch,
  buildPlanRoadmapNodes,
} from './utils/chineseRoadmapPlanLogic'
/** TS backup only — runtime reads Supabase via useChineseCharData */
export * from './utils/g1b'
export { CHINESE_BOOKS, getChineseBook, isChineseBookSlug, type ChineseBookSlug } from './utils/chinese-books'
export { savePreferredChineseBook } from './utils/chinese-book-preference'
export { chineseRoute, parseBookSlugFromPath } from './utils/chinese-routes'
export {
  getBookAccumulation,
  getBookLessonPassages,
  getBookPoems,
  getLessonPassageForBook,
  getBookPinyinWriteWords,
  isTextHeld,
  isCharHeld,
} from './utils/chinese-book-content'
export { default as ChinesePoemsPage } from './components/ChinesePoemsPage'
export { ChinesePageHeader, ChinesePageShell } from './components/ChinesePageLayout'
export type {
  ChinesePageHeaderProps,
  ChinesePageShellProps,
  ChinesePageWidth,
} from './components/ChinesePageLayout'

// Components
export { default as WordFlashCard } from './components/chars/WordFlashCard'
export { default as CharFlashCard } from './components/chars/CharFlashCard'
export { default as CharWriter } from './components/chars/CharWriter'
export type { CharWriterProps } from './components/chars/CharWriter'
export { default as CharQuizRunner } from './components/chars/CharQuizRunner'
export type { CharQuizItem } from './components/chars/CharQuizRunner'
export { default as PoemList, type ChineseStudyTarget } from './components/poems/PoemList'
export { default as PoemRecite } from './components/poems/PoemRecite'
export { default as PhraseQuizRunner } from './components/phrases/PhraseQuizRunner'
export { default as AccumulationQuizRunner } from './components/accumulation/AccumulationQuizRunner'
export { default as ChineseAccumulationPage } from './components/ChineseAccumulationPage'
export { default as ChineseGardenQuizPage } from './components/ChineseGardenQuizPage'
export { default as ChineseUnitPage } from './components/ChineseUnitPage'
export { default as LessonPassageView } from './components/units/LessonPassageView'
export { default as ChineseReadingIndexPage } from './components/reading/ChineseReadingIndexPage'
export { default as ChineseReadingPassagePage } from './components/reading/ChineseReadingPassagePage'
export { default as ChineseReadingRecordingsPage } from './components/reading/ChineseReadingRecordingsPage'
export { default as LessonPassageReader } from './components/reading/LessonPassageReader'
export { default as PassageRecorder } from './components/reading/PassageRecorder'
export type { PassageRecorderProps } from './components/reading/PassageRecorder'
export { default as ChineseWrongPage } from './components/ChineseWrongPage'
export { default as ChineseHomePage } from './components/ChineseHomePage'
export { default as ChineseLandingPage } from './components/ChineseLandingPage'
export { default as ChineseSpecialPage } from './special/ChineseSpecialPage'
export { default as ChineseDailyCard } from './components/ChineseDailyCard'
export { default as ChineseMasteryStatsBar } from './components/ChineseMasteryStatsBar'
export { default as ChineseDailyPage } from './components/ChineseDailyPage'
export { default as ChineseCharQuizPage } from './components/ChineseCharQuizPage'
export { default as ChineseCharWritingPage } from './components/ChineseCharWritingPage'
export { default as ChineseCharsPage } from './components/ChineseCharsPage'
export { default as ChineseCharCardsPage } from './components/ChineseCharCardsPage'
export { default as ChineseCharsPracticeSession } from './components/chars/ChineseCharsPracticeSession'
export { default as ChinesePinyinWritePrintPage } from './components/chars/ChinesePinyinWritePrintPage'
export { default as ChineseWeeklyPage } from './components/ChineseWeeklyPage'
export { default as ChineseRoadmapPlanManage } from './components/plans/ChineseRoadmapPlanManage'
export { default as ChineseRoadmapPlanEditor } from './components/plans/ChineseRoadmapPlanEditor'
export { default as ChinesePlanRoadmapPreview } from './components/plans/ChinesePlanRoadmapPreview'
export {
  formatPlanQuizTypes,
  formatPlanRunByType,
  PLAN_QUIZ_TYPE_LABELS,
  PLAN_RUN_TYPE_LABELS,
  planRunTypeLabel,
  planStatusLabel,
} from './components/plans/chinese-roadmap-plan-shared'
export * from './utils/chinese-chars-session-helpers'
export * from './utils/chinese-pinyin-write-helpers'
export * from './utils/chinese-pinyin-write-print-helpers'
