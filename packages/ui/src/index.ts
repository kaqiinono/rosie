// @rosie/ui — shared presentational components (chrome, buttons, backgrounds).
export { default as AccountBar } from './AccountBar'
export { PracticeScore } from './PracticeScore'
export { SavedAccountPicker } from './AccountDialog'
export { default as AnalysisImage } from './AnalysisImage'
export { RichText } from './RichText'
export { default as ProblemSolutionView } from './ProblemSolutionView'
export type { SolutionPanelVariant } from './ProblemSolutionView'
export {
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpToLine,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleMinus,
  Clapperboard,
  Crown,
  Ellipsis,
  Eraser,
  Expand,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Grid2X2,
  Headphones,
  Info,
  Languages,
  List,
  ListMusic,
  LockKeyhole,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Pencil,
  Play,
  Printer,
  RotateCw,
  Scan,
  Scissors,
  Search,
  Star,
  Sun,
  Target,
  Timer,
  Trash2,
  Undo2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
export { default as ArrowIcon } from './ArrowIcon'
export { JudgmentIconButton, LetterChoiceButton } from './JudgmentIconButton'
export { RegionEditButton } from './RegionEditButton'
export { RegionEditActions } from './RegionEditActions'
export { LearningIcon, type LearningIconName } from './LearningIcon'
export { default as AuthGuard } from './AuthGuard'
export { default as AdminGuard } from './AdminGuard'
export { default as BrandLogo } from './BrandLogo'
export type { BrandLogoProps, BrandLogoSize, BrandLogoVariant } from './BrandLogo'
export { default as LoadingOverlay } from './LoadingOverlay'
export { default as ModuleCard } from './ModuleCard'
export { default as NavigationLink } from './NavigationLink'
export { default as PageBreadcrumb } from './PageBreadcrumb'
export { PageAccountRow } from './PageAccountRow'
export { default as SelectControl } from './SelectControl'
export type { SelectControlOption, SelectControlProps } from './SelectControl'
export { default as OrbBackground } from './OrbBackground'
export { default as ServiceWorkerRegistrar } from './ServiceWorkerRegistrar'
export { default as TopRightBar } from './TopRightBar'
export { default as CandyButton } from './CandyButton'
export * from './CandyButton'
export { ConfettiLayer } from './ConfettiLayer'
export { default as JellyButton } from './JellyButton'
export * from './JellyButton'
export { AppDialog } from './AppDialog'
export { AnswerChoiceGroup } from './AnswerChoiceGroup'
export type {
  AnswerChoiceFeedback,
  AnswerChoiceGroupProps,
  AnswerChoiceOption,
} from './AnswerChoiceGroup'
export { FormSelect } from './FormSelect'
export { SearchableFormSelect } from './SearchableFormSelect'
export type { FormSelectOption, FormSelectProps } from './FormSelect'
export { DatePicker } from './DatePicker'
export type { DatePickerProps } from './DatePicker'
export { StickerCard } from './StickerCard'
export { PracticeCompanion, PracticeCompanionProvider, usePracticePulse, type CompanionProps } from './PracticeCompanion'
export { PracticePetReward } from './PracticePetReward'
export { PocketMenuButton } from './PocketMenuButton'
export { DarkScope } from './DarkScope'
export { PageShell } from './PageShell'
export type { PageShellProps, PageShellTone, PageShellWidth } from './PageShell'
export { StatTile } from './StatTile'
export type { StatTileProps, StatTileSize, StatTileTone } from './StatTile'
export type {
  StickerCardElevation,
  StickerCardProps,
  StickerCardRadius,
  StickerCardSize,
  StickerCardTone,
} from './StickerCard'

export { LinkButton } from './LinkButton'
export { ImageCropper } from './ImageCropper'
export type { ImageCropRegion, ImageCropperProps } from './ImageCropper'
export { MatchingBoard } from './MatchingBoard'
export type { MatchingBoardProps, MatchingBoardItem } from './MatchingBoard'
export { HandwritingField } from './HandwritingField'
export type {
  HandwritingAnswer,
  HandwritingPoint,
  HandwritingStroke,
  HandwritingFieldProps,
} from './HandwritingField'
export { InlineChoiceField } from './InlineChoiceField'
export { SentenceHighlightText } from './SentenceHighlightText'
export type { SentenceRange } from './SentenceHighlightText'

export { FloatingLauncherCloseButton } from './FloatingLauncherCloseButton'

export { HandwritingCell, HandwritingCandidates } from './HandwritingControls'
export { InlineHandwritingPad } from './InlineHandwritingPad'
export { ImageZoomTarget } from './ImageZoomTarget'

export { FlowRadioCards, FlowCheckboxCards } from './FlowChoiceCards'
