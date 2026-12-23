// @rosie/english — vocabulary (cards/quiz/spelling/daily/weekly-plan/mastery) + reading
// (passages with their own audio) + grammar (剑桥初级英语语法).
// Public API for apps/web routes & external consumers.

// Package-private styles (phonics / keyword / word-monster + rescue vars, reading-recall
// decorations). Bundled here so any route importing @rosie/english gets them — keeps the
// app's globals.css free of module-specific CSS.
import './english.css'

// Context
export { WordsProvider, useWordsContext } from './WordsContext'

// Module landing
export { default as EnglishQuickLinkGrid } from './components/EnglishQuickLinkGrid'
export { default as EnglishQuickLinkCard } from './components/EnglishQuickLinkCard'

// Hooks
export { useWordData, wordEntriesStore } from './hooks/useWordData'
export { useWordMastery } from './hooks/useWordMastery'
export { useEnglishWrong } from './hooks/useEnglishWrong'
export { useWeeklyPlan, englishWeeklyPlansStore } from './hooks/useWeeklyPlan'
export { englishPlanToday, weeklyPlanForDate, type DatedEnglishPlan } from './utils/englishPlanDate'
export { useAdaptiveWordPlan } from './hooks/useAdaptiveWordPlan'
export { useAdaptiveTodayProgress } from './hooks/useAdaptiveTodayProgress'
export type { AdaptiveTodayProgressSummary } from './hooks/useAdaptiveTodayProgress'
export { useRescueQueue } from './hooks/useRescueQueue'
export { useReadingPassageMedia } from './hooks/useReadingPassageMedia'
export { useReadingPassageAudio } from './hooks/useReadingPassageAudio'
export { useBaiduReadingAudio, useBaiduReadingAudioError } from './hooks/useBaiduReadingAudio'
export { useStoryReadingProgress } from './hooks/useStoryReadingProgress'
export { useStoryRecordings, storyRecordingsStore } from './hooks/useStoryRecordings'

// Utils (named modules)
export * from './utils/english-helpers'
export * from './utils/english-data'
export * from './utils/english-data-4b'
export * from './utils/english-data-5a'
export * from './utils/english-data-5b'
export * from './utils/english-data-ps-g2'
export * from './utils/phonics'
export * from './utils/reading-data'
export * from './utils/word-forms'
export * from './utils/vocabulary-assessment'
export * from './utils/reading-audio-types'
export * from './utils/story-types'
export type { StoryBookSearchEntry, StoryShelfEntry } from './utils/story-catalog'
export * from './utils/story-recording-types'
export * from './utils/weeklyPlanPayload'
export * from './utils/configuredEnglishPlan'
export * from './utils/weeklyPlanProgress'
export * from './utils/weeklyReportWordRows'
export * from './utils/buildEnglishWeeklyReport'
export * from './utils/adaptivePlanTypes'
export * from './utils/adaptivePlanMappers'
export * from './utils/adaptivePlanQuizTypes'
export {
  buildDailyTask,
  summarizeAdaptiveTodayProgress,
  applyAdaptiveDailyProgress,
} from './utils/adaptivePlanScheduler'
export type { AdaptiveDailyTask } from './utils/adaptivePlanScheduler'
export * from './utils/adaptivePlanSimulate'
export * from './utils/word-enrich'
export * from './utils/word-image'
export * from './utils/speak'

// Words components (default exports → named barrel exports)
export { default as AppHeader } from './components/words/AppHeader'
export { default as CardsGrid } from './components/words/CardsGrid'
export { default as DoneSummary } from './components/words/DoneSummary'
export { default as EnglishWeeklyReportView } from './components/words/EnglishWeeklyReportView'
export { default as EnglishWeeklyReportWordTable } from './components/words/EnglishWeeklyReportWordTable'
export { default as FilterBar } from './components/words/FilterBar'
export {
  FilterChip,
  FilterRow,
  VocabRangeFilter,
  useVocabRangeFilter,
  toggleUnitSelection,
  pruneLessonsForStages,
  pruneUnitsForStages,
  lessonKeysToPendingLessons,
  pendingLessonsToLessonKeys,
  lessonCompositeKey,
  buildOrderedLessons,
} from './components/words/vocab-range-filter'
export type {
  FilterChipTone,
  LessonLayout,
  LessonOption,
  StageMode,
  VocabRangeFilterVariant,
  UseVocabRangeFilterOptions,
} from './components/words/vocab-range-filter'
export { HighlightedText } from './components/words/HighlightedText'
export { default as FlashCard } from './components/words/FlashCard'
export { default as ImmersiveMode } from './components/words/ImmersiveMode'
export { default as ImportModal } from './components/words/ImportModal'
export { default as MasteryStatusPanel } from './components/words/MasteryStatusPanel'
export { default as OldReviewSession } from './components/words/OldReviewSession'
export { default as PassageHintModal } from './components/words/PassageHintModal'
export { default as PhonicsLegend } from './components/words/PhonicsLegend'
export { default as PhonicsWord } from './components/words/PhonicsWord'
export { default as PracticeSetup } from './components/words/PracticeSetup'
export { default as EnglishPracticePrintPage } from './components/words/EnglishPracticePrintPage'
export * from './utils/english-practice-print-helpers'
export { default as QuizResults } from './components/words/QuizResults'
export { default as RescueCompletionView } from './components/words/RescueCompletionView'
export { default as RescueListBadge } from './components/words/RescueListBadge'
export { default as RescueReviewCarousel } from './components/words/RescueReviewCarousel'
export { default as SpeakButton } from './components/words/SpeakButton'
export { default as SpellTiles } from './components/words/SpellTiles'
export type { SpellButtonStyle } from './components/words/SpellTiles'
export { default as StudyPhase } from './components/words/StudyPhase'
export { default as SessionLoadingState } from './components/words/SessionLoadingState'
export { default as AdaptivePlanEditor } from './components/words/AdaptivePlanEditor'
export { default as AdaptivePlanManage } from './components/words/AdaptivePlanManage'
export { default as AdaptivePlanPractice } from './components/words/AdaptivePlanPractice'
export { default as AdaptivePlanProgressBar } from './components/words/AdaptivePlanProgressBar'
export { default as AdaptivePlanSession } from './components/words/AdaptivePlanSession'
export { default as AdaptivePlanPreview } from './components/words/AdaptivePlanPreview'
export { default as AdaptivePlanStageBoard } from './components/words/AdaptivePlanStageBoard'
export { default as AdaptivePlanStageRoadmap } from './components/words/AdaptivePlanStageRoadmap'
export * from './utils/adaptivePlanStageCounts'
export * from './utils/adaptivePlanStages'
export { default as EnglishHardWordsPage } from './components/words/EnglishHardWordsPage'
export { default as EnglishWeeklyPlanEditor } from './components/words/EnglishWeeklyPlanEditor'
export { default as EnglishWeeklyPlanManage } from './components/words/EnglishWeeklyPlanManage'
export { default as EnglishWeeklyPlanSession } from './components/words/EnglishWeeklyPlanSession'
export { default as WeeklyPlanSession } from './components/words/WeeklyPlanSession'
export { default as WeeklyPractice } from './components/words/WeeklyPractice'
export { default as WordHelpModal } from './components/words/WordHelpModal'

// Reading components (default exports → named barrel exports)
export { default as GlossaryPanel } from './components/reading/GlossaryPanel'
export { default as GlossaryPopup } from './components/reading/GlossaryPopup'
export { default as ParagraphRecallQuiz } from './components/reading/ParagraphRecallQuiz'
export { default as PassageView } from './components/reading/PassageView'
export { default as PreReadingRecall } from './components/reading/PreReadingRecall'
export { default as ReadingAudioButton } from './components/reading/ReadingAudioButton'
export { default as ReadingAudioUploadButton } from './components/reading/ReadingAudioUploadButton'
export { default as ReadingPassagePrintPage } from './components/reading/ReadingPassagePrintPage'
export { default as ReadingPlaybackToolbar } from './components/reading/ReadingPlaybackToolbar'
export { default as StoryShelf } from './components/reading/StoryShelf'
export { default as StorySeriesView } from './components/reading/StorySeriesView'
export { default as StoryVolumeView } from './components/reading/StoryVolumeView'
export { default as StoryChapterView } from './components/reading/StoryChapterView'
export { default as StoryFullVolumeView } from './components/reading/StoryFullVolumeView'
export { default as StoryReader } from './components/reading/StoryReader'
export { default as StoryRecorder } from './components/reading/StoryRecorder'
export { default as ReadingLearningSections } from './components/reading/ReadingLearningSections'
export { default as RecallQuizStack } from './components/reading/RecallQuizStack'
export { default as UncoveredWordsReview } from './components/reading/UncoveredWordsReview'
export { default as WordPopup } from './components/reading/WordPopup'

// Grammar (剑桥英语语法系列，按 book 维度分书)
export { default as GrammarBooksPage } from './grammar/components/GrammarBooksPage'
export { default as HouhaiGrammarPage } from './grammar/components/HouhaiGrammarPage'
export { default as GrammarHomePage } from './grammar/components/GrammarHomePage'
export { default as GrammarUnitPage } from './grammar/components/GrammarUnitPage'
export { default as GrammarStudyGuidePage } from './grammar/components/GrammarStudyGuidePage'
export { default as GrammarToc } from './grammar/components/GrammarToc'
export {
  useGrammarOverview,
  getGrammarUnitsStore,
  grammarAllUnitsStore,
  useGrammarAllUnits,
} from './grammar/hooks/useGrammarOverview'
export { useGrammarUnit } from './grammar/hooks/useGrammarUnit'
export { useGrammarUnits } from './grammar/hooks/useGrammarUnits'
export { useGrammarMastery, grammarMasteryStore } from './grammar/hooks/useGrammarMastery'
export {
  tocSectionsFor,
  useGrammarToc,
  type GrammarTocGroup,
  type GrammarTocSection,
} from './grammar/grammar-toc'
export { GRAMMAR_INDEX } from './grammar/grammar-index'
export * from './grammar/types'
export { default as ListeningDrawer } from './components/reading/ListeningDrawer'
export { default as ListeningClipText } from './components/reading/ListeningClipText'
export { isStandaloneHashtag, listeningClipsFor, playableListeningClips, readingSegments } from './utils/listening-clips'

export { useAudioSlots } from './hooks/useBaiduReadingAudio'

export { default as PetLearningPage } from './pet/PetLearningPage'

export { ExamWordReviewCard } from './components/ExamWordReviewCard'
export type { ExamWordReviewCardProps } from './components/ExamWordReviewCard'
export { ExamWordReviewSession } from './components/ExamWordReviewSession'
export type { ExamWordReviewSessionProps } from './components/ExamWordReviewSession'

export { usePracticeEntryScope } from './hooks/usePracticeEntryScope'
