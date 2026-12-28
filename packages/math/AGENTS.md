# @rosie/math

Practice queues advance 500 ms after a correct interactive answer. Keep manual navigation
for wrong answers, paper review and solution walkthroughs.

The **top layer** of the math module (aggregators + entry cards + plan/quiz/海域 sea engine +
catalog + the public API). The module was split into three packages
(see `docs/math/math-package-split-design.md`):

- **`@rosie/math`** (this package, ~15k LOC) — `index.ts` public surface, entry cards, the
  cross-lesson aggregators (`lesson-module-registry`, `sea-data`, `courses-data`, `catalog-data`,
  `quiz-*`), the practice-queue Provider + `dynamic-lesson`, weekly-plan/quiz components, `admin/`.
- **`@rosie/math-content`** (~46k LOC) — lesson UI + `ProblemSet` data banks (the collision zone).
- **`@rosie/math-kit`** (~17k LOC) — lesson-agnostic foundation: shared primitives, hooks, ScratchPad.

**Scope rule for agents:** changing a specific lesson → `@rosie/math-content`; a shared primitive or
hook → `@rosie/math-kit`; aggregators / cards / plan-quiz-sea engine → here. Each has its own AGENTS.md.
DAG: `math → math-content → math-kit → {core,ui,rewards,calc}` (acyclic, enforced by
`scripts/check-package-cycles.mjs`). You should not need to read other subject modules except `@rosie/calc`
(math-kit reuses its vertical-digit pad).

The practice queue renders each registered module's actual `ProblemDetail` inside its `Provider`.
`@rosie/math-kit`'s `ProblemWorkspaceRuntimeProvider` adapts correct/wrong/不会/paper-draft outcomes
to queue progress. Do not build a second generic question body in the practice layer.

## 数学奖励

题海和收藏沿用单题计奖，保存成功后用 `math:attempt:<attemptId>` 领取 1 个太阳。
队列的沉浸式草稿也用 `onSolve` 返回的已保存作答编号领奖。答题与草稿共用一个 `MathCompanion`，按回执显示玄武本轮经验。队列只累计本轮已确认到账的数量，结束页展示 `PracticePetReward`，续练不根据历史答对数补发。
组卷在 `math_quiz_papers` 交卷更新成功后用 `math:paper:<paperId>` 统一结算，每道正确题
1 个太阳，全对额外加答对数的 20%（四舍五入）。试卷题目不再单独计奖。

## Dependencies (the only things math imports from outside)

- **`@rosie/core`** — Supabase client, `useAuth`/`AuthProvider`, shared types (incl. `Problem`,
  `ProblemSet`, `MathWeeklyPlan`, mastery types), constants (`todayStr`, `STORAGE_KEYS`,
  message pools), shared utils (`masteryUtils`, `getWeekStart`), confetti. (~238 imports)
- **`@rosie/ui`** — shared presentational primitives. (~7 imports)
- **`@rosie/rewards`** — the shared gamification subsystem (stars HUD, `ColoredStar`, wallet).
  (~5 imports)
- npm: `react`, `react-dom`, `next`, `clsx`.

Math must never depend on another subject-module package, and `core`/`ui`/`rewards` must
never depend on math.

## Drafts / scratch（练习记录驱动）

**草稿一定通过对应的练习记录（`math_practice_attempts`）查找。** 需要按题目查时：先用
`problemId`（+ 时间/对错/`paper_id` 等）定位**正确的那一条 attempt**，再读该 attempt 的
`objects`（空则回退 `draft_id`）。UI 打开草稿必须带 `attemptId`，禁止用「该题任意一次有画布
的练习」顶替当前练习。详见 `.cursor/rules/math-draft-via-attempt.mdc` 与
`docs/superpowers/specs/2026-08-04-math-practice-attempt-draft-design.md`。

## 数学计划

今日计划沉浸模式由 `MathPracticePortal` 提供进度和导航，题卡与画布由 `@rosie/math-kit` 的
`ScratchPadSession` 提供。书本按钮通过 `closeRef` 保存并退出画板。「不会做」提交成功后只在当前题
临时打开 `PracticeProblemBody` 的题解，继续练习时沿用原来的沉浸偏好。

`/setting/plans/math` 按计划 UUID 管理常规计划和随机计划。同一账号可在同一天执行多个计划。旧日期链接和离线包通过迁移保留的 `legacy_start` 定位原计划。在线和离线作答均按计划、日期和题目分配记录进度。

随机计划保存筛选后的题池和分批结果，启用时开始出题。讲次轮换每批选指定数量的不同讲次，每讲一题模式覆盖每个还有题的讲次。两者都在每讲内按星级递增，同星级随机。轮换可跨轮补足数量。同一批未完成时只结转余题，整批完成后隔天出下一批，最后一批完成即结束。切换启用的计划会保留原计划进度。分批逻辑在 `math-kit/utils/math-random-plan`，激活、跨日续做和作答由数据库按账号与计划加锁。

## 专题随机卷

综合组卷页 `/math/ny/quiz` 的「专题随机卷」按保存时间倒序展示当前账号的试卷。预览页保存题干、题序、题型和答案到 `math_topic_worksheets`。账号、专题和卷号共同标识一份卷，重复保存沿用首次快照。列表只读取摘要，打开原卷时再读取快照。逐讲随机卷还冻结变式、来源、图示和换卷选项。历史鸡兔卷沿用原有格式和链接。

「课外题」入口 `/math/ny/quiz/extra` 使用逐讲随机模板，支持多讲次和单一组卷方式。Web API 保存题面、图示和判分规则快照，按账号和修订版本暂存或交卷。可判分题计入自动得分，其余题交卷后显示参考答案供自评。打印试卷按讲次分页。现有随机卷和课外题共用生成逻辑。

新生成的乘除法数字谜在共享竖式面板逐格作答，交卷前可暂存。服务端保留完整解，按原卷的空格顺序和各行数字判分。只求指定字母或数值时，竖式只读，按题目所问判分。旧卷沿用保存时的图示和作答字段。

逐讲卷与课外题用年级和讲次标识来源，旧课外题快照中缺少年级时沿用二年级。标有 `selfAssessment` 的画图或开放题可在线查看参考解法，不进入自动判分和离线数字题包。

## Layout

```
src/
├── index.ts        # public API: top-level entry cards (CourseCard, MathDailyCard,
│                   #   MathSeaCard, MathQuizCard, MathCatalogCard). NOT a full barrel —
│                   #   see "Imports" below.
├── components/     # all math UI:
│   ├── lesson/     #   g{grade}/lesson{seq}/ — HomePage, ProblemList, Provider, …
│   ├── shared/     #   createLessonProvider, LessonAppHeader, dynamic-lesson, …
│   ├── catalog/    #   CatalogTree + treeLayout (course map)
│   └── *Card.tsx   #   top-level entry cards (the public surface)
├── hooks/          # useMathPracticeStats, useMathWrong, useMathQuiz, useMathRotatingReview,
│                   #   useMathWeeklyLessonReview, useMathWeeklyPlan, useProblemMastery
└── utils/          # g1/lesson{seq}-data, g2/lesson{seq}-data (ProblemSet banks);
                    #   lesson-registry (lessonKey + grade + seq), lesson-module-registry,
                    #   sea-data, courses-data, catalog-data, math-helpers
```

## Imports — deep subpaths, NOT a barrel

Every lesson exports the same names (`HomePage`/`ProblemList`/`ProblemDetail`/`PROBLEMS`),
so a single barrel would collide. The app and this package import math via **deep subpaths**
that map 1:1 onto the source tree:

- `@rosie/math/components/lesson/g2/lesson7/HomePage`
- `@rosie/math/utils/g2/lesson7-data`
- `@rosie/math/hooks/useMathWeeklyPlan`

Resolution setup (deep subpaths with mixed `.ts`/`.tsx` need all three):

- package `exports` `"./*": "./src/*"` (extensionless) — webpack/`next build` appends the
  extension via `resolve.extensions`.
- `apps/web/tsconfig.json` `paths`: `"@rosie/math/*": ["../../packages/math/src/*"]` — so the
  app's `tsc` resolves the deep subpaths (TS does not append extensions to bare exports
  wildcards).
- `packages/math/tsconfig.json` `paths`: `"@rosie/math/*": ["./src/*"]` — so the package's own
  scoped `tsc` resolves its **self-referential** imports (a package can't resolve its own name
  via node_modules).

Imports within this package use the **same** `@rosie/math/...` deep-subpath form
(self-reference), except a few co-located relative imports (`./treeLayout`,
`./createLessonProvider`, `./lessonNN-data` inside `sea-data.ts`). `index.ts` only re-exports
the entry cards.

## How it plugs into the app

- **Routes stay in `apps/web/src/app/math/**`** (unlike calc). The 223 `page.tsx`+ 18`layout.tsx`are thin wrappers that import math components/data/hooks via`@rosie/math/\*`
  deep subpaths. They were NOT moved into the package.
- External consumers of the public surface: the `today` dashboard
  (`@rosie/math/hooks/useMathWeeklyPlan`).

## Commands

```bash
pnpm --filter @rosie/math typecheck   # scoped — type-checks ONLY math
pnpm --filter @rosie/math lint
```

Business question labels use `@rosie/math-kit/utils/problem-display-id`; displayId is only a legacy classroom compatibility override. Stored references, routes, lookups and ordering continue using real IDs. Practice progress and paper sequence numbers retain their meaning. See `docs/add-new-lesson/data.md#题目-id` for numbering and user-manual acceptance.
