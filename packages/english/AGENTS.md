# @rosie/english

The English module — **vocabulary** (words) + **reading** (passages) + **grammar** (剑桥语法、厚海语法) + **writing** (作文)
— extracted as a standalone workspace package so it can be worked on and type-checked in isolation.

**Scope rule for agents:** to change English behavior you almost always only need files in this
package. Read here first; reach into `@rosie/core` / `@rosie/ui` / `@rosie/player` / `@rosie/rewards`
only for the shared primitives below. You should not need to read other subject modules (math, calc,
audio).

Word cards and admin previews share `HighlightedText` for keyword spans and whole-word examples. Monster artwork is JSX in `components/words/monsters.tsx`.

`OldReviewSession` saves unfinished review answers under `old_review_session:<userId>`
in the current tab. Ignore unowned legacy snapshots when restoring answers.

Word practice uses a reward operation ID per quiz round and question slot. Review and
weekly drafts retain the round ID and confirmed count. Adaptive drafts retain the log
session ID and pass index because reinforcement restarts the slot counter. Start a new
ID for each fresh quiz. `PracticePetReward` uses the confirmed moon total for the
completed round, including extra questions, after any required plan save.
During practice, `sessionMoons` passes the confirmed round total to the EXP badge.
Each pair of moons lights one segment and ten moons give one base EXP. Results use
server daily gains. A/B/E/F choices are graded on tap. C/D remain editable until
「提交答案」. In the quiz runner,
all correct submissions, including successful retries, advance after 500 ms.
Review and plan snapshots retain completed spelling during feedback. Resume advances
without recording the answer again. Final misses show the correct answer and 「下一题」. Hard words and vocabulary review
wait for required saves before advancing.
Grammar sentence builders grade on the last cue in practice. Assessments retain deferred grading.

## English writing

`/english/writing` loads `src/writing/WritingRoom.tsx` scoped to the signed-in user.
G1–G6 use the daily curriculum in `src/writing/course/` with four nine-week terms
and five lessons per week. Follow the grade's Write Source timetable and actual
student edition. See the comments in each year's files for edition differences.
Match the order in `yearN.ts` to `warmN.ts`. Weekly texts, day instructions and
warm-ups are authored adaptations with references to printed source pages.
`assessments.ts` supplies four optional independent prompts per grade, outside
the 180 daily lessons. G3–G6 use grade-specific `checksN.ts` prompts.
The [course review](writing-audit/README.md) records the source editions, weekly evidence,
changes for new projects and the limits of student-book sampling.

`course/catalog.ts` groups consecutive weeks with the same project name. A project
uses one owner-scoped work, identified by the edition, grade and first week. Do not
change a published project boundary or reuse a slot for a different project. Preserve
the full week and exercise snapshot in `content.task.course`. Notes and reflections
use a separate response field. Writing, revising and editing share the manuscript.
The journal keeps previous answers, submitted warm-up choices and opened examples.
Saving a draft never completes a day. The completion date (Shanghai), day response and
updated manuscript are committed together with the existing versioned save function.
Only the final day publishes the work. The shelf reads dates and help counts without requesting text.
Required reading is shown in the lesson. Optional examples are recorded when opened.
Cross-project reflection prompts can show an earlier finished piece or its final note
on request without closing the active draft.
A conflict copy becomes a free draft and cannot advance the original course.

### Daily writing coach

`src/writing/coach/` contains the G1–G2 weekly goals, daily questions and self-check
strategies. G3–G6 use the day's assignment with stage and genre prompts from
`upper.ts`. The editor counts English words, estimates sentence counts and shows
selected patterns locally. Repetition and draft differences are observations.
Language checks appear on demand during editing. Optional help never gates completion.
Independent assessments have no AI coach.
For a resumed project, compare the saved lesson criteria and required reading with
the active catalog. If they differ, keep the saved assignment and local prompts
and omit the live review button for that lesson.

Only an explicit request sends the current response to `POST /api/ai/writing-coach`.
The server resolves the task and day from the catalog and sends the response with
the lesson criteria and any required reading to GLM. The model selects a strength,
verbatim evidence and at most one question from approved options. The web adapter
rejects unsupported options or invented quotes. Missing credentials, timeout,
limit or invalid output fall back to the local question. Never send a student's
signature field, account ID, past works or draft history to the provider.

`journal.coach` records distinct hints, the number of successful AI responses and
the latest response per lesson. Editing marks that feedback as applying to the
older text. Completion appends help counts to `content.lessonHelp` in the same
revision as the response and date. Null entries represent unrecorded historical
days. Help counts describe tool use only and never determine mastery.

The admin page `/admin/english/writing-coach` uses 80 simulated responses from
`src/writing/coach/evaluation/samples.ts`, including 24 cases from `samples34.ts`
and `samples56.ts`. Migration `20261213093358` adds C01–F06 to the allowed IDs.
The web adapter resolves the lesson and
versions the sample, instructions, model and local hint. The expected teaching
decision and counterexample are for human review only. The admin API reads no
student work. GET loads the current administrator's latest results or paged history.
POST uses the service-only reservation RPC from migration `20261213095157` before
calling the same GLM adapter and daily allowance as the student route. Only one
request may run for an administrator, sample and version. Reuse the request ID
after a lost response. The server checks the previous run seen at confirmation,
skips successful samples in remaining-only batches and retires pending runs after
90 seconds on the next reservation. PATCH accepts a complete five-part review for a successful run
and checks its revision. Migration `20261213074925` stores snapshots and reviews in
the service-only `writing_coach_evaluations` table. Retests create new rows.
The optional eight-sample review runs serially after confirmation and can be paused.
Direction warnings and run summaries assist the reviewer. Only a human records the five judgments.
See the [manual review guide](WRITING-COACH-SAMPLES.md).

The separate genre catalog in `g1.ts` through `g6.ts` contains one original guided task and
one new-topic prompt per grade and genre. Page ranges refer to the printed student
book, including the 2009 G6 edition. Keep task IDs stable. `drills.ts` links the
short practice activities to printed SkillsBook pages. Practice choices are transient.
The 14 daily prompts rotate by Shanghai date. New diaries and free writes start blank.

The reading tab opens `?lesson=<passage.key>&section=<section.id>`. The route resolves
the existing assignment, then `readingTask` keeps its questions, wording, vocabulary
and model. Returning to the passage with `?tab=writing` selects the writing tab.
These assignments never supply the Write Source curriculum or count toward its progress.

`works.ts` reads summaries and a single manuscript on demand. `useManuscript` serializes
autosaves, lesson submissions and publication via `save_english_writing_work` and
fences writes by owner, UUID and revision. A missing acknowledgement keeps the
snapshot in the current page. Replay that snapshot before saving later changes.
Show completion only after acknowledgement. Retrying a copy keeps its new UUID.
Store the prompt, notes, first draft, revision, final text, help opened and self-review
together. A conflict allows saving a separate draft. A finished work stays read-only.
Publication means adding a private work to the owner's collection. No public sharing.
The report counts guided and transfer writing separately. It records help and self-assessment
without converting them into grades, mastery, plan completion or rewards.

The 成长 tab pairs the four stage assessments within one grade. For narratives it
compares the starting sample and week 36, for explanations weeks 12 and 24.
`course/assessments.ts` matches the exact task, mode and genre. Only finished
attempts count, with the latest collected version selected per stage. A draft
can still be resumed separately. `course/AssessmentComparison.tsx` loads each
selected manuscript through the owner-scoped reader when the comparison opens.
It shows the saved prompt and hints opened. `course/comparisonPrompts.ts` supplies
one reflection question and a short exercise per grade and genre. The exercise
opens a new free write and leaves both assessments and course progress untouched.

### Independent writing and practice

`independence/approach.ts` selects support for new genre tasks. L1 opens the model and
planner, L2 opens the planner, L3 offers hints on request and L4 starts with a draft.
L5 is free creation. These describe the writing conditions. Keep optional `approach`,
`nextHelp` and `practiceFocus` in the existing manuscript JSON. Retain opened help when
switching levels and preserve the saved choice on resume. A child's explicit preference
comes first. Automatic reductions use two distinct collected topics of the same genre,
their self-checks and the help actually used. Never assign levels retroactively.

`independence/practice.ts` offers one delayed topic per grade and genre from the 42
prompts in `topics.ts`. It becomes due three Shanghai calendar days after the earliest
collected matching guided lesson or daily project. Keep `ws-later-` keys separate from
immediate transfers. The six-trait workshop uses `ws-focus-` keys and prioritizes the
child's chosen goal, then recorded help or positive reflection. Neither task earns
daily course credit. Resume a workshop draft by grade, genre and trait even when
the source changes. Keep family review exercises separate. A new explicit choice
can request a completed exercise again.

### Weekly plans and creation

`planning/` serves the homepage, writing room and `/setting/plans/writing`.
Migration `20261213085056` stores one versioned plan per owner and Shanghai Monday.
Each day is rest or one to five lessons. Count only saved `lessonDates` from projects
of the planned grade. The homepage reads dates and project identifiers without
manuscript text. Both views use `projectProgress` to select the stable project
slot or the most recent older manuscript. Each same-day lesson counts toward the
goal. The growth report counts distinct dates.

`planning/today.ts` combines the selected grade's next lesson with the planned
grade's calendar. An explicit `?grade=` or manual selection takes precedence over
the plan. Only the daily card starts a lesson. The week card can return to the
planned grade without opening a manuscript. Refresh on focus leaves settings
edits and open manuscripts intact.

`studio/` creates private free writes with an optional genre and idea. An explicit
save writes one book layout per owner with a revision filter. Database policy checks
that each ordered ID belongs to that owner's collected works. The reader fetches
one work at a time and loads the selection for printing. Layouts never copy text.

Migration `20261213092843` also creates the owner-only material notebook. The English
Story and textbook selection toolbar offers 摘句 separately from difficult words.
The action keeps the source sentence, origin and selected expression. Long sentences
over 500 characters use the selection. `materials/` lets users save their own words,
sentences and observations, search, remove or open a separate `ws-material-` task.
That manuscript retains a snapshot of its prompt. Removing a note leaves manuscripts
intact. Opening the notebook during a lesson is logged per day in `journal.materialViews`
and `lessonHelp`. No notebook fields are added to coach requests or course criteria.

### Challenges and family review

`independence/challengeTopics.ts` contains one original prompt per grade and genre.
For `ws-challenge-` tasks, keep the prompt hidden until opened and exclude all
in-app scaffolds and coaching. Match the task key, grade, mode and genre before
resuming a graded task. Keep first collection, rewrites and drafts separate. Challenges
use the ordinary versioned manuscript and never write dates or rewards.

The family report in 成长 is available to the signed-in owner. When opened, it reads
only first drafts and final text for the most recent eight distinct eligible topics
in that grade. For challenges take the first collection, otherwise take the latest.
The browser compares drafts and checks repeated phrasing and capitalization locally.
Two distinct texts on different topics are needed for a suggestion. Include the
evidence and link to the work. These observations never assign proficiency or change
placement. Focus practice uses its own manuscript. See [manual acceptance](writing-audit/README.md).

## What's inside

Question codes in the UI and learning algorithms use D for letter gaps and E for
textbook passage cloze. F remains example cloze. Use `utils/englishQuestionTypes.ts`
for difficulty, phase, stars and vocabulary evidence. The legacy storage format
retains D for passages and E for gaps. Convert at the boundary with
`utils/englishQuizCodec.ts`, including pending sessions and attempt history.

Spelling support lives in `utils/spellingTraining.ts`. Manual plans can use `spellingMode`.
Daily and multi-day 按掌握度进阶 and the five-box plan fix spelling difficulty by level. Only unaided first-pass single-letter
dictation qualifies as independent spelling. Built-in letter groups in C4/C5 allow
advancement without independent spelling credit. Five-box Stage 5 and Boss always check L6.
Preserve the selected level on saved slots. See `apps/web/tests/english-spelling-training.test.ts`.

Spelling and letter gaps default to jelly tiles and honor the selected style.
C4 组合拼写 always uses jelly tiles with a uniform font. Widen each tile to fit its
whole group and retain its width when spent.
C4 consumes each phonics tile according to its count in the accepted spellings.
Shuffle once per question and avoid showing accepted spellings in answer order,
including the remaining tiles after a prefilled hint. Keep tile positions stable.
Return removed tiles to their original slots. Keep groups intact on retries and offer
a space only for phrases. D letters and distractors remain reusable. C5 keeps one group per spelling.
Explicit AmE alternatives supplement shared vocabulary answers. D accepts variants
that fit the printed mask. Online and offline grading use the same spelling rules.

For new daily and weekly vocabulary plan questions, register each format's label, difficulty
and phase in `utils/englishQuestionTypes.ts`. The catalog order is independent of difficulty.
Manual and legacy rounds order each word's questions from easier to harder within
each phase, with the final phase last. Adaptive assignments use the two passes below.

New English plans use `plan_data.practice` for their configured question mode.
Every day lists all required words. Adaptive multi-day plans with both groups register
the preview pool once on day one. `configuredDayWords` also collects the entire pool
from older daily batches. Adaptive plans no longer save or confirm per-lesson quotas.
Preview-only adaptive plans spread words automatically. Manual modes keep the confirmed
daily quotas and check that the schedule can cover every word.
Plans without `practice` keep their legacy assignment and practice path until explicitly converted.

Daily, multi-day and five-box editors show `PlanWordPreview` only while at least one
Lesson is selected. The preview uses the full plan's assignment keys and includes
locked preview words. It shares `PlanWordList` with practice and batches long lists
without changing word counts or assignments. `usePlanEditorLevels` reads levels for
selected lessons, or reuses the five-box simulation's catalog snapshot. Only a
successful read with no saved level defaults to Lv0.

On configured dates with both groups and independent spelling enabled, `configuredPreviewAccess`
unlocks one preview in assignment order per distinct required spelling answered
correctly without help (C6). In 按掌握度进阶 this starts at Lv2, even when the other
question was missed. Count only settled, complete exercises. In adaptive multi-day
plans, accumulate unlocks from the first plan date through the selected date. Each
spelling earns at most once per scheduled date. Locked words remain available to
unlock later in the same plan. Rotate unlocked words by their latest practice
across these dates, keeping required review local to the selected date.
Manual plans and single-day tasks retain date-local unlocks.
Preview-only dates and manual formats without independent dictation keep direct access.
`configuredRoundWords` keeps weak required words and rotates passed words.
`previewAccess.mixPreview` mixes in unlocked previews on subsequent rounds,
including covered words in 按掌握度进阶. Manual plans mix in uncovered previews. Preview-only practice
uses the unlocked list. Online practice, homework and new offline packs share this
selection. Offline settlement requires registration by the practice date, so older
plans omit future-dated keys from offline packs until the plan is saved again.
Preserve existing snapshots, completion criteria and mastery history.

The daily English plan uses the same assignment and practice models. Creation defaults to the
first date without a daily plan starting today in Beijing. Each account can save one daily plan per date, with every word from the
selected lessons assigned to that date. Editors can change the date and select multiple
stages, units and lessons. `plan_data.dailySelection` keeps each selected unit and lesson with
its stage. `dailyWordEntryIds` disambiguates assignment words from different stages that
share the same legacy word key. Older plans can omit both fields. Daily edits use an
`updated_at` check when saving the schedule and progress together. Attempts keep their
actual practice dates when the plan moves. Changing the assigned words recalculates
completion for the scheduled date.
A lesson marked both uses 必记 in 按掌握度进阶 and combines the two sets of
question types in manual mode. Both
online and offline practice preserve each word's question order. Date-based reads prefer the
daily assignment and explicit homework bindings keep their saved plan ID and date.
Daily and multi-day plans share `weekly_plans` with a `plan_kind` discriminator.
Both support an optional `plan_data.name`. Unnamed plans retain their existing display
labels. Renaming a plan preserves its saved word assignments and practice progress.
Configured rounds use one exact date's assignment. Daily and multi-day plans
with `practice.mode = adaptive` use `utils/planQuestionPairs.ts`. The separate
five-box plan keeps its own scheduler. Shuffle the two passes separately. Give
every selected word its first question before starting the second pass.

| Level | Required | Preview |
| --- | --- | --- |
| Lv0 | A/B + C4 | A/B |
| Lv1 | C4 + D3 | C4 |
| Lv2 | C5 + C6 | C5 |
| Lv3 | D3 + C6 | D3 |
| Lv4 | E/F + C6 | E/F |
| Lv5 进阶达标 | C6 | C6 |

Prefer the less practised A/B and available E/F. If neither context source exists,
use D3. Substitute C5 for unavailable D3. Count retries as first-try misses.

- For required words, two first-try correct answers without an explicit
  hint advance one level. One correct holds the level. Two misses lower it by one.
- Preview words receive one question per round (`pair.single = 'preview'`).
  An unassisted first-try correct answer advances one
  level and counts toward preview coverage. A miss lowers one level. Using a
  hint holds the level.
- Reaching Lv5 earns 进阶达标. Required words need an independent C6 on the
  Lv4 pair. Lv5 rounds use one C6 with `pair.mastered` and `pair.single` set
  to the word's kind. A miss returns either kind to Lv4. A hint holds Lv5.
  The two-date dictation statistic remains independent of 进阶达标.

Store pair IDs, levels, positions, single-question flags and explicit hints with
the slots and `progress_data` attempts. Count both matching positions of a pair
or the sole position of a single exercise as practised. Preserve historical
single-question credit. Only completed, settled exercises update levels, including
repeat rounds on the same day.

`public.english_plan_levels` shares levels within an account across assignments
when both verified `practice_sense_id` and `spelling_group_id` match. If either
is missing, isolate the level by `wordEntryId`. Different senses can still share
existing spelling progress. Preview unlocks stay local to the assignment and date.
The one-time migration seeded Lv3 for a correct latest independent C6 and Lv1
otherwise. Saved levels retain their values. New words start at Lv0. When a catalog link is verified later, include
the formerly isolated entries in the lookup and use the latest settled result.
Ignore the legacy mastery stage. Read levels for each new round. Resume saved
rounds and downloaded packs with their original slots
and order. Generate new offline questions after syncing the completed round.

Type C uses selectable letter tiles online and offline. In daily and multi-day
plans, including manual modes, C6 starts with one blank and appends another
after each input. Support spaces and undo. Keep the target length hidden and
grade only on 「提交答案」. An online retry clears the row without positional
feedback. The magic demo still reveals the spelling on request. Offline practice
records the first submission. Manual modes cover every
selected format available for a word or draw one per word. The manual picker shows
A–F for required and preview words. D works for any entry that yields a phonics or
letter gap. F blanks the actual word or inflected phrase in the entry's own example.
Both use the same material rules across textbooks. Sessions and offline packs
retain the selected mask or sentence, options and answer. D counts as practice and E/F
as usage. Neither counts as independent full-word spelling. Daily progress stores word-level attempts
in `progress_data`. The two-date spelling criterion uses actual practice dates and
first unassisted correct answers. Online, homework and offline rounds share the same
question selector. Offline keeps the downloaded round, then merges its results on sync.

Grammar `FigureCropModal` now wraps the shared `@rosie/ui` `ImageCropper` in `AppDialog`.
Its existing `onConfirm(blob)` upload/save contract is unchanged; exams uses the same crop
primitive with a normalized initial region and inline preview. No direct exams/English dependency.

- **Vocabulary (`components/words/`)** — flash cards, quiz runner, spelling tiles, study/practice
  phases, daily + weekly-plan sessions, mastery panels, monster-eat error feedback, xlsx import.
  Mastery uses the spaced-repetition stage system (logic in `@rosie/core`'s `masteryUtils`).
- **Ordinary vocabulary practice** and reading lesson/unit practice share `PracticeSetup` and
  `ImmersiveMode`. A–F can be selected together. `word-rounds/practice-questions.ts` skips
  unavailable formats per word and keeps the original D/F material for retries.
  Printing continues to use A/B/C/E only.
  打印预览中，A、C 的题干和 B 的释义选项共用词条标记。底色、线型、线色可独立选择，
  预览、浏览器打印和 PDF 共用这些设置。重新打乱与分卷保留原题、选项和标记，
  在各词汇分组内打乱题序并去重。
  仅管理员主动保存时才通过 `write_vocabulary_positions` 按 ID 和版本更新关键词及颜色。
  词库按短语匹配，优先保存底色，无底色时保存线色。具体标记位置和线型只保留在当前打印页。
  「配图」按词条在释义下粘贴、替换或移除一张图片。配图只保存在当前页面内存中，
  打印、PDF 和分卷共用，粘贴不改变题序，保存关键词不上传配图。
- At `/english/words/practice` the optional 按等级出题 switch defaults off. Enabling it
  defaults to Auto. `word-rounds/level-practice.ts` loads fresh shared levels on start and
  replay and issues one required exercise per verified identity. Hide individual Lv0
  labels and use 入门 for the introductory format. Fixed levels select materials for
  every word. Preserve the manual A–F selection and show print only in that mode.
  Submit original slots once per round to `settle_english_level_practice`. A retry
  reuses the same user and round ID. Auto applies the plan rules to unchanged levels.
  A fixed-level pass adds one to the actual shared level, capped at Lv5. Fixed-level
  misses never demote. Repairs, card preview and manual A–F practice do not settle
  shared levels. Ordinary practice never marks a scheduled assignment complete.
- **Word rounds** use the filtered vocabulary in ordinary practice and the selected
  lesson on the dedicated 5A page. D generates one gap per eligible spelling.
  It prefers unseen silent-letter patterns, then other phonics groups from the card match.
  If neither can form a choice, it blanks every written vowel together or falls back to one
  alphabetic slot. `SpellTiles` offers single letters with distractors for D.
  Each tap fills one blank, including when adjacent letters are missing.
  Account-scoped browser rotation remembers the gap positions the learner has seen and a session
  prefers unused patterns across its questions.
  The optional C pass uses the selected vocabulary. Whole-lesson 5B U12L3 dictation includes
  the U12L2 entries `host` and `prop` through `word-rounds/dictation-scope.ts`.
  F builds sentence choices from the entry's example and vocabulary. The original F sentences
  in `ww5a/rounds.json` and `ww5b/rounds.json` are retained as source archives.
  Practice does not load them.
  The dedicated 5A page remains at `/english/words/practice/ww5a`.
- **Quiz assistance** — `QuizQuestionBody` owns per-question letter hints and the decorative
  `MagicWand` demo. Demo letters never submit answers; `SpellTiles` clears all input and unlocks
  prefilled letters after the demo. Every session tracks assisted words separately from reveal
  counts and adds at most one full Type-C question per word per pass; assistance in that pass
  schedules another pass. Existing wrong-answer rescue ladders remain separate. Adaptive pending
  snapshots retain `helpClicks` as optional per-pass assistance flags for backward compatibility.
- **Reading (`components/reading/`)** — passages with glossary/word popups, recall quizzes, and
  **their own audio** stored in `reading_passage_media` (hooks `useReadingPassageMedia` /
  `useReadingPassageAudio`). Reading playback was **decoupled from the audio module**: it builds its
  own play queue via `@rosie/player` directly, with **no ❤️ favorites / audio-collection coupling**.
  Admins publish lesson audio from bookmarked Baidu directories in the 英语 tab of `/admin/sync`.
  Select a lesson and its main directory (a bookmark or one of its descendants). The file panel
  pages through that entire subtree and shows relative paths. Once the scan completes, 自动匹配
  fills empty draft bindings by imported clip number, word text and lesson track names. Ambiguous
  matches stay available for manual selection. Saving commits the directory and
  all audio bindings together under one lesson revision. Previously published bindings outside
  the selected directory remain available until explicitly replaced or removed.
  The binding migration `20261109061544_english_lesson_audio_bindings.sql` stores account-scoped file
  references and lesson revisions. New bindings stream from Netdisk. Reading queues and lesson
  details prefer explicit narration bindings. Lesson details also play whole-vocabulary and
  recitation tracks. Individual pronunciations use the entry's stage/unit/lesson and normalized
  word. Sync uses the imported clip order from `listeningClipsFor` for sentence bindings.
  Reading offers listening in passage order, preferring each sentence’s bound clip, then its
  original numbered listening file when catalogued, then a timed range of the available narration.
  A confirmed missing file advances to the next available source for that sentence. Untimed
  sentences without a clip are omitted. U5L2 includes the 23 body segments and the spoken
  “Guess what!” heading from its reviewed recording. Its cut sheet is tied to the file and text
  signature. Edited body marks on that recording take precedence.
  For lessons awaiting migration, narration uses discovered Baidu files under
  `/airosie/english/audio/{4A|5A}/U{unit}L{lesson}.mp3`. `useBaiduReadingAudio` caches available
  keys per user through `createUserSessionStore` and establishes/renews an HttpOnly audio session;
  the detail hook and reading-list queues use the same-origin `/api/baidu/audio/{passageKey}`
  stream only for discovered keys. The app-owned server proxy validates login on each request,
  handles token refresh/Range and falls back to the project narration referenced by `reading_passage_media`. Uploads go to the Baidu project directory. Story narration retains its existing behavior.
  `useBaiduReadingAudio` also exposes discovery errors for the reading pages. Native narration
  and listening failures use core's same-origin media probe to distinguish revoked shared
  authorization, missing authorization, uncertain renewal, and transient failures. The audio
  proxy uses the fallback project narration for a missing or unavailable legacy lesson file.
  Textbook details and Story narration use `ReadingPlaybackToolbar` with their own `usePlaylistPlayer`
  instance. The toolbar provides progress, rate, restart, sentence seek when available, and collapse.
  Textbook details connect whole-vocabulary and recitation tracks, the single-track queue controls,
  and the listening drawer. Story supplies the chapter range, VTT sentence seek, and recording action.
  Changing passages stops the old queue.
  The listening drawer preloads the current clip and starts paused, with the single-read setting on.
  Previous, Next and selection changes also pause playback. Clicking an inline headphones button
  explicitly starts its clip from the beginning. After an explicit play, a multi-clip selection loops
  in passage order with a one-second gap. A single selected clip uses the single-clip loop setting.
  The textbook and story panels share a picker. Checking an outside clip extends the range, unchecking
  an interior clip drops it and all following clips, and unchecking a boundary moves it in by one.
  Clearing resets the range, independently of the current playback position.
  Collapsing the listening drawer keeps audio, passage highlighting, and the playback controls active.
  Closing it ends listening and cancels any pending transition to the next clip.
  The reading shelf groups textbook stages `4A` and `5A` under the top-level **厚海** collection;
  the shelf opens the highest available volume by default. The selector beside the list title
  switches volumes and stores the choice in the URL’s `volume` parameter. The 厚海 shelf
  uses a single account-wide current lesson stored in Auth user metadata `reading_current_lesson`;
  its card is highlighted and the volume list rotates ascending Unit/Lesson order from that lesson,
  wrapping to the first lesson at the end. Playback-all follows the displayed order. Passage highlighting
  matches vocabulary across all 厚海 volumes (currently 4A + 5A), while recall exercises remain
  scoped to the passage's own lesson. Story highlighting uses the explicitly loaded sources.
  When a passage contains matches from multiple word libraries, `PassageView` includes a source
  legend and keeps the current lesson visually identifiable without underlining; `WordPopup` shows
  the exact stage / unit / lesson source. The sticky textbook header switches between 文章 (default)
  and 总结. Once pinned, the header condenses to one row of reading controls and section tabs.
  学习／专注 remains in the article's source legend row and controls paragraph recall and
  highlighting style. 只看本课词 scopes highlights and word-card navigation to the current lesson.
  Recall exercises always remain current-lesson-only.
  A passage may also carry optional `learningSections` for textbook comprehension, contextual
  grammar practice, vocabulary application, and guided writing. The learning area orders the
  available tabs as 词汇 → 语法 → 总结 → 写作. 单词学习 displays the lesson's flashcards
  with in-page practice for the lesson or unit and fullscreen study. 单词应用 shows the lesson's
  textbook vocabulary exercises. The drawer uses the shared practice setup
  and fullscreen quiz and records completed results through `WordsContext`. A lesson without
  textbook vocabulary exercises can still show the vocabulary tab when its unit has words.
  Exercise sections reuse the
  grammar `ExerciseView` engine (`fill_blank` / `multiple_choice` / `matching`) rather than
  duplicating answer checking. Existing vocabulary is referenced with the full
  `(stage, unit, lesson, word)` tuple and resolved at runtime; only out-of-library reading aids
  belong in `glossary`. Contextual grammar exercises stay separate from `grammar_mastery` and link
  to the canonical Cambridge unit through `grammarRefs`. Each grammar section also supplies a
  data-driven `summary` (cards, contrasts, decision guide, reminders, and optional textbook images).
  Cropped Houhai summaries live under `/airosie/project/grammar-pages/houhai/<stage>/` and open
  from the course grammar tab. `ReadingGrammarSummary` renders the same structure across lessons.
  The top-level bilingual 故事屋 shelf at /stories groups series by language (en/zh).
  The shelf remembers the language on the current browser and searches titles and authors within that filter.
  Chinese editions are registered in
  `utils/story-chinese-classics.ts` and use the same underlying series, volume and chapter model.
  A single-book Chinese series opens its chapter list from the shelf and uses existing chapter URLs. `description`
  introduces the book. An optional chapter `summary` appears below the chapter title in the contents and reader.
  A volume with `poemTitles` displays those titles in order as a directory. Its `chapters` stays empty until
  it has readable poems, so these directory entries do not become reader routes or catalog documents.
  A Chinese chapter can carry `pinyin` in paragraph order with slots aligned to UTF-16 offsets.
  The directory and reader share one browser preference for ruby display, on by default for
  annotated books. Plain text continues to provide sentence anchors.
  In a whole volume, chapters gain ruby as they approach the viewport. Story text selection opens
  a lookup that tries the chapter glossary before 萌典 for Chinese or Free Dictionary API for English.
  See [Chinese story imports](../../scripts/tools/stories/README.md) for the source-edition workflows.
  The Warriors card opens `/stories/warriors`, which lists seasons in order and uses the existing season URLs.
  Register collections in utils/story-data.ts as series → volume → chapter, then regenerate
  the deployment copy with `node scripts/tools/stories/pack-library.mjs`. Readers remember
  source selections per account on this device (initially empty). Only the load button fetches
  selected stages. The independent CEFR mode reads only verified senses for the selected exact
  levels from the shared vocabulary catalog; it does not infer levels from stage memberships or
  disambiguate meanings in context. Switching modes preserves both selections. Each PassageView
  receives only words found in that chapter; cards show the level or library and the story source.
  The chapter glossary panel shows the full authored glossary independently of the active word
  filter, in switchable card and compact list views with pronunciation and authored IPA.
  For a timed glossary match, its headphone action plays the first matching sentence from the
  selected story recording. The separate word pronunciation action still uses speech synthesis.
  A chapter can list verbatim `unbrokenSentences` to keep a continuous call or nested quotation
  together during sentence selection and playback. Regenerate the chapter VTT when its splits change.
  Charlie chapter 1 uses `castPrefaceParagraphs` to separate the cast list and move the following
  spoken heading into the visible chapter header. Keep sentence text and order stable when
  reflowing paragraphs so the narration cues and saved bookmarks still resolve.
  Illustrated chapters use `illustrations` with zero-based `afterParagraph` anchors (`-1` before
  the chapter heading). Use `stories/<series>/<volume>/<filename>` in chapter data. Dragon Masters
  stores its WebPs under `/airosie/english/story/dragon-masters/pics/<volume>/`, including revised
  crops named `chNN-pNN-review-<index>-<10-hex-digest>.webp`. Other series use
  `/airosie/project/reading/stories/<series>/<volume>/`. Standard files are named `chNN-pNN.webp`
  (the second illustration on a page uses `-b`). The reader loads them
  near the viewport via the signed-in project media endpoint. For `secret-of-the-water-dragon` only,
  the reader accepts a temporary Baidu thumbnail URL and loads it directly. The service worker skips
  thumbnail caching. Missing or failed previews fall back to the authenticated, no-store original.
  Place a spread shared by two chapters at the end of the first chapter. Reference the same file
  before the second chapter heading with `chapterOnly: true` so whole-volume reading shows it once.
  Mark a reference book with `kind: 'guide'` to group it under 特别版指南 and label its sections 节.
  Pass shelf and contents metadata to client components. Pass the chapter body only to the
  reader that needs it.
  Reading word matching is centralized in `utils/word-forms.ts`: safe regular forms are generated
  at runtime, while `word_entries.word_forms` stores only explicit exceptions as categorized arrays
  (`past`, `pastParticiple`, `plural`, `thirdPerson`, etc.). All highlighting, focus navigation,
  sentence lookup and recall blanking must use the entry-aware matcher. New-word ingestion must
  audit morphology and add `wordForms` only for rule-external forms or `disableGenerated` cases.
  Story reading is continuous (no synthetic pagination). A learner explicitly bookmarks the first
  and last visible complete sentences; `story_reading_progress` restores the first sentence below
  the sticky header. The optional 逐句阅读 toggle keeps the full text and illustrations, then starts
  from the first visible body sentence. Its bottom controls walk the current chapter or whole volume
  in order, independent of audio cues. Bookmarks target the highlighted sentence in this mode, and
  exiting leaves that sentence in view. Personal microphone recordings use `/airosie/project/record/english-story-recordings`
  in Baidu and `reading_recordings` for owner-scoped metadata: recording is chapter-scoped, each chapter may own multiple independent
  clips, and there is no whole-volume recorder. Clips are compressed with `@rosie/player` and never
  reuse public narration.
- 英语阅读与厚海语法中的剑桥语法关联入口共用 `CambridgeGrammarLinks`，通过底部抽屉按需加载 `GrammarUnitDetails`。讲解、练习和原书与独立单元页共用视图，切换标签保留作答，练习沿用单元掌握度记录。
- **Grammar (`grammar/`)** — 剑桥英语语法系列（essential/intermediate/advanced，按 book 维度分书；
  目前仅 essential 入库）：内容存 Supabase jsonb，渲染层是 type → 组件注册表（未知块型降级为
  unsupported）；讲解/练习/原文三 tab + mastery 进度。详见下方 Grammar 小节。
- **`WordsContext`** — aggregates vocab (`useWordData`), mastery (`useWordMastery`), and filter
  state; all English routes consume it via `useWordsContext()`.
- **计划日期与暂存** — 单日任务、多日排期和复习以北京时间为准。使用
  `weeklyPlanForDate` 选择指定日期优先的单日任务。周计划本地暂存同时绑定用户与计划 ID，
  云端只更新 `progress_data.__rosie_session`，冲突重试保留其他进度。自适应练习按轮次续做。
  日计划和多日计划的在线暂存与离线题包共用 `planAssignmentKey`，覆盖每日词表、课程、词条绑定和题型。
  修改范围后移除不匹配的暂存，保留已提交记录及离线结算队列。只改名称不影响续练。
  首题未作答、首张词卡未翻页时不自动暂存，主动暂存仍可用。已有暂存时，「回到记忆」及重新开测要同步更新暂存阶段。
  续练按词键同步恢复题号和答案，词库加载中或题目缺词时不覆盖暂存。配置题型的计划按本轮已答题数和已练词数分别展示进度。
  判题后切题前用 `completedAnswer` 保存最终反馈，首答成绩仍取原作答。同轮本机和云端暂存优先恢复完整记录，答案与题序不符时不结算。
  今日计划按账号、计划和练习日期清除。
  `WeeklyPlanSession` 管理选中日期、练习、暂存恢复与结算。`WeeklyPlanDayGrid` 按排期累计去重后的必记词和预习词，自适应多日混合计划显示累计解锁数，
  再次点选同一天时返回空选择。`WeeklyPlanActions` 根据当天进度与计划类型显示练习入口，只回传所选子任务。
- **`utils/`** — `english-helpers` (`wordKey`/`shuffle`/`parseWordRows`; re-exports
  `getWeekStart` from `@rosie/core`), `english-data*`, `phonics`, `reading-data`
  (`readingPassages`/`buildWordMatchRegex`/`resolveMatchedWord`/`findPassage`/`parseFocusLessonKey`),
  `reading-audio-types`, weekly-plan payload/progress/report builders, `word-enrich`, `speak`.
  New Story PDFs are normalized with `scripts/import-story-pdf.mjs`; always review the generated
  text against rendered pages and populate only genuinely difficult unmatched glossary terms.
  The Dragon Masters ebook importer keeps a separate work directory outside the repository.
  Extract with `scripts/import-story-ebook.py --source <ebooks> --work <work> <volumes...>`.
  Run `scripts/lib/story-ebook-ocr.swift` with the extracted volume directories on macOS.
  `scripts/prepare-story-ebook.py --work <work> <volumes...>` assembles paragraphs and crops figures.
  Use `--text-only` to revise transcription without changing verified artwork.
  `scripts/publish-story-ebook.py --work <work> <volumes...>` prepares the draft and media plan.
  Upload the planned files with `scripts/upload-story-ebook-art.mjs --work <work> <volumes...>`
  using the existing shared Baidu account configuration. It resumes from the per-volume
  read-back receipts and rejects a conflicting file at the same path. Run the publisher with
  `--edits scripts/story-ebook-review.json`, `--glossary scripts/story-ebook-glossary.txt`,
  a reviewed vocabulary snapshot through `--dictionary`, and `--target` after reviewing the text.
  Publication requires a matching SHA-256 receipt for each referenced illustration.
- **词性回填** — `pnpm word-pos:backfill` 只读取未填 `part_of_speech` 的词条，导出高置信候选与待审核清单；默认绝不写库。确认 overrides JSON 后才以 `--apply --overrides <path>` 写入，且只写人工确认项。
- **Adaptive word plan (`utils/adaptivePlan*` + `components/words/AdaptivePlan*`)** — task-oriented
  Leitner 5-box plan (spec `docs/superpowers/specs/2026-07-09-adaptive-word-plan-design.md`, gitignored).
  Plan lifecycle statuses: `active` | `paused` | `completed` | `archived`. At most one `active` per
  user; admin pause/resume via `pausePlan`/`activatePlan`; create-while-active yields `paused`;
  `/today` and practice only surface `active`.
  Key V2 semantics: despite its compatibility name, `newWordsPerDay` is the configurable **new
  words per completed main-line batch**. A batch may span days; completing one never prevents an
  optional second batch on the same day. `reviewCap` is the historical-stage progression cap per
  batch; selection interleaves Boxes 1–5 and prioritizes weak words. Calendar due dates,
  `reviewBatchSize`, `review_only`, `bossStubbornThreshold`, and `bossPackLimit` do not gate V2
  scheduling. `backlogFuse` is retained as the weak-word reminder threshold and never pauses the
  main line. Boxes 1–5 correspond to Lv0–Lv4 respectively. Lv5 enters Boss waiting. `planQuestionPairs.ts` supplies
  formats, material fallbacks, rotation and first-attempt grading for both planners. Main-line C6
  hides length. Keep two C slots separate in previews. Ignore legacy `scope.spellingMode` and SRS
  stage when selecting exercises. Read `read_adaptive_plan_progress` for each new batch, including
  list views. Project shared levels onto active rows, leaving new words queued until activation.
  A shared pass goes straight to Boss waiting. Loss of that pass before freezing returns the word
  to main-line practice. Preserve graduated rows. Store the frozen cohort in `stats.bossKeys`
  until Boss passes. Keep roster, issued pairs, selected materials and question order in v2
  snapshots. Legacy unpaired slots retain their original settlement and never write shared levels.
  The insert trigger on exact main-line logs feeds complete pairs to `apply_english_plan_rounds`
  inside settlement. Replayed logs, repairs, Boss and Boss sink never advance a shared level.
  Read legacy v1 passage D as E. The existing log storage codes remain unchanged.
  Passing Stage 5 writes `LEARNING_PENDING + boxIndex=5 + targetBox=null` (Boss waiting); only Boss
  can mark it `MASTERED`. Boss triggers from `totalActivatedCount - lastBossActivatedCount >=
bossEveryNNew` once at least one waiting word exists, freezes **all** waiting words, uses formal C
  spelling only, and passes at first-pass independent accuracy ≥85% after the error sink is clear.
  Failure preserves the frozen cohort and never demotes words or lowers Boss difficulty. Settle does
  remote writes before local state and surfaces a「重试保存」button on failure. In-progress rounds
  are snapshotted to localStorage + `practice_pending_sessions`
  (`adaptivePlanSessionSnapshot.ts`; retained across calendar days until successful settlement or
  explicit discard, so answers survive reloads and device changes). Plan list views use the batched
  `loadProgressForPlans`. Completed rounds settle progress, mastery, exact logs, and
  `adaptive_daily_progress` atomically through `settle_adaptive_practice_round`; homepage cards
  prefer that immutable daily ledger over mutable box-state inference. **Vocab↔plan consistency is maintained at the write side**: `useWordData`'s
  `deleteWord`/`deleteStage` call `archiveAdaptiveProgressForDeletedKeys` (archives matching progress
  rows across all plans + auto-completes plans that become finishable) only when the key
  truly left the vocab (`keysRemovedFromVocab`; wordKey ignores stage). On edits,
  `write_vocabulary_positions` handles plan key changes in the catalog transaction.
  As a safety net for historical/missed orphans,
  the admin manage page still auto-detects orphaned rows and shows「清理 N 个失效词」
  (`archiveOrphanWords`) only when found. DDL lives in **`sql/adaptive-word-plans.sql`** (tracked
  mirror of the gitignored `docs/sql` copy).

## Shared English vocabulary

KET, PET, FCE and textbook vocabulary share headwords, verified senses, usages and
graded spelling groups. `word_entries.id` identifies the course position for existing
routes, lessons and immutable exam snapshots. Active catalog reads use `vocabulary_positions`.
Use the vocabulary write RPCs for admin edits/imports and archive a course position to unlist
it. Verified spelling, dictation and sense evidence uses owner-scoped shared skill progress.
KET uses the course's Chinese meaning to determine the English definition and example.
For new positions, the database matches a unique verified sense by headword, supplied
definitions and compatible POS, including reviewed course paraphrases. Reuse reviewed
spelling groups for optional text and variants. Unresolved or ambiguous positions stay
in the audit queue. Read `practice_sense_id` and `spelling_group_id` from
`vocabulary_positions` after import. Keep the course text and practice identity separate.
Single-row corrections include the original ID and expected revision. A change of lexical
identity archives the original position and saves the corrected one in the same transaction.
Refresh the catalog after saving to obtain current position and skill IDs. See
[corrections and plan keys](SHARED-VOCABULARY.md#后台纠错).
Unknown legacy aggregate evidence stays available through its original course key.
Record `answeredAt` at quiz submission or recall. Preserve the same instant in
`WordPracticeResult`, vocabulary receipts, practice snapshots and adaptive outcomes.
The vocabulary queue uses `queuedAt` only for ordering. Retrying a missing timestamp
must leave it absent. See [offline answer timing](../../apps/web/src/lib/offline/README.md).
See [the migration and import guide](SHARED-VOCABULARY.md).

The reading assessment at `/superpowers` keeps V1 fixed-bank attempts in
`src/assessment/model.ts`. The V2 pilot uses `frequency.ts` for a 4,000-headword
reference estimate and `adaptive.ts` for versioned 12-question segments and the
device-bound fallback. The API freezes issued questions, options, selection logs,
checkpoints and answer receipts in the existing JSONB attempt. Keep the bank and
oral holdout out of browser imports. The browser advances locally and clears its
pending journal after acknowledgment. See the [assessment workflow](SHARED-VOCABULARY.md#v2-个人试测接入)
for the migration, pilot access and replay export.

## PET vocabulary and practice

`/english/words/practice/pet` uses `pet/PetLearningPage.tsx` for daily learning, standalone
spelling/listening, sentence/form drills, short passage sets, sources, and separate daily/exam
results. Existing A/B/C and Boss behavior is unchanged. New dedicated PET plans default to five
new words per batch. PET units use frozen `PET Unit NN` names because legacy `wordKey` omits stage;
never reuse another stage's unit names or transfer its mastery into PET.

`WordEntry.id` is optional for old static content, but persisted PET references require the actual
`word_entries.id`. `pet/types.ts` owns PET-only types. `usePetLearning` uses the user session store;
`pet_learning_command` atomically creates, saves and completes owner-scoped sessions. Content is
admin-maintained in `pet_word_content` / `pet_exercise_sets`; sessions freeze the content revision.
Do not write personal session/review tables directly. Stable request IDs deduplicate retried writes,
and versions reject competing device edits. `PET_PENDING_SESSION` only caches unfinished answers
and queued writes; Supabase remains authoritative for saved results.

Cross-day review enrolls PET main-line Stage 5/Boss-completed words for the following day. First
independent results control 3/7/14/30-day intervals; failure/help resets to tomorrow. Same-day retries
do not promote again, and audio skips do not count as failures. Review timing uses Asia/Shanghai.
Grammar `ExerciseView` supports opt-in controlled `practice` state and ordered `acceptedAnswerSets`;
legacy grammar callers retain their prior grading and group callbacks.

Runbook and content-review workflow: [`docs/pet/README.md`](../../docs/pet/README.md).
`pnpm pet:import` invokes the resumable/idempotent `scripts/import-pet-vocabulary.mjs`; default is
a local preview, `--compare-db` adds read-only field diffs, and only explicit `--apply --creator`
writes reviewed entries. Each word is saved in order internally; `--concurrency` optionally processes
1–8 independent words, with serialized checkpoints and completed in-flight writes before failure. Never delete/rebuild a stage, renumber published allocations, overwrite
unspecified word fields, or treat extracted candidates as approved content. Migration
`20261113054603_pet_learning.sql` was applied to the linked project on 2026-11-13 following explicit
authorization. The user subsequently authorized full local content review and incremental import;
builds/checks/tests remain manual. Source manifests, local reuse/source-only decisions, the final
identity audit and retired-allocation redirects live in `docs/pet/data`. Raw rows are evidence, not
instructions or automatically approved vocabulary. The current workflow does not call Bailian.

`word_forms` overrides are additive to generated forms: when an explicitly reviewed category
replaces an unsafe generated form, also include that category in `disableGenerated`. Preserve the
reviewed alternatives, and grade contextual questions using their ordered, sense-specific
`acceptedAnswerSets`, not every form aggregated under the lemma.

## Grammar (厚海语法与剑桥英语语法)

**厚海语法** `/english/grammar/houhai` 按课次或知识点展示。`grammar/houhai-grammar.ts`
从厚海阅读共用的 `isHouhaiStage` 范围内收集 `readingPassages` 的所有语法段。
每课以原 `passage.key` 定位，如 `/english/grammar/houhai/5a-u1l1`。没有语法段的课文暂不展示。
录入时在语法段填写 `titleZh` 和 `topic`，优先沿用已有知识点分类。语法首页搜目录包含课次、
中英文标题与分类，搜全文还包含讲解和例句。课内练习和教材原图与阅读页共用，练习不写入剑桥掌握进度。

`grammarRefs` 按 `foundation`（基础复习）、`primary`（对应讲解）、`extension`（进阶拓展）
分组。按[剑桥初级目录](https://assets.cambridge.org/97811074/80537/frontmatter/9781107480537_frontmatter.pdf)
与[中级目录](https://assets.cambridge.org/97811084/57651/toc/9781108457651_toc.pdf)
同时核对书与单元号，`label` 只写学习内容。没有直接对应的单元时可省略主讲关联。
`CambridgeGrammarLinks` 只为已收录的 `(book, unitNumber)` 提供跳转，其他单元显示待开放。

### 剑桥语法多书架构

**布局**：`grammar/types.ts`（类型 + normalize + `GRAMMAR_BOOKS` 注册表 + `isGrammarBookId` 守卫）、
`grammar/grammar-index.ts`（全量静态索引，Phase 2 由 `--toc` 生成；为空时首页降级为仅展示 DB
已入库单元）、`grammar/hooks/`（overview / unit / mastery，均支持 book 参数）、
`grammar/components/`（GrammarBooksPage / GrammarHomePage / GrammarUnitPage / LessonView /
ExerciseView）。路由壳在 `apps/web/src/app/english/grammar/**`：`/english/grammar` 书籍列表页
（含全局检索）→ `/english/grammar/{book}` 书内单元列表 → `/english/grammar/{book}/{unit}` 单元页；
旧 URL `/english/grammar/<N>` 由 `[book]` 段重定向到 essential。

**多书维度**：`book` 列（`essential` / `intermediate` / `advanced`）已在 DB 和全链路中落地。

- `grammar_units`：复合 PK `(book, unit_number)`，每本书 unit_number 从 1 开始。
- `grammar_mastery`：复合 PK `(user_id, book, unit_number)`。
- `types.ts`：`GrammarBookId` union + `GRAMMAR_BOOKS` 常量注册表（新书只需追加条目，无需 migration）。
- hooks / CLI 均接受 book 参数，默认 `essential`。
- 三册目录按原书分组（`GRAMMAR_TOC_SECTIONS_BY_BOOK`）。初级正文 115 个单元，另有书尾 116–169。
  中级正文 145 个单元，高级正文 100 个单元，书后答案仅用于校对，不作为独立单元。
- 全局检索在首页（书籍列表页）跨书执行，结果按书分区；mastery 全书合并拉取
  （map key `${book}:${unit}` 天然隔离）。
- DDL 在 `0024_add_grammar_module.sql`（建表）+ `0025_add_grammar_book_dimension.sql`（加 book 列）。

**数据流**：内容存 `grammar_units`（lesson/exercises jsonb，RLS 只读，写入走 service-role），
进度存 `grammar_mastery`（完整 RLS）。`useGrammarUnit` 用模块级缓存（key = `book:unitNumber`，
内容是全局静态数据，不用 per-user store）；overview/mastery 走 `createUserSessionStore`。
单元掌握度只汇总有可判分题的练习组，保留原组序号。整组开放题不阻塞完成，也不单独写入成绩。
括号内的斜杠提示词只有能拼出完整可判对的答案时才启用排序，其余简答题保留整句输入。

**内容提取 CLI**：`pnpm grammar:extract`（`scripts/extract-grammar-unit.mjs`）按书处理
`--unit N` 或 `--range A-B`。中高级使用当前模型直接读取原图和书后答案，逐页转录并审核。
用 `--from-transcript --no-upload` 组装时不访问网络。仅有 `--no-upload` 仍可能调用外部视觉模型。
审核稿位于 `output/grammar-units/<book>/unitNNN/`。审核后以 `--upload-only --insert-only`
校验百度网盘原图并只插入缺失单元。省略 `--insert-only` 时可能覆盖已有图片和管理员编辑。

转录稿在 `output/grammar-units/transcripts/<book>/NNN.txt`。首行依次为英文标题、原书标题、
分类、难度，用竖线分隔。用 `#A` 标注小节、`>` 标注例句、`**` 标注例句加粗、`@` 与 `=`
标注表头和数据行、`~单元号|文字` 标注引用。每组以 `!1.1 题目指令` 开头，题目每行一条，
采用 `题干|答案|可选的选项一|选项二` 格式。用下划线标空。多空答案用英文逗号和空格分隔，
空内含逗号可改用分号和空格。双竖线分隔完整可接受答案组。开放题答案留空。原书答案跨页时核对相邻两页。

教材路径及版式见 `scripts/lib/grammar-books.mjs`。中级 PDF 16–305 对应印刷 2–291，
高级 PDF 17–216 对应印刷 8–207。仅对已确认版式使用
`node scripts/grammar-page-map-gen.mjs --book <id> --from-layout` 离线生成映射。
中高级原图按书分存在 `output/grammar-pages/<book>/`，初级沿用根目录，页码预览另存。
页码映射按书分文件（essential → `scripts/grammar-page-map.json`，其他书 →
`grammar-page-map-{book}.json`）；essential 缺失时用临时公式 `[19+2N, 20+2N]` 兜底，
非 essential 缺 page-map 直接报错（临时公式禁止对新书兜底）。
旧 Tesseract 脚本 `extract-grammar-pdf.mjs` 保留为 `grammar:render-pdf`。

**页码标记**：三层——单元级 `book_pages`（DB 列）、Section/练习组级 `bookPage`（渲染 p.N 角标）、
交叉引用保留原文页码。

教材页与语法插图存放在百度网盘 `/airosie/project/grammar-pages`，数据库保留相对路径。

**管理员表格编辑**：讲解区所有 `grammar_table` 对管理员显示「编辑表格」，可修改标题/表头/
单元格、增删行列，并在弹窗中实时预览。显式合并区域存入 block 的 `merges`
（`row`/`column`/`rowSpan`/`colSpan`，仅正文坐标）；字段存在时关闭旧版基于空白/重复值的
自动合并推断。中高级逐格转录表默认使用 `merges: []`，保留空白和重复标记。
`displayType` 显式控制渲染器（当前为 `standard` / `timeline`）；旧版的
“过去 / 现在 / 将来 + 空正文”表会在 normalize 时兼容识别为时间轴。保存由
`grammar-table-mutations.ts` 更新 `lesson` jsonb 并同步单元缓存。
表格内容的局部样式存入可选 `textMarks`，key 为 `title`、`header:N` 或 `body:R:C`，
范围使用纯文本字符 offset；搜索、复制、朗读仍只读 title/headers/rows 原文。编辑单元格文字时
清除该单元格的旧 mark，增删行列等结构操作则清除全表 marks，避免 offset/key 错位。

**管理员练习编辑**：练习 Tab 对管理员显示「管理练习」，点击后在当前 Tab 原地切换为编辑模式，
可新增/复制/排序/删除练习组，
编辑组编号、说明、页码，以及六种题型的题号、题干、答案、选项、关联单元；题目支持增删、
复制和排序，右侧复用 `ExerciseView` 实时预览学生端效果。保存由
`grammar-exercise-mutations.ts` 覆盖 `exercises` jsonb 并同步单元缓存。
已有 `acceptedAnswerSets` 的题在编辑器里每行一组，组内按空位用 `|` 分隔。首组同步到
`answer`，清空全部答案转为开放题。原有纯文本答案格式保持不变。

**管理员讲解编辑**：讲解 Tab 对管理员显示「管理讲解」，编辑器按
`lesson → sections → blocks → items` 的通用数据层级展示内容。交互以练习编辑器为基准：左侧新建/复制/
排序/删除分区，中间新增和编辑各类型内容块，右侧在原书对照与 `LessonView` 实时预览间切换；内容块、
例句、缩写和拼写示例均支持新增、复制、排序和删除，表格高级编辑可在草稿内直接打开，相关单元也可维护。
`GrammarEditorShared` 提供讲解/练习共用的排序、未保存关闭保护及原书/预览面板。所有操作先作用于本地草稿，确认保存后由
`grammar-lesson-mutations.ts` 整体更新 `lesson` jsonb 并同步单元缓存；不要为特定 Unit 写删除逻辑。

**词汇清单**：`vocabulary_list` 用于原书成排罗列的单词，与 `examples` 共用
`items: GrammarExample[]`，因此管理员可在「例句列表 / 词汇清单」间无损切换。渲染时使用轻量多列清单，
不使用完整例句卡片。旧 `examples` 若包含至少 6 个不含空格的纯单词，normalize 时兼容识别为
`vocabulary_list`；之后保存讲解会固化显式类型。

**情境例句展示**：`example_set.displayType` 为 `cards` / `paragraph`。前者使用编号卡片，
后者使用单一连续阅读区，不显示编号和独立卡片。两者共用 context/items，管理员可无损切换。
旧数据若 context 恰好是 items 所有英文的重复拼接，normalize 时兼容识别为 `paragraph`，
文章渲染时也会隐藏该重复 context。
情境说明使用 `contextMarks`，每条 GrammarExample 的英文/中文/注释样式使用
`textMarks.en` / `textMarks.zh` / `textMarks.note`；所有展示类型共用这些样式元数据，不修改原文。

**规则说明状态**：`rule_text` 保持原块类型，可选 `tone` 为 `info` / `success` /
`warning` / `error`，未设置的旧数据按 `info` 渲染。四种状态使用无边框浅色背景与状态图标。
局部文字样式使用可选 `textMarks`，正文 `text` 始终保持纯文本；编辑正文时清除该块旧 marks，
避免 offset 错位。

**框架扩展四步流程**（新增内容块/题型时）：

1. `types.ts` 加 union 成员 + `normalizeBlocks`/`normalizeExercises` 分支（未知 type 自动归一为
   `unsupported`，永不崩溃）；
2. `LessonView` 的 `BlockView` 或 `ExerciseView` 加渲染分支；
3. 提取 Prompt（`scripts/extract-grammar-unit.mjs` 的 `EXTRACTION_PROMPT`）同步加块类型说明；
4. 重跑一个单元验证端到端。

## Adding phonics rules

Card, immersive, study and quiz views pass the entry IPA to `PhonicsWord`.
Add spelling, sound alternatives, display class and position constraints in
`src/utils/phonics-rules.ts`. Silent spelling candidates carry their letter offsets and
position constraints. The matcher emits them only when the word and IPA align, so a spoken
variant such as the /t/ in `often` can still match. The matcher in `src/utils/phonics.ts` prefers longer
teaching chunks only when both the remaining spelling and IPA align. It respects
authored syllable breaks and uses a small spelling-only fallback for missing or
unmatched pronunciations. The regression and transfer cases live in
`apps/web/tests/english-phonics.test.ts`. Each
category's color is a CSS variable in this package's own `src/english.css` (`--ph-digraph`, …)
mirrored in `PHONICS_LEGEND` in `phonics.ts`. `english.css` is package-private (imported once from
`src/index.ts`) and also holds the `.ph-*`/`.kw-*` classes, the word-monster (`--wm-*`) + rescue
(`--rescue-*`) vars, the `belly-pop` keyframe, and the reading recall-quiz decorations — none of
this lives in the app's `globals.css`.

## Dependencies (the only things English imports from outside)

- **`@rosie/core`** — Supabase client, `useAuth`, shared types, constants, `masteryUtils`,
  `getWeekStart`.
- **`@rosie/ui`** — shared UI primitives.
- **`@rosie/player`** — base playback engine (reading audio) + `compressAudioToMp3`.
- **`@rosie/rewards`** — shared gamification (stars / wallet / vouchers).
- npm: `react`, `next`, `clsx`, `xlsx`, `@supabase/supabase-js`.

English must never depend on another subject-module package; `core`/`ui`/`player`/`rewards` must
never depend on English.

## Public API & convention

The public entry `@rosie/english` exports named components and learning utilities.
The server boundary for stories is `apps/web/src/lib/story-library.ts`.
The deployed directory and compressed volumes live in `apps/web/story-library`.
Only authoring scripts and local corpus tests should import `utils/story-data.ts`.
The client receives the current chapter with its page. Whole-book reading starts at the
bookmark and loads chapters near the viewport via authenticated `/api/stories/chapter`.
IndexedDB entries use the user, series, volume, chapter and book version. The server checks
the compressed SHA-256 and shares in-flight reads by version. Keep the chapter keys,
sentence splits, audio slots and bookmark text stable across editions.
The service-only `story_series` and `story_volumes` tables index verified Baidu backups.
Reading text and bundled timing files is independent of the backup account.
See [packaging and recovery](../../scripts/tools/stories/README.md).
When saved words refer to stories, the client reads English volume and chapter titles from the
authenticated `/api/stories/chapter-directory` endpoint.

Imports **within** this package are **relative** (`../utils/english-helpers`, `./FlashCard`). Do not
add a path alias — Next compiles this package via `transpilePackages`.

## How it plugs into the app

Routes stay in `apps/web/src/app/english/**` (cards/daily/practice/reading/weekly/grammar + layout).
The audio module consumes English-owned `reading-data` from `@rosie/english`.

## Commands

```bash
pnpm --filter @rosie/english typecheck
pnpm --filter @rosie/english lint
```

5A U3L2 listening practice maps 28 numbered MP3s to the title, headings and sentence anchors
in `utils/listening-clips.ts`. A sentence can have multiple clause recordings. The reading
detail drawer streams `/api/baidu/audio/5a-u3l2?clip=01` through the existing authenticated
Baidu audio session. Clip streams use the shared account's `5A/listening/U3L2` directory.

5A U3L3 maps 24 single-sentence MP3s under `5A/listening/U3L3` to matching
`narrationCues` and listening anchors. Exercise instructions and spoken dates stay in the
full recording only. Clip-local `singleRead` times exclude the surrounding silence;
the drawer also loops single-reading files when they end before the three-second wait.

5A Unit 6 uses bound narration, vocabulary and single-read clips under
`/airosie/english/5A/U6L{1,2,3}/`. Keep the translations and targets in
`utils/u6-listening.ts` in recording order. The two standalone hashtags in Lesson 3
have narration marks but are omitted from listening practice and sentence homework. The hashtag in the
contest instructions stays in its sentence.

Named homework entries can open cards/practice with `stage`, comma-separated `units`, and comma-separated `lessons` (`unit::lesson`). `usePracticeEntryScope` waits for the requested stage data, applies the URL scope once and clears stale word/mastery filters. Explicit invalid scopes display an error. Reading entries use `/english/words/reading/{key}`; grammar entries use `/english/grammar/{book}/{unitId}`. Catalog generation is owned by the web task-entry adapter.

Homework multi-day plan entries embed `WeeklyPlanSession` with `embedded` and the frozen
row's `planId`/`date` inside the full-width bottom drawer. Web supplies `WordsProvider`
with the full vocabulary and an isolated `ImmersiveProvider`; plan reads reuse
`englishWeeklyPlansStore`. Only one bound item is mounted at a time. Embedded study,
quiz and results fill the available width, and returning stays on the bound date.
Same-date pending practice resumes; another date's pending practice prevents automatic
start and requires an explicit start before replacing that stash. Successful progress
writes patch the plan session cache, including clearing the saved pending session.
Standalone practice keeps its existing layout. Build, type and runtime checks remain manual.

Task-entry sentence rows use the existing `readingSegments` and listening target conventions (`paragraph-sentence`). The app stores English text/available translation and discovers explicit clip slots, verified legacy clip files and narration cue segments; unavailable translations or timestamps are never synthesized. `readingSegments` is exported for this adapter.

`ListeningClipText` owns the shared highlighted English and optional Chinese translation used by
the reading listening drawer and task-entry sentence previews. Web previews reuse `ResourcePlayer`
for authenticated clip/ranged-narration playback; selecting or replaying audio is explicit, and
collapsing the preview unmounts its player and stops playback.

Web's `ReadingPassageDetail` is shared by the reading route and task-entry full-text drawers.
The drawer retains the original layout, navigation, floating listening/player controls and
weekly reading behavior, supplying only the passage key and scroll-container ref. Reading rows open the drawer directly;
sentence previews offer 查看全文 and stop their local audio before opening it. Closing the drawer
unmounts the reader and stops its audio without discarding the entry editor.

### Story narration

The admin toolbox at `/admin/tools/audio-alignment` edits bound Story and textbook tracks.
Story readers consume live WebVTT and use the selected edition's timeline for unmanaged tracks.
Textbook reading uses the same marks for narration highlights and for single-read intervals
on separately bound listening clips. The web app owns the catalog adapters. A mark is
applied to its bound file and exact sentence segmentation. Saving updates the current
timeline immediately.

Store shared story narration under the series directory in `/airosie/english/story/`.
Dragon Masters uses `dragon-masters/<NN - Book Title>/` with the book title, chapter number
and chapter title in each MP3 filename. When copying recordings, verify the audio matches,
then bind each original slot to the copy's exact path and Baidu file ID.

Chapter readers prefer the bound chapter recording. They can also play the original
whole-book recording using `full.vtt`, whose cues use the original file's absolute
timeline. A chapter's optional `fullNarrationRange` limits ordinary narration to its
interval in that file. Sentence preview always seeks on the original audio URL.
The Warriors shelf registers eight seasons with six volumes each in source order in
`src/utils/story-warriors.ts`. Each volume's `originalAudioFiles` lists the actual MP3
filenames under `/airosie/english/story/warriors/<numbered-season>/<book-slug>/`.
Upload the local `output/warriors/baidu-upload/warriors` folder manually. In the
English Story tab of `/admin/sync`, choose the book's directory to match those filenames.
Whole-book and chapter recordings retain their existing slots. Multipart recordings
use `track:part-XX` and a corresponding `part-XX.vtt` on each original file's timeline.
A book's `track-index.json` maps chapter keys to measured file ranges in milliseconds.
A range marked `partial` covers only the portion located so far. Sentence selections
spanning two original files play those ranges in order. The local import writes per-book
alignment coverage, including untimed sentence IDs, under `output/warriors/audio-timings`.

English story chapter/full readers use the bound Baidu chapter or narration asset and native
WebVTT metadata tracks. 听记 loads the selected recording's VTT on demand, preloads the current
timed sentence, and starts after an explicit play. The panel can play one sentence or an ordered
range of timed sentences. Continuous reading defaults to off. When enabled, a sentence's inline
headphones button plays from that sentence through the remaining timed sentences in its chapter.
When disabled, it plays just that sentence. Continuous playback started inside the selected range
using the panel stops at the end of that range or chapter, whichever comes first. Continuous reading
groups consecutive, ordered cues from the same recording into one span and follows sentence markers
inside it. Original pauses play through, while the markers update the text and word-panel highlights.
Individual sentence playback uses its own cue fragments, including fragments across files. The finite
program reuses buffered media when the next segment uses the same stream.
English volume directories offer inline playback from the beginning or the first bookmarked
sentence. Use the bound whole recording first, then a complete set of chapter recordings
if necessary. A missing cue leaves playback stopped. In the full reader, selecting a chapter
recording scrolls to its section and starts it only if normal narration was playing.
Normal narration keeps play/pause, seeking, and the sentence-mode action in a bottom toolbar.
Its disclosure holds time, speed, loop, recording, and restart controls. The dock can minimize at
the lower right while audio continues. Opening sentence mode stops normal narration. Returning
to normal narration starts from the current sentence cue if it is in the selected recording.
Adjusting the range or closing the sentence panel stops the current
sentence program. Story shortcuts and playback occupy separate rows above and below the scrollable
passage. Chapter navigation shares the top button row and stays available when shortcuts are collapsed.
The compact top toolbar uses icons for its direct actions and preserves their accessible names.
On chapter pages, adjacent chapter shortcuts flank the active narration toolbar when the reading
column has room for both side slots.
The wide-screen sentence panel spans the passage column. Highlight following, bookmarks, and
silent-reading detection use the passage viewport.
The 逐句难词 panel opens by default and can be collapsed. It groups the current chapter's authored and personal difficult words in
sentence order. Each group shows the full sentence once above the cards with the matched forms
bolded. Personal cards provide an action that removes the saved word from this sentence and refreshes the difficult-word notebook.
The panel highlights and scrolls to the playing or manually selected sentence. During silent
reading outside sentence mode, it follows the top visible body sentence. If that sentence has no
entries, the next group, or the last group at chapter end, comes into view in its regular style.
On wide screens the panel starts below the shortcuts, beside the passage and player. The list
centers the active word group when the available scroll range allows it.
On narrow screens it sits in the current paragraph's flow.
The chapter glossary entry is named 本章词表. In 专注 mode (the default) the wide toolbar keeps
学习/专注, narration, 逐句模式, 逐句难词 and 书签 visible and tucks 录制, 本章词表, 词库 filters and 大字
into the ⋯ popover, matching the narrow-screen compact toolbar.
The text selection toolbar can add personal words or phrases from one sentence. Marks are owner-scoped
by series, volume, chapter, sentence index and exact text in `story_sentence_difficult_words`.
Each term has its own card. Activating a card scrolls the passage to the source sentence and highlights
both the sentence and the matched form. Personal English cards load vocabulary details when visible,
using the shared catalog, the authenticated story dictionary mode of `/api/word-enrich`, and the
English dictionary fallback for available fields.

The English difficult-word notebook at `/english/words/hard` combines existing
film and English Story marks with textbook passage marks in
`english_reading_hard_words`. Each source loads and retries independently per account.
The notebook can show saved words before the chapter directory arrives. While titles
are unavailable it uses the saved volume and chapter keys and excludes Chinese
series by their `zh-` prefix. It groups matching written forms and keeps each
saved sentence and source. The theater endpoint resolves movie titles only for
the signed-in user's word records. Its source links open the movie at the saved
subtitle time. Textbook passage popups can save the current word and sentence.
Textbook prose also shares the Story selection toolbar. Selecting a word or phrase
within one sentence saves it with the passage title and full sentence, including
when the sentence spans multiple listening clips.
Story and textbook prose, the listening sentence panel and interactive film
captions highlight saved terms and practice wrong words and open word details
on click. The practice wrong-word tab still follows the selected textbook.

The notebook builds groups of at most five from due saved terms, unresolved
current-textbook mistakes and unseen terms. Search and source filters can also
start a group or a single-word review. Saved terms use their own sentence for
cloze questions, with spelling for short words after two successful scheduled
reviews and an audio prompt if no usable context is available. Each first-pass
answer updates the signed-in user's `english_hard_word_reviews` by normalized
term through `review_english_hard_word`. The first answer per Beijing day
determines the schedule. Independent success at a due review advances the gap
through 1, 3, 7, 14 and 30 days. Errors and hints restart at one day.
Textbook questions use the original entry and `WordsContext.recordBatch`
for unaided first attempts only. Missed and assisted terms get one additional
unscored pass. The current question order is local to the open dialog.

Notebook cards show pronunciation, IPA and both definitions directly. 查看原句
expands the saved contexts and source links. Visible cards, personal English
Story marks, hard-word details and post-answer feedback share
`useHardWordDefinition`. It loads the owner's `english_hard_word_definitions`
in pages, coalesces lookups by normalized term and saves successful dictionary
results independently of review progress. Textbook fields take precedence.
Partial results can be retried on the card. Generated meanings are marked as AI
and describe the term generally, without inferring a sense from the saved sentence.
After cache and catalog misses, the story dictionary route sends only the term
to Zhipu `glm-4.7-flash` when `ZHIPU_API_KEY` is set. With another provider
configured, Zhipu gets up to 3.5 seconds of the 7-second server budget. Errors,
timeouts or missing IPA or bilingual meanings fall through to the existing
word enrichment provider (normally Qwen). The client retains its 8-second
timeout and Free Dictionary fallback.

From the repo root, run
`python3 scripts/align-story-audio.py` to process Charlie's numbered recordings from
`~/rosie/Charlie and the Chocolate Factory` in chapter order. The leading number maps to
the catalog chapter number; unnumbered files are ignored. Override the folder with
`--audio-dir "/path/to/numbered/audio"` or limit the run with `--chapter 1`.
Use `--full "/path/to/book.mp3"` for a separately recorded
whole book. Other English books use `--series SLUG --book SLUG`. Requires workspace Node/jiti,
Python 3, ffmpeg, whisper-cli and a local English ggml model (override with `--model PATH`).
Use the same recording as the Baidu binding. Repack the generated
`apps/web/public/story-timings/<series>/<book>/*.vtt` into the deployment copy. Transcripts and uncertain
sentence reports stay under `output/story-alignment`. Gaps remain unhighlighted.
Regenerate after changing the recording or text; unchanged completed tracks are skipped.
