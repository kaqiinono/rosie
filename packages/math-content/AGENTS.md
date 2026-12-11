# @rosie/math-content

The **lesson content layer** of the math module (~46k LOC), extracted from `@rosie/math`
(Phase 2 of `docs/math/math-package-split-design.md`). It holds every lesson's UI and its
problem-bank data — and nothing else.

## What's inside

- `components/lesson/{g1,g2}/lesson{seq}/**` — per-lesson UI: `HomePage`, `ProblemList`,
  `ProblemDetail`, `{Grade}Lesson{N}Provider`, `AppHeader`, `Sidebar`, `BottomNav`, `FilterPanel`
  wiring, etc. (27 lessons: g1 × 20, g2 × 7).
- `utils/{g1,g2}/lesson{seq}-data.(ts|tsx)` — the `ProblemSet` banks (`PROBLEMS`, `PROBLEM_TYPES`,
  `TAG_STYLE`).

## Why it's its own package — the collision zone

Every lesson exports the **same names** (`HomePage` / `ProblemList` / `ProblemDetail` / `PROBLEMS`),
so a barrel is impossible. This is the ONE layer that must keep the deep-subpath machinery:

- package `exports` `"./*": "./src/*"` (extensionless).
- `apps/web/tsconfig.json` `paths`: `"@rosie/math-content/*": ["../../packages/math-content/src/*"]`.
- `packages/math/tsconfig.json` `paths`: `"@rosie/math-content/*": ["../math-content/src/*"]` (the top
  aggregators import content) and this package's own self-alias.
- `transpilePackages` + a `@source` line in `globals.css` (Tailwind).

Consumed via deep subpaths, e.g. `@rosie/math-content/components/lesson/g1/lesson35/ProblemDetail`,
`@rosie/math-content/utils/g1/lesson35-data`.

## Dependencies

`@rosie/core`, **`@rosie/math-kit`** (all shared primitives, hooks, ScratchPad) and `@rosie/ui` (`StickerCard`, Radix controls via `@rosie/ui/themes` — lesson pages must not hand-roll cards or native controls). **Never imports
`@rosie/math`** — the top layer's aggregators (`sea-data`, `lesson-module-registry`) import content,
so content must not import back (enforced by `scripts/check-package-cycles.mjs`). DAG:
`math → math-content → math-kit → {core,ui,rewards,calc}`.

## Adding a lesson

按教材或作业文档录题时，默认录入文档中出现的所有题目类别。即使请求只提到「课后巩固」，同一文档里的附加题等也要按原分类一并录入，并同步各模块入口和来源筛选。只有用户明确要求「只录某类」或排除某类时才缩小范围。

Lesson files now live here (not in `@rosie/math`). After creating them, register the lesson in the
TOP package's aggregators: `packages/math/src/utils/lesson-module-registry.ts` and `sea-data.ts`.
See `docs/add-new-lesson/` + the `add-lesson` skill (both must reflect this two-package flow).

纳约各年级逐讲随机卷的目录、参数模板和原题映射在 `utils/g2/worksheets/`，按 `g{年级}-{讲次}` 区分。新增讲次需要登记目录与原题加载器并配置综合题库的 `worksheetHref`。每次新增题型、拆分变式或修正题目，要同步修改该讲随机模板、原题归属和答案。普通卷每个主题型一道，全变式卷每个已选变式一道。

第 4 讲的「画线段图专项」和「看关系列式」沿用同一题型目录，各覆盖七类 30 种变式。画图题保留已知条件，列式题给整理好的关系和对应算式答案，并增加共用倍数关系的和、差、单边数量小问。

第 10 讲通过「随机出题」覆盖经典鸡兔 24 型及扩展变式。「经典 24 型」为原来的每种题型各出一道，换卷沿用这套题型。普通卷按主题型抽题，全变式卷为每个勾选的变式各出一道。旧版 24 型卷继续通过原链接和试卷列表查看、打印。

第 10 讲的「分组练习」按头数、腿数各出 9 题。每类包含相等，以及差、倍、倍多几、倍少几的鸡兔两个方向。题面只给关系和画一组的要求，沿用专题试卷打印与保存。

第 10 讲的「补充条件专项」固定覆盖 32 种补充条件。可共用分组条件的小问连续排列，每个小问独立求原来的鸡兔只数。共享题干随试卷快照保存，换卷重选分组条件和数值。

第 12 讲的「画对联专项」覆盖五种标准盈亏关系和题库的转化类型，答案为统一单位、统一对象后的两行分配方案。「看对联列式」用共享的第一行与各小问的第二行配对，覆盖五种盈亏关系下求对象数、求总量及两者都求，并练习结果换算和推算第三种方案。

## Question numbering

Follow `docs/add-new-lesson/data.md#题目-id`: preserve textbook numbers and gaps, example1 practice is L1-1/L1-2, split items use letters (L1a/L1-1a). New lessons use canonical real IDs without displayId. Existing IDs and array order must not change; only confirmed legacy classroom corrections receive an explicit short displayId. Infer practice parentage from example grouping, titles, problem types and textbook order; a regular example/practice sequence is sufficient without an explicit parent label. Separate independent practices (-1/-2) from subquestions of one practice (-1a/-1b), and distinguish globally corresponding practice numbers from local ordinals. Only conflicting or cross-group-ambiguous cases stay unchanged in `scripts/math-problem-numbering-review.json`; avoid display collisions with unresolved old questions.

Reusable read-only CLI: `node scripts/audit-math-problem-numbers.mjs` (optional `--lesson`, `--json`, `--strict`), including factory/map-generated questions. This command, all project checks and browser verification are user-manual only. See the numbering guide for manual acceptance.

二年级第16讲的课堂及附加题在 `utils/g2/lesson16-sources.ts`，课后巩固 20 题按乘除法放在同目录的 `lesson16-homework-multiply.ts` 和 `lesson16-homework-divide.ts`。竖式由 `lesson16-arithmetic.ts` 生成，各行问号是独立的待填数字，具名符号代表同一个数字。修改原题时同步维护 `worksheets/lesson16.ts` 的原题映射和变式参数。单解模板须由题面确定所求答案，要求找全解的题目须提供每组完整竖式。题面、打印题解和课外题判分共用同一份竖式数据。
