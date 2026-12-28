# @rosie/math-kit

The **foundation layer** of the math module, extracted from `@rosie/math` (Phase 1 of the split
described in `docs/math/math-package-split-design.md`). It holds the lesson-agnostic building
blocks that the lesson content depends on — and **nothing that knows about a specific lesson**.

数学计划的排期采用 `@rosie/core` 的自然日运算。随机计划 RPC 统一传
`BUSINESS_TIME_ZONE`（Asia/Shanghai）。今日作答按上海零点至次日零点的左闭右开
时间段查询，按作答时间和 ID 分页，跨日由 `createTodaySessionStore` 刷新。

### 数学奖励

`useProblemAnswer`、练习草稿和原有纸质归档回调只传递 `submitPracticeAttempt` 成功返回的
`attemptId`。有计奖的讲次通过 `createLessonProvider` 使用 `math:attempt:<attemptId>`
申请 1 个太阳。预览、无回执、试卷内单题均不计。只在首次确认到账后显示
`PracticePetReward` 或通知队列 `onRewardConfirmed`，重放不重复展示或累计。

## What's inside (~112 files, ~16.6k LOC)

数学草稿纸的「复制题图」支持上传题图、组件配图和竖式。用框选工具点选图片后可复制、
移动、缩放或删除，橡皮保留图片。课程和计划仍按本次 attempt 读写。
练习册仅复用画布和工具栏，`useScratchPad` 的 `paperView` 将纸面坐标映射到可视区域，拖动时只更新偏移，输入按同一变换反算，
`loadFigure` 从练习册当前题恢复副本。练习册不创建数学练习记录。

- `components/shared/**` — lesson UI primitives: `createLessonProvider`, `LessonAppHeader`,
  `LessonProblemList`, `LessonSidebar`, `ProblemAnswerSection`, `QuestionLayout`, `NumericAnswerPanel`,
  `DifficultyStars`, `RichTextEditor` + `rich-text-*`, `AnalysisImage`, `VerticalDigitPuzzle(Panel)`,
  and the whole `ScratchPad/` subsystem.

`ProblemWorkspace` is the shared single-problem core for routed lesson details and practice queues.
It owns common answer-adjacent capabilities (`不会`, paper draft upload, solution, notes, and attempt
integration). Outer shells keep route navigation or queue/session progress. Practice injects its
lifecycle through `ProblemWorkspaceRuntimeProvider` while rendering the registered lesson's real
`ProblemDetail`; never reimplement lesson-specific figures or answer widgets in the queue layer.

The optional `NumberPad.actionKey` slot replaces the tall dismiss key. The caller supplies
the action, its disabled state and an alternate way to close the keypad.

Numeric answers use `NumericAnswerPanel` for practice or `NumberPadField` for individual blanks
in papers and diagrams. Both use `NumberPad` with `inputMode="none"` and support physical keyboards.
Keep drafts as strings (including unfinished decimals and `|`-separated blanks). Only complete
numbers can be submitted. Local numeric practice checks a new edit when every value matches
its numeric key. Other values may be unfinished, so manual checking stays available.
Editable vertical puzzles check the last filled digit in practice. Quiz mode defers grading.

`ProblemSolutionPanel` is the math-data wrapper around `@rosie/ui`'s `ProblemSolutionView`.
It resolves uploaded/static analysis images and enables sanitized analysis formatting via `@rosie/ui/RichText`; keep the pure
visual layer in UI so the AI package can reuse it without depending on math-kit.
Problem text uses the problem format. Notes and summaries share the note format and math image bucket.
The editor adapters re-export the same image, color and font rules from `@rosie/ui/rich-text`.

今日计划的沉浸练习通过 `ScratchPadSession` 的 `planPractice` 启用 `PlanScratchWorkspace`。
它和普通草稿纸复用题干、作答组件与画布。收起题卡时保留作答状态和笔迹坐标，纸张底纹仅用于显示。
数值题可在 `Problem.answerLabels` 按小问顺序提供填空短标签，完整题干、无障碍名称与判题继续使用原题数据。
灵宠挑战由 Web 通过 `ScratchPadOverlay` 传入自有题卡和临时笔迹，复用 `PlanPrompt` 与 `NumericAnswerPanel`。服务端判题时由调用方控制 `submitting`，无需提供标准答案或创建数学练习记录。
「不会做」和检查答案共用当次作答及草稿提交，提交成功后由练习队列接管题解。

- `hooks/**` — `useMathPracticeStats/Wrong/RotatingReview/WeeklyLessonReview/WeeklyPlan`,
  `useProblemAnswer/Mastery/Notes`, `useMathFavorites`, image/notes hooks, `math-scratch-types`.
- `utils/**` — generic helpers only: `check-problem-answer`, `math-helpers`, `math-practice-attempt`,
  `math-scratch-db`, `lesson-registry`, `lesson-grade`, `practice-queue-types`, `submitPracticeAttempt`,
  `sanitize-*`, `problem-nav/location`, `vertical-digit-puzzle`, …
- `components/MathFavoritesProvider`, `constants.ts` — pulled in as clean dependencies of the above.

**Not here (stays in `@rosie/math`):** anything content-dependent — the cross-lesson aggregators
(`sea-data`, `lesson-module-registry`, `courses-data`, `quiz-*`), the lesson banks, entry cards,
plan/quiz/sea engine, `dynamic-lesson/`, `practice-queue/` runtime, and the content-coupled shared
files (`FilterPanel`, `ProblemPracticeSession`, `LessonMistakesPage`, …).

## Dependencies

`@rosie/core`, `@rosie/ui`, `@rosie/rewards`, and **`@rosie/calc`** (the vertical-digit answer pad
`VerticalDigitPuzzlePanel` reuses `@rosie/calc/components/VerticalDigitPad`). npm: react, next,
clsx, tiptap, dompurify, html-to-image, pdfjs-dist. **Never imports `@rosie/math`** (enforced by
`scripts/check-package-cycles.mjs` in CI). The DAG is `math → math-kit → {core,ui,rewards,calc}`.

## Imports — deep subpaths (same convention as `@rosie/math`)

Consumed via **deep subpaths** that map 1:1 onto `src/` (no barrel — export names collide across the
module). Needs all three, mirroring `@rosie/math`:

- package `exports` `"./*": "./src/*"` (extensionless).
- `apps/web/tsconfig.json` `paths`: `"@rosie/math-kit/*": ["../../packages/math-kit/src/*"]`.
- `packages/math/tsconfig.json` `paths`: `"@rosie/math-kit/*": ["../math-kit/src/*"]` (so math resolves it),
  and this package's own `tsconfig.json` self-alias.
- Wired into the app via `transpilePackages` + a `@source` line in `globals.css` (Tailwind).

Within this package, cross-file imports keep the `@rosie/math-kit/...` deep-subpath form (self-reference)
or co-located relative form, same as `@rosie/math`.

Question labels use `utils/problem-display-id.ts`: prefer legacy-only Problem.displayId, otherwise remove only the canonical/legacy lesson prefix, preserving L1-1/L1a/L1-1a in full. Source classification reads the complete real-ID suffix. Keep real IDs for storage and navigation; practice progress and paper sequence numbers retain their meaning. See `docs/add-new-lesson/data.md#题目-id`.

`ProblemCardActions` owns the shared bottom action bar for `LessonProblemList`,
`ExpandedProblemCard`, and `QuestionLayout`: replay, electronic/paper drafts,
favorite, and optional expansion. Expanded cards suppress the nested detail footer via
`ExternalProblemActions`. List draft actions receive a per-card `ProblemScratchProvider`
with the correct problem index and source section. `ProblemVideoReplay` is the shared
Baidu video entry. Lesson home replay buttons show the published filename without its video extension, and fall back to 本讲回放 when a binding has no name. Visibility and stream requests use the real `problem.id` throughout lessons and practice.
`useProblemVideoCatalog` shares one per-user/lesson session store. Only available published
bindings show replay. Saving a lesson replaces the local catalog; refresh to read another
administrator's changes. The app owns directory snapshots, publication and media resolution.
Selecting an authorized directory loads its direct MP4 files. The admin assigns videos and saves
all source groups together. Student components never scan Baidu. Sign-out invalidates the session stores.
Card action controls use their `toolbar` variants and the shared `ProblemActionIcon`
SVG family; replay always occupies the rightmost footer column. Default control variants
remain available for other surfaces. Show the non-interactive 有图解 badge beside card difficulty or above the standalone question.
Cards, detail headers, and replay labels use `problemCardDisplayId`: a nonempty trimmed
`displayId` wins; otherwise omit the lesson prefix (`2-10-L1` → `L1`), preserving
compound question suffixes such as `L1-1a`. Stored IDs and video filenames stay complete.
The existing short-number helper remains unchanged for search and other consumers.
`utils/problem-practice-style.ts` is the shared two-color palette for card top accents,
borders, and footer tints: zero practices = amber; positive practice count = emerald.
Pass `practiceCount` to `ProblemCardActions`; unknown counts use a neutral footer.
Difficulty is neutral text. `tagStyles` still colors knowledge-point labels, and mastery
growth icons retain their meaning without introducing extra card-border colors.

`loadProblemVideoCatalog(userId,lessonKey)` is the imperative application-adapter reader of the
same session store used by `useProblemVideoCatalog`; it never syncs Baidu or mutates practice.

Whole-lesson replays use ordered binding keys returned by `lessonReplayKey`: the legacy unsuffixed key remains position 1, followed by `-2`, `-3`, etc. `orderedLessonReplayKeys` drives student playback ordering. Admins can add, remove and reorder whole-lesson and summary clips; swaps are atomic draft updates before publishing. It is published alongside the question clips but is selected manually outside the question bank and opens from the lesson homepage.

Summary videos use ordered `<lessonKey>-summary-<position>` bindings in the same publication. The catalog includes current filenames for available summary clips. Lesson homepages with a dedicated recap card render `LessonSummaryVideos` there and set `summaryInContent` on `LessonHomeTitle`. Other lessons show the clips in the title card.

Replay and `LessonMaterials` use core's `baiduResponseMessage` / `probeBaiduMedia` helpers.
Authorization errors are identified by public JSON error codes, never by HTTP 409 alone.
Materials probe a single byte before preview/download; native image/audio/video preview failures
probe again for a readable error. Closing or switching files cancels obsolete probes.

`LessonProblemRoutePage` accepts an exact real problem ID as well as the legacy positive numeric position. Resolve exact IDs first; an unknown nonnumeric ID must never fall back to a different question. Task entry presets use real IDs for stable navigation.

Homework content may opt into `ProblemWorkspaceRuntimeValue.preview`; answer feedback stays local and answer submission, lesson rewards and wrong-list writes are skipped. Default routed detail behavior is unchanged. `useProblemVideoCatalog.retry` refreshes the shared published-binding cache and exposes loading/error state.

Math media stores relative object keys and serves them through the Baidu project media API. The rich-text sanitizer and scratch image loader also resolve historical Supabase URLs.

乘除法数字谜使用 `VerticalDigitPuzzleSpec` 的 `×` / `÷`。按教材顺序保存各行和对齐空位，以 `solutionFills` 逐格判分。需要填出所有解时，`requiredSolutionCount` 决定相同题面的份数，各组共用连续的格号，每份作答必须匹配一种不同的解，顺序不限。除法保留商中的零，省略其乘减行。`longArithmeticRows` 统一详情、草稿纸与纸卷的除号和横线位置。
