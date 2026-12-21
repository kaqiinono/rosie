# @rosie/tasks

练习册排期通过 web 层 ScheduledPages 在今日计划和作业看板单列展示，使用 workbook_plan 与 workbook_progress 摘要，不生成 task_homework 或生命树奖励。见 ../workbook/AGENTS.md。

The timetable lives at `/tasks/timetable`. Load courses, recurrence rules, exceptions, calendars and display preferences through the owner-scoped core session store. Course and rule edits, archives and semester copies use atomic owner-checked RPCs. Compute occurrences and in-page reminders from current schedules. Use forward migrations for schema changes.

The 课程 tab opens the SVAR Willow Gantt overview from the 甘特图 button. The full-screen dialog rotates its content in a portrait viewport and adapts directly to landscape. It inherits the current course filters and semester and offers day, week (default), and month scales. Without a dated semester, it opens on a 12-week window. A custom inclusive date range clips spans and hides rows without visible spans in that range. Each course occupies one row, with spans derived from its scheduled dates, rescheduling, flexible rules, and the cancelled-class filter.

Course names and visible spans open the same course details and return focus to the clicked control when closed. Gantt weeks run Monday through Sunday and display their date range below a week number starting at W1 in the displayed range. The day scale shades the Saturday and Sunday columns.

Course priority ranges from P0 (highest) to P4 and defaults to P2 for new and existing courses. Course cards and Gantt rows share one stable priority sort after filtering. Single-course and semester copies inherit the source priority. Priority-only edits use the course revision check and can be saved for ended courses. Migration `20261125035931_task_course_priority.sql` is applied to `rosie-tokyo`.

Course settings store outbound and return travel independently in minutes. Course and semester copies retain both values. Travel-only edits use the owner-scoped revision check without changing recurrence. The life tree and homework board clip class and travel to the configured Beijing homework window and merge overlaps before calculating availability. Migration `20261201074606_task_course_travel_times.sql` is applied to `rosie-tokyo`.

Course creation and timetable filters use 美育 (`aesthetic_education`) for art, science and sports. The migration updates existing course subjects in place, preserving course IDs and schedules.

Homework management lives at `/tasks/homework` as the 「作业」 tab beside 课程表/日程/课程 (tab list in `components/taskSections.ts`; the other three switch inside `/tasks/timetable`, which also accepts `?section=agenda|courses`). `useHomeworkData` reads/writes `task_homework` (owner RLS) through the `task_homework` session store and patches the cache after each write. Fields: name, subject (chinese/math/english/life), cycle (daily/weekly/biweekly/three_weekly/monthly/custom), times_per_week (weekly and legacy custom schedules, default 1), start/end weekday (weekly) or start/end date (custom), times_per_cycle (positive count for biweekly/three_weekly/monthly, default 1), estimated_minutes (0–120), notes, enabled. Biweekly and three-weekly periods span 14 and 21 days from start_date. Monthly periods use calendar months. Validation in `homework.ts` mirrors the table's check constraints.
New or resaved custom academic homework spans one inclusive start/end date range. Its weekly count is null. A bound list uses a checklist of individual rows, with the first batch available on the effective start and later batches on each day or chosen weekday. A task without list rows has one completion target. Unsaved legacy custom templates retain their weekly count and seven-day windows. Conversion preserves started and completed records and their reserved rows. Migration `20261208112948_custom_homework_single_window` is applied to rosie-tokyo.

Homework priority ranges from P0 (highest) to P4. Existing and new homework default to P2. The homework list shows higher priorities first and keeps the newest entries first within each priority.

`/tasks/homework` opens the homework board by default. `?view=manage` opens template
management and the existing journal. The web layer supplies the board from saved life-tree
assignments, including official history, and uses the shared timetable availability calculation.
The board and `/dev-preview/homework-density-board` share React views in `apps/web/src/components/homework-board`.
The web layer supplies course capacity, formal progress, and per-unit placement through typed callbacks.
The board's pencil edits the Beijing homework window, which defaults to 18:00–21:30. 「仅今天」 saves a single-date override. 「全部应用」 sets a default beginning today and preserves previous dates. Both use the existing owner-scoped timetable preference JSON. The display and homework preference editors merge their changes using the same revision check.
The board opens the same homework editor and execution details as management. A board check-in
confirms planned units through `/api/time-tree`. Only unsettled board check-ins can be undone.
Postponement and weighted rebalancing save each affected unfinished unit's planned date on its
original work step through `/api/time-tree`. The account shares those dates across devices.
The row action moves only overdue unfinished units to today. The cell action moves only that cell's
unfinished units to its next scheduled weekday or calendar day, according to its weekend setting.
These explicit moves retain the original deadline and can exceed estimated capacity. Weighted
rebalancing remains separate. While a move or undo is saving, both actions are disabled.
The management journal groups skipped homework by occurrence in the 「不做」 list. It shows work marked
on the current Beijing date or the six preceding dates. Older records without a skip date use their
planned date, falling back to their scheduled date. Hidden records stay skipped.
「撤销不做」 reopens the skipped parts on their saved schedule. Completed parts and
earned rewards are retained. Life habits remain available only on their scheduled day. The board displays those outcomes and
stores stars as browser preferences scoped to the account. The life-tree bubbles and both dated
task lists project the same scheduled units and progress. Per-repetition flowers and whole-task
rewards are settled by the same server operations. See `tree.md` for completion semantics.

All homework cycles show the same 「包含周末」 checkbox and new definitions default to weekdays.
`schedule_include_weekends` stores the explicit choice. Null keeps the old effective schedule:
daily academic work uses `include_weekends`, and other templates include weekends. Migration
`20261208124108_task_homework_weekend_schedule.sql` is applied to `rosie-tokyo`. Weekday-only
work skips weekends for new occurrences, course releases, carry-forward and board placements.
The original cycle boundaries and historical receipts are retained. Untouched weekend occurrences
that cannot be placed in the current window are held in `weekendExcludedSteps`, with notes preserved.

The production life tree at /time-tree generates owner-scoped occurrences from these templates.
Homework cards with a practice binding expose 本期内容 through the web-provided renderer.
The card and `HomeworkContentPanel` preview share the current scheduled occurrence, including
completed snapshots. When no snapshot exists, web derives the display from the schedule or
legacy cursor without reserving it. Word plans show assigned words by unit and lesson.
Hosted migration `20261119140300_task_homework_zero_minutes.sql` allows a zero estimate. A zero-minute academic
occurrence pops on click and completes with one flower and the base rewards. Moving between zero and
a positive estimate updates occurrences that have never started, including any split steps.
Life editing hides duration and practice-entry fields and saves a null practice binding.
Life execution normalizes the stored estimate to zero, and list/date totals exclude life durations.
Life templates are persistent switches that generate one current-day bubble on allowed days.
They use the weekend setting and run independently of the academic recurrence window and duration.
They never split, start a timer or bind practice. A pop atomically completes and grants ordinary
sun/water rewards, opens a flower on its leaf and settles a life fruit when the fixed academic tasks on that leaf are complete.
Unpopped life instances expire at Shanghai midnight without rewards or diary entries; they
never enter wilted work or historical buds. Disable/delete removes their unfinished instances
on sync. Completed records and their flowers/fruits/rewards remain. Academic rules are unchanged.
The homework tab and /today/calendar share the execution records via /api/time-tree.

### 今日计划与作业完成

练习保存后通知 web，单题作答不额外查询作业。首页、今日计划、生命树和作业看板进入时合并补查，
离线队列按批次触发。账号和日期以服务端登录身份及北京时间为准。只有当天的练习、任务和实际排期
能明确对应时才联动。跨日补做、仅名字相同的作业、无法区分的计次和重复题保留手动处理。

`planBindings.ts` 依据入口快照和看板的有效排期匹配单元。`planProgress.ts` 读取已保存的口算题量、
英语指定计划和日期的进度、自适应当日结算、数学计划必做题、语文整批过关或当日提交并完成的专项。
`autoCompleteHomework.ts` 在 `/api/time-tree` 的同步请求中复用看板打卡、课程推进和奖励结算。
同一绑定当天从看板撤销的单元保存在步骤的 `planUndo` 中，补查时跳过，仍可手动打卡。

手动打卡覆盖计划当天全部内容后，首页和今日计划显示「作业已打卡」。该状态由作业回执推导，
不写回学科作答、分数、掌握度或练习报告，也不用于触发其他任务的完成。

The protocol-2 release loads weekly/monthly history by Beijing calendar date and includes
the other steps of each matching occurrence. Edits return the changed rows and account
fields. Storage migration and coordinated rollback are documented in `tree.md`.
Completing a leaf's fixed academic work settles its flowers in the same revision. Life and
weekly, biweekly or three-weekly academic work do not block settlement. Fixed tasks flower on
their assigned date and cycle sessions flower on their actual completion date. Unfinished cycle
tasks roll forward with their original deadline and progress. Each qualifying leaf earns its
rainbow once. Periodic homework earns double tomatoes on whole-task completion if cumulative
timed work is at least half the estimate and below the estimate, or completion is on a Beijing
date before the original deadline. The two conditions do not stack.
Shared StepPanel and the life tree highlight the reward. Existing twelve-apple and blind-box
cooldown rules remain. No migration or historical backfill; see `tree.md` for manual acceptance.
Saving, disabling or deleting a homework template patches its list and requests an owner-scoped
execution sync, even if the tree has not opened. The loaded `time_tree` store then refreshes through
the read-only scene endpoint. A successful template write remains saved if execution sync fails.
Migration `20261117190930_time_tree_sync_revisions` bumps the template revision on each write so
the scheduled job can pick up pending changes. Sync records the revision sampled before reading templates.
Normal sync updates unfinished steps' name, subject, priority and instructions. Changes of practice
binding apply only to open work planned for today or later. Overdue makeup keeps its assigned content.
Timing, estimated minutes, stages, placement, deadlines and occurrence notes follow the existing snapshots,
with duration changes for zero-minute transitions and periodic upgrades described in this guide.
Changing bindings releases obsolete legacy reservations without advancing them; completed split
parts keep their original content while unfinished parts receive the new content.
Both execution views expose 重新生成作业. The default inclusive range is today through today + 6;
only today/future ranges within the next year are accepted. Preview counts replaceable step records
(including unstarted weekend holding records). Replacement operates on whole occurrences: every
split part must be inside the range, nonhistorical and untouched. Started/completed/skipped/settled
or audited work is retained. Confirmation carries the preview garden revision and count; conflicts
require a fresh preview. The server uses current enabled homework definitions, releases only removed
legacy reservations and commits through the existing garden RPC. No database migration is needed.
Unstarted replacement records lose their old per-occurrence notes and snapshots; the dialog says so.
Template dates and elapsed-time reporting use Asia/Shanghai. Never substitute preview seed data
for a failed request or generate performance timestamps from estimated minutes.

## 练习入口

作业课程选择旁提供「自动推进」（默认开）、按日/按周/随作业推进，以及按周的推进星期（默认周一）。
随作业推进保存 `progression.mode = 'homework'` 与 `progression.schedule` 排期快照，日期和星期跟随作业，无单独的推进星期。
`homeworkSchedule.ts` 的周期窗口同时用于 web 生成和课程定位：每个 occurrence 使用下一组，
按 occurrence 中的周期起点/序号定位，避免分次收花、拆分、补做、改期或重新生成重复推进。
保存当日所在有效窗口作为首组；若当日不在排期中，下一有效窗口作为首组。改排期生成新 binding key 并重设锚点。
该模式的数学题同样保留份次快照，不因其他作业完成而重排后续组。
「推进数量」与推进方式同一行，默认 1，须为正整数；每份作业包含该数量的连续项，每周期切换下一组（数量 3：1–3、4–6），末组保留剩余项。快照 `items` 保存整组内容及逐项链接，列表和详情完整展示；旧单项快照继续读取 `row`/`href`，不改写。
开启自动推进时，从起始项到清单末尾的剩余数量按当前周期内可用的连续推进批次平摊，向上取整。自定义作业算至结束日期，日常作业无截止日时默认 1。按内容清单和周期计次的作业按课程组计算，计次目标独立。手填数量保留在既有绑定 JSON 中，开关关闭后仍可调整。
逐句入口同步时按所选句的课文和句子标识找回起点。选中句计入剩余数量。最新清单中无法确认该句时，重新选定起点后再保存。
逐句听读和背诵的任务详情在底部操作区提供一个「查看全文」按钮。同一篇课文的句子共用原文，涉及多篇课文时可在抽屉内切换。句子卡保留播放和展开操作。
旧配置缺少 `progression.amount` 时按 1 处理；修改数量同样生成新版本并重设锚点。
保存课程设置时将 `progression` 写入既有 `practice_binding` JSON，无需新增数据库列。
新版本以保存日为锚点；改变起点、规则、周末排期或显式同步会生成新 key 并重设锚点。
按日计算日期差；每日作业关闭周末时仅统计工作日，周末保存时首个工作日仍使用起始项。
按周从锚点之后第一次指定星期起递进；关闭自动推进固定起始项。耗尽不循环。
新规则在生成 occurrence 时保存 `calendarBased` 内容快照，拆分步骤共用同一项，
补做、改期、完成不会改变课程或再次推进，也不受旧 occurrence 占用限制。
普通数学题作业在结算后，按已做的参数行 ID 跳过已完成题目，为未开始且未编辑的后续作业重新分配剩余题目。分次收花和关闭自动推进的配置沿用各自规则。详见 `tree.md`。
编辑保存后，按北京时间的计划日（缺失时取原排定日），仅今天及以后的未完成步骤同步新 binding。枯萎箱补做沿用原快照或旧入口游标。
旧版自定义作业用份次原始日期计算课程批次。新版自定义作业冻结每项练习的开放日期，看板按开放日排入格子。负荷均衡后的排期用于展示和执行，已开放但未完成的内容可继续补做。
周末暂存保留日期课程快照，只有旧游标的预览占用会释放。只读列表和生成/开始共用日期解析。
手动验收：周五到周一不跳课、周末新建的首个工作日、指定星期切换、未完成仍按日期推进、
关闭固定课程、同周重复课程、拆分与补做、耗尽、编辑后仅未完成快照更新；本次未运行检查或测试。

`/setting/task-entries` maintains owner-scoped named relative-path templates and complete ordered parameter rows. `practiceEntries.ts` owns the pure URL/binding contract; `usePracticeEntries` uses the core session store. Homework selects an entry and a starting row only, storing an immutable `practice_binding` snapshot. Changing unrelated homework fields preserves its binding key. Explicit entry/start changes or syncing creates a new execution version. Subject catalog adapters live in web, not tasks. See `docs/task-practice-entries.md`.

Practice parameter rows may include `content` blocks and multiple `resources`. Resource URLs use stable same-origin media bindings or explicit HTTPS direct links. Auto-discovery status distinguishes errors from empty results; manual edits, deletions and ordering survive refresh. Subject-specific discovery and playback live in web.

Entry management filters its list, quick links and catalog sources by subject. The list and the homework entry menu show the most recently updated entry first. Homework entry choices are restricted to the homework subject; changing that subject clears the entire draft binding (including the starting row), without mutating existing garden snapshots.

Homework starting rows use cascading selectors from optional row `selectionPath` metadata (legacy snapshots infer groups from their existing variables). Parent changes clear descendants and the draft start ID; saving requires a concrete row. Selecting the original starting row preserves the binding key. Classification only locates the starting row: it never filters, sorts or truncates the binding's ordered rows. Catalog adapters populate labels; entry management permits manual hierarchy edits.

`PracticeStartPicker` 从 barrel 导出，可选 `purpose="content"` 用于真实内容预览的逐级定位，隐藏起点保存/递进说明；默认 `start` 行为保持不变。预览不调用 bindEntry 或写入任何绑定。

`useHomeworkData` 从 barrel 导出，生命树日期任务列表复用其账户会话缓存读取作业配置。
列表的未绑定内容预览由 web 根据配置与 garden 游标只读派生，不调用绑定或递进操作。

Content management now selects subject and cascading course scope, with no standalone catalog-kind control. Web generates ordered rows and resolves resources only for the selected scope. `selectionPath` plus row IDs retains the selected snapshot; `values.contentType` and optional `requiresRecite` select shared presentation. No database shape or progression transaction changed. See docs/task-practice-entries.md.

First-use presets and course additions share web's `buildCatalog` metadata and
`generateCatalogRows` ordering/resource resolution. New English rows use numeric stage/unit/lesson/
paragraph/sentence order; other subjects retain authoritative curriculum order. Adding courses
retains existing row objects and their manual relative order, appending new ordered rows. Opening
entry management loads the saved list and does not read the setup receipt. Clicking 内容预设
creates the current presets when no receipt exists; later clicks update same-subject, same-name
preset rows and insert presets that are missing. Homework bindings are not auto-synchronized.

每周学科作业在设定的周窗口内只有一份；预计耗时是整周目标，每 10 分钟一朵，向上取整。
随作业推进时，每周计划组数决定同一周卡的连续课程组数；收工次数由用户决定。
首次同步合并当前／未来周的未完成任务，保留已有收工和奖励记录。
每两周或每三周的学科作业继续按各份分次收花，自动推进独立选择新份次的课程。
新份次从自己的周期窗口起点出现。普通同步将尚未开始、未完成、未编辑题目或手动改期的
当前/未来旧份次补为分次收花；同份旧拆分步骤合并，保留总计划时长、已有课程快照和各步备注。
当前周期的旧排期提前到今天，未来周期使用窗口起点；已有收花、计时、奖励或历史记录的份次保留。
花位按预计耗时每 10 分钟一朵向上取整。题目进度从本份练习中的具体题目 ID 和答对记录派生；
有具体题目时显示完成数/总数，无具体题目时隐藏。
累计实际用时每满 10 分钟自动选中一朵花，保存进度时服务器按同一规则结算。
每次收工保留相同 occurrence、练习快照和独立的每日记录；完成整份才推进练习游标。
作业内嵌数学题按实际答对的 problemId 对本份去重。

## 周期作业完成方式

每周、每两周和每三周的学科作业可使用 `completion_mode`。按次数完成时，次数是整个周期的目标，同日可完成多次；按清单完成时，每一课的全部条目勾选后确认完成该课。数学按同一讲和题型、英语逐句按同一课分组。课程推进开关、频率、数量独立于完成目标。无课程的计次作业只设置次数。空模式表示沿用旧作业，包括旧周组数和逐条起点。日、月、自定义及生活作业沿用原流程。

未绑定课程的每周计次任务每次保存一朵花。当天收工后，作业管理提供「再做一次」，生命树在次日恢复剩余任务。整份番茄在最后一次结算。旧周任务在本周改为此模式时沿用进行中的步骤和累计时长，旧收工记录与已发奖励保留。

在有效周期中途重设入口，首组课程从重设当天开放，沿用本期截止日。已过期的旧日作业保留原记录，后续各期按原周期推进。若旧排期已将首组推到下期，本期仍开放且后续课程尚未开始时，同步会补回本期。

选择「同步入口内容并重设起点」后，保存时重新读取账户下该入口的最新内容。对本期仍在执行的课程清单，显式重设更新待做项，保留计时、收花回执和已勾选条目。按新清单的条目 ID 计算进度，已完成但移出的内容可在作业详情查看。普通保存、已经结束的周期和枯萎箱沿用原快照。
