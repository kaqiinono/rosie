# @rosie/calc

The 口算 (mental-arithmetic) module, extracted as a standalone workspace package so it can be
worked on, type-checked, and reasoned about in isolation.

**Scope rule for agents:** to change calc behavior, you almost always only need files in this
package. Read here first; reach into `@rosie/core` / `@rosie/rewards` only for the shared
primitives below. You should not need to read other subject modules (math, english, etc.).

## Dependencies (the only things calc imports from outside)

- **`@rosie/core`** — Supabase client, `useAuth`/`AuthProvider`, shared types (incl. the calc
  types `CalcQuestion`, `CalcSession`, `CalcBlock`, `MixedOp`, `CalcSettings`, `CalcLevel`,
  `CalcCategory`, `CalcMistake`, voucher/ledger types), constants (`todayStr`, `STORAGE_KEYS`,
  message pools), `confetti`. **Calc types live in core** (not here) because the shared
  rewards subsystem also references them — moving them here would create a cycle.
- **`@rosie/rewards`** — the shared gamification subsystem: `StarHudProvider`/`useStarHud`,
  `ColoredStar`, `useCalcWallet` (coin wallet), `useVoucherCatalog`/`useCalcVouchers`. Shared
  across admin/vouchers/today/math/english, so it is NOT part of calc.
- **`@rosie/ui`** — shared presentational controls. Calc currently uses `SelectControl` for the
  temporary strategy picker on the practice home page.
- npm: `react`, `next`, `@supabase/supabase-js`.

Calc must never depend on another subject-module package, and `core`/`rewards` must never
depend on calc.

Web uses `@rosie/calc/utils/spirit-questions` to replay existing expressions and generate
daily challenges. Web's `challenge-calc.ts` uses stored strategy blocks and mixed operations,
includes replayable previous questions and sends candidates to the shared challenge selector.
Equivalent commutative facts share an identity. `ChallengeStage` replays the current visible expression and uses `CalcQuestionStage`
with the active strategy's auto-submit, vertical layout and carry assistance settings.
Inverse blanks use an equivalent expression with only the visible numbers. The activity
server grades the submitted value and confirms progression. Pet challenges never submit
a calc session, spend a voucher or issue stars.

口算日历和报告以北京时间划分自然日，一周从周四开始。出题引擎和报告统计用
`@rosie/core/calendar`，显式传入的练习日保持原值。今日场次和按日汇总缓存使用
`createTodaySessionStore`，跨日或休眠恢复后重新读取。场次与汇总按稳定顺序分页，
汇总保留历史日期，供计划日历选择。

## Layout

```
src/
├── index.ts        # public API for the app: VoucherCard, playSfx, useCalcDaily
├── pages/          # route page bodies (home, session, settings, report, mistakes)
│                   #   the app's app/calc/**/page.tsx are thin shells re-exporting these
├── components/     # calc UI (CalcAppHeader, CalcQuestionStage, NumberPad, vertical calc, …)
│                   #   + audio.ts (playSfx SFX), vertical-cell-style.ts
├── hooks/          # useCalcSettings, useCalcProblemState (applyAttempt), useCalcMistakes,
│                   #   useCalcDaily
└── utils/          # the arithmetic engine:
                    #   calc-blocks, calc-block-gens, calc-settings-normalize,
                    #   calc-mixed, calc-helpers (buildSession),
                    #   calc-finite, calc-effective-limit, calc-apply-attempt,
                    #   calc-session-policy (target vs clock, retry ceiling, star multiplier),
                    #   calc-mastery-sync (dual-store same-frame patch),
                    #   calc-problem-state-store / calc-mistakes-store,
                    #   calc-ast, calc-answer, calc-diagnose, calc-inverse,
                    #   calc-report-stats, calc-time-targets
sql/
├── calc-cognitive-metrics.sql  # ADD COLUMN consecutive_correct + mastered index
├── calc-session-timing-modes.sql  # timing_mode + bonus_sec on calc_settings
└── calc-autosubmit-on-match.sql  # ADD COLUMN auto_submit_on_match on calc_settings
```

`calc_curriculum_snapshots` was an unverified rollout prototype and was confirmed absent from the
remote migration ledger. Its local migration and client request were removed on 2026-09-01;
`calc_block_progress` is the only compact progress projection. It is read through the legacy-named
in-memory snapshot adapter so the arithmetic engine can keep using finite-index sets without a
second database writer. During the compatibility window, legacy mistake writes remain available.
`calc_sessions.question_log` is the permanent practice fact; `calc_problem_state` and block
progress are rebuildable current projections.
Production received the additive foundation, registry v1 activation, reward idempotency index,
settlement/report/details RPCs on 2026-08-31 and bounded `prepare_calc_session` on 2026-09-01.
Unified settlement has passed authenticated Preview smoke tests. Unified settlement, block progress,
server selection, and server report default on as of 2026-09-01; their environment variables are
optional emergency overrides only. Do not drop legacy tables merely because the RPCs exist—the
production observation gate still applies. The emergency compatibility path uses
`record_calc_session_reward` to save the session and its reward together. Its primary key
is the original draft UUID, so retrying a lost response cannot duplicate the reward.
Live practice and drill results pass the settled star total to `PracticePetReward`
after saving. Historical reports and pending settlements omit the feeding prompt.
The practice header passes the running star count as `sessionStars` to `PracticeCompanion`.
Its EXP badge previews base points before settlement. Every 3 stars fill one of five
segments, and every 15 stars add one point. Results show the server's daily credit.

Imports within this package are **relative** (`../utils/calc-helpers`, `./NumberPad`). Do not
introduce a path alias — Next compiles this package via `transpilePackages` and only the app's
tsconfig aliases are honored at build time.

## How it plugs into the app

- Routes stay in `apps/web/src/app/calc/` as thin shells:
  `export { default } from '@rosie/calc/pages/<name>'`. `layout.tsx` (pure dark chrome) and
  `vouchers/page.tsx` (redirect to `/vouchers`) remain in the app — they hold no calc logic.
- Calc settings UI is parent-hosted at `/setting/calc` as named strategy CRUD. Each user may keep
  multiple rows in `calc_settings`, while a partial unique index permits at most one `is_active`
  row. The active row is the default consumed by calc home/session and the Today dashboard;
  `/admin/calc` redirects to the settings route. The child route `/calc/settings` has been removed.
  Child pages read `settings.soundEnabled` for SFX but do not expose a sound toggle.
- External consumers of the public API: `today` dashboard (`useCalcDaily`) and the `/vouchers`
  page (`VoucherCard`, `playSfx`).

## Engine model

`buildSession` allocates one initial slot per enabled, valid source. In manual mode the
legacy `count` fields are integer percentage weights totalling 100. In auto mode the selected
blocks and mixed operations are weighted by performance and prerequisites. `lastCount` and
the session override are targets. Fourteen sources can expand a ten-question target to fourteen.

- `calc-coverage.ts` defines the 16 ordered v1 finite universes for early add/sub, tables
  2–9 and complements to 100. `calc-finite.ts` reads that registry. Keep signature order
  stable for existing bitmaps. Independent coverage of the same signature applies across
  overlapping tables, regardless of the latest source attribution.
- `calc-scheduling.ts` selects new / weak / maintenance / due questions within each source.
  Target percentages are 60/25/10/5 initially, 35/35/20/10 when stabilized and 10/30/30/30
  after graduation. Randomized rounding and pool availability affect individual sessions.
  Open-ended sources rank samples by missing and infrequent structure cells.
- `calc-variety.ts` ranks forward answers and multiplication/division operands across
  sources before inverse blanks. Repeated results in the last three rounds have a
  smaller penalty. Equivalent fractions share a result. Remainder facts also track
  quotient and remainder separately. Complements to 100 and deliberate reviews
  bypass this ranking. Selection and collision replacement use the same policy.
  The two no-carry multiplication blocks, 满十 division, ÷10–12 and remainder
  division rank their full pools and scale structure bonuses by available examples.
  These local pools inform question-count previews without changing the v1 registry.
- `as_reorder` (加减巧算) and `md_reorder` (乘除巧算) are independent mixed sources with
  empty `blockIds`. Add them in 口算策略 → 混合运算. Each enabled source gets the usual
  one-question floor, percentage or automatic allocation, and its own timing. Editing
  the reorder skill or range assigns a new mixed ID to separate report and review scopes.
  `calc-reorder.ts` constructs a − b + c with a < b ≤ a + c and `reorderLimit` bounding
  a + c (20, 100 by default, or 1000). For a ÷ b × c, b does not divide a but divides
  a × c. The dividend is 1–50, the divisor 2–9, the multiplier 2–9 or twice the divisor,
  and the answer 1–100. Both exclude b = c. Keep the displayed order in signatures and
  evaluate the integer product before division. Collisions search unused questions of
  the same type. Scheduling and reports share the regrouping patterns in `mixedCellKeys`.
- `calc-session-dedupe.ts` reserves actual carry-ins, matches overlapping finite pools and
  retries open-ended collisions. The default path removes exhausted slots. Auto mode may
  refill from selected sources. Manual mode never moves unused quota to a different source.
  Exact signatures are unique in the base round. Commuted add/mul facts and ordinary
  questions from the last three rounds have lower priority when alternatives exist.
- With `includeInverse`, `buildSession` selects 30% of the final single-operation integer
  questions (rounded, minimum one when eligible) before assigning vertical layouts.
  Quotas are proportional by operation, with one per operation when possible. Hidden
  sides alternate across groups before the final shuffle. Carry-ins keep their original form.
- `calc-question-replay.ts` rebuilds forward questions including fractional, decimal and
  remainder answers. Inverse mistakes preserve the hidden side in `last_answer_json`.
  Logs retain signature, reason, occurrence, and intentional-repeat flag.
- Coverage drills serve only missing formulas from one finite block, at most 20 per round.
  Breakthrough drills prioritize gaps and can add reviews. `calc-rule-coverage.ts` keeps
  24 examples of eight zero/one rules separate from the core denominators.

Session settlement atomically merges only touched finite indices. Reports combine compact history
with same-row, versioned report facets on `calc_problem_state`. Revision-matched report RPCs return
bounded formula bitmaps plus concept/rule/structure/progression aggregates; the coverage page never
loads the full problem-state, session-detail, or remediation tables. Formula timelines use cursor-paginated
`get_calc_formula_details`. Existing rows are backfilled idempotently with
`pnpm calc:progress -- rebuild-report --all` (resumable via `--after <uuid>`). When a compatible
bitmap exists, finite-block selection excludes covered indices without loading a separate
completion table; regressible fluent/mastered bits are updated by the same settlement transaction.
The in-progress session and finish fold use one `questionLog` as answer evidence; legacy pending
snapshots with `attemptsLog` are normalized on resume. Unified mode writes mistake projection only
at finish, and report facets are stored in the same problem-state upsert as mastery evidence.
Block progress accepts an `applied_revision` older than the global expected revision when that block
was untouched by intervening sessions. Business revision conflicts return HTTP 409 (`PT409`), never
SQLSTATE `40001`, which can make PostgREST retry a request indefinitely.

Large or effectively unbounded blocks use a separate, versioned **ability-structure coverage**
denominator in `calc-structure-coverage.ts`; it never pretends to enumerate every formula.
It covers operand bands, carry/borrow positions for multi-digit vertical arithmetic, factor/divisor
families, quotient/remainder structure, decimal operation/magnitude, fraction denominator/operation,
and mixed-operation root/depth. Only generator-reachable cells belong to the denominator. Run
`pnpm calc:audit -- --structures --samples 20000` after changing a generator or structure model;
every static model must report zero missing cells, zero unclassified samples, and zero unknown keys.

Adaptive progression is implemented in `calc-progression.ts`: explicit dependencies gate the next
block at 90% exposure, 85% recent independent accuracy, 75% stable-tier ratio and 60% fluent-tier
ratio. Recovery is triggered by recent accuracy below 70% or review-due ratio above 15%. The parent
setting `adaptiveExpansionEnabled` (migration `20260829160000_add_calc_adaptive_expansion.sql`)
is required before selected-scope expansion; it defaults off. `calc-features.ts` provides emergency
release switches: `NEXT_PUBLIC_CALC_COVERAGE_REPORT`, `NEXT_PUBLIC_CALC_SESSION_DEDUPE`,
`NEXT_PUBLIC_CALC_MASTERY_V2`, and `NEXT_PUBLIC_CALC_ADAPTIVE_PROGRESSION` (`0`/`false` disables).

Coverage evidence is centralized in `calc-evidence.ts`. Formula, concept, rule, structure, speed
and progression use independent first attempts. Retries cannot repair first-answer accuracy.
Repeated signatures within a session and make-up answers do not raise coverage or mastery.
`calc-mastery.ts` requires at least three correct answers among the last four independent
attempts across multiple sessions, with the latest two correct within target, for fluency.
Fluent formulas become eligible for recall the next day. Successful on-time recall establishes
mastery, with subsequent checks due after seven days. A failed or slow check starts recovery.
Finite-block progression always uses the versioned universe as its denominator rather
than mutable `problem_state.blockId` attribution. Presentation coefficients normalize system
targets only; an explicit parent-configured seconds value is final.

**Home:** `/calc` is practice-only for children. Its practice-content card can select any named
strategy for the next session without changing `is_active`. The start card owns the one-run question
count and timing controls; it passes strategy/count/timing via query parameters and starts the session
directly, bypassing the redundant prep screen. The recent sessions list lazy-loads wallet sessions
only after the accordion is opened, then reuses the session cache while mounted.
Starting from the home or embedded form applies its timing selection to an unfinished daily
round without replacing questions or progress. Reloads and settlement-only resumes keep the
saved timing. Bonus mode displays the selected extra 0–120 seconds beside the countdown.
Strategy settings, start forms and session prep share `BonusSecondsControls`. Each tap adds
or subtracts 1 or 5 seconds within 0–120 seconds. Reset clears the bonus to zero.

**Session prep (`mode=daily`):** `/calc/session` shows `SessionPrepScreen` before `buildSession`.
Settings defaults (`timingMode`, `bonusSec`) preload from the selected named strategy; user can
override them for the current session only.
Session initialization displays six loading stages and allows retry after slow or failed loads.
`calc-session-inputs.ts` loads selected finite signatures directly. Open-ended blocks and
configured `mixedOpIds` use the bounded `prepare_calc_session` RPC and a separate recall query.
Mixed-only strategies can request candidates with an empty `blockIds` list.
Full-state loading remains a compatibility fallback. Before unified settlement, read the
runtime revision and global session number, then reload the exact signatures in the answer log.
Three modes in `calc-session-policy.ts`:

| Mode      | Clock (`T_clock`)              | At 0                                                      | Star multiplier               |
| --------- | ------------------------------ | --------------------------------------------------------- | ----------------------------- |
| `relaxed` | `T_target` (hidden soft clock) | no auto-advance; elapsed time continues in the background | ×1.0                          |
| `strict`  | `T_target`                     | final wrong                                               | ×1.2                          |
| `bonus`   | `T_target + bonusSec`          | final wrong                                               | `max(1, 1.2 − 0.05×bonusSec)` |

`withinLimit` always uses `T_target` (never inflated by bonus). `maxRetryCeiling(N) = max(3, floor(N×0.15))`;
daily sessions use one shared remediation budget for carried mistakes plus same-session retries.
Carry-ins take priority and follow the selected strategy, including shared finite formulas.
Unresolved mistakes rotate by oldest update first. The global mistakes-only session draws
exclusively from unresolved items across strategies. Makeup is single-pass and never re-enqueued.

The mistakes UI projects remediation fields from `calc_problem_state`. Session init refreshes
the mistake store before selecting carry-ins. Three consecutive first-try corrections clear
an unresolved item, counting at most once per session. Clearing it does not grant mastery.
The finish fold updates proficiency from independent and recall evidence and records final
errors for both daily sessions and drills. Tables include
`calc_settings` (named strategies; zero or one active per user), `calc_problem_state`, `calc_sessions`, `calc_block_progress`,
`calc_curriculum_registry`, `calc_user_runtime`.

**Practice layout:** `CalcQuestionStage` and `calc-practice.css` size each problem and the
shared `CalcKeypad` to the available space. Wide layouts keep the question on the left,
narrow layouts put it above the keypad. Only the problem area can scroll when necessary.

**Auto-submit:** `settings.autoSubmitOnMatch` (default `true`, toggle in settings).
`shouldAutoSubmitNumberPad` in `calc-answer.ts` accepts complete decimal values with optional
trailing zeros. Integer entry keeps its existing length check. Vertical surfaces
(`VerticalCalc` / `MultiplicationVertical` / `DivisionVertical`) auto-submit when answer cells are
complete and correct. When enabled, filled rows outside immersive mode show cell feedback
without consuming a retry for a mismatch. `RemainderPad` advances to 余 when the typed 商 matches exactly,
regardless of the setting. Both values must match for automatic submission. `FractionPad`
advances on the original or reduced numerator, preserving multi-digit prefixes, and uses
`checkAnswer` for equivalent fractions. `FractionPie` uses the same check on user selection
changes only, so the initial empty chart never auto-submits.
Session passes the flag via `CalcQuestionStage`. In non-immersive relaxed rounds, correct
answers stay visible for 500 ms. Final misses wait for the child to continue. Strict,
bonus and immersive rounds retain their separate timing rules.

**Carry assistance:** `calc_settings.carry_assist_enabled` defaults to true. Each vertical
problem starts with its strategy's setting. Its local toggle never persists. `incomingCarries`
aligns marks with the receiving column. Nonzero carries and borrows take focus before the
answer in that column. A new leading digit goes straight into the answer. Marks are ungraded.
Multi-digit multiplication keeps separate optional carry marks for each partial product and the
sum. The upper carry row follows the selected partial product. Editable vertical answer cells are
at least 44 × 44 px with an 8 px corner radius. The calculation area scrolls independently of the
keypad when vertical space is limited.

**Block registry notes:** `mul:2d1d` was removed (replaced by split `mul:2d1d-nc` / `mul:2d1d-c` blocks).
`calc-block-gens` indexes small constrained pools on demand. The general three-digit
multiplication block calls `genMul3d1d(true, 1)` for any carry, while the public one-argument
call keeps consecutive carries. Mixed operations require at least two operations and exact
integer divisions. Decimal division keeps a fractional dividend to avoid remainder signatures.
`div:multi` uses two- or three-digit dividends, a two-digit quotient and no
intermediate remainder. New questions sample the least-used available quotients
within the round before structure scoring. Reviews keep their original formulas.
`genDiv2d1d` remains a two-digit helper and shares the 满十 pool.
`calc-settings-normalize` migrates legacy settings keys.

Design/plan: `docs/superpowers/specs/2026-07-09-calc-cognitive-metrics-design.md`,
`docs/superpowers/plans/2026-07-09-calc-cognitive-metrics.md`,
`docs/superpowers/specs/2026-07-09-calc-session-timing-modes-design.md` (under gitignored `docs/` locally).

## Commands

```bash
pnpm --filter @rosie/calc typecheck   # scoped — type-checks ONLY calc
pnpm --filter @rosie/calc lint
pnpm --filter @rosie/calc test        # package + apps/web/tests/calc-* regression suite
pnpm calc:progress -- registry-manifest # deterministic registry rows + SHA-256 hashes
pnpm calc:progress -- registry-sql      # draft-only idempotent seed SQL (stdout)
pnpm calc:progress -- rebuild-report --all # idempotent report-facet backfill
```

## Parent-facing FAQ

Plain-language guide (how selection / lagging / mastery / mistakes work):

- Repo: [`FAQ.md`](./FAQ.md)
- In-app: `/calc/faq`（口算首页「口算说明」入口）

`CalcStartPanel` is the controlled start form shared by `/calc` and `EmbeddedCalcStartPanel` in homework content. The adapter reads the active strategy and keeps session overrides in memory. Homework previews display the start form directly, without a collapsible item card. Every embedded Start opens the shared session in a full-width bottom drawer. In the life tree, Start first saves the task timer; pending practice is scoped by owner and task. Previews use a separate owner-scoped embedded daily session. Stashing and returning from settlement dismiss only the practice drawer.
