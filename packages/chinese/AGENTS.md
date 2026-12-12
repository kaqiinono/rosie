# @rosie/chinese

The Chinese module — **生字** (recognize + write tracks) + **古诗** — extracted as a standalone
workspace package.

**Scope rule for agents:** change Chinese behavior in this package only. Reach into `@rosie/core` /
`@rosie/ui` / `@rosie/rewards` for shared primitives. Do not import other subject modules.

## What's inside

- **Chars (`components/chars/`)** — flash cards, pinyin quiz, **hanzi-writer 笔顺书写** (`CharWriter`).
- **Page chrome (`components/ChinesePageLayout.tsx`)** — shared responsive page shell and heading
  specification for book home / 今日 / 生字 / 阅读 / 古诗 / 积累 pages. Use a width variant instead
  of introducing one-off page gutters or heading sizes.
- **Poems (`components/poems/`)** — poem list + fill-in-blank recite flow.
- **`ChineseContext`** — aggregates `useCharMastery`, `useChineseCharData`, `useChineseWeeklyPlan` (legacy).
- **Roadmap plans (`hooks/useChineseRoadmapPlan.ts`, `components/plans/`)** — parent-managed study plans; `/today` prefers active plan over mastery roadmap.
- **`utils/g1b/` · `utils/g2a/` · `utils/g2b/`** — per-book textbook TS (一下 / 二上 / 二下). 生字/组词数据（`chars.ts`/`phrases.ts`）是 **备份**，用于生成 SQL upsert（运行时字表读 Supabase）；单元/课文/古诗/日积月累/类型（`units.ts`/`lesson-passages.ts`/`poems.ts`/`accumulation.ts`/`types.ts`/`stats.json`）在**运行时**通过 barrel 消费。
- **看拼写字词库（`pinyin-write-words.ts`）** — 运行时静态数据（不入 DB），由 `scripts/generate-*` 从教材答案页生成，勿手改。外部词语表（如老师提供的）放独立文件（如 `g2a/pinyin-write-words-teacher.ts`）并标 `source: 'teacher'`，在 `chinese-book-content.ts` 用 `mergePinyinWriteWords` 合并（同词以带标记条目覆盖，保证文档内全部词可按来源筛选且不重复出题）；筛选链：生字库页「老师词语」开关 → `?teacher=1` → 练习/打印/词语卡 `teacherOnly`（快照 scopeKey 含 `|tw=1` 隔离）。
- **`utils/chinese-helpers.ts`** — `charKey`, lesson char lookups, shuffle; re-exports `getWeekStart`.

## 视觉约定（软糖贴纸）

- 身份色 = **橙**：主按钮 / 强调用 `orange`（Radix `color="orange"`、实心 `bg-orange-600` 白字、浅底 `bg-orange-50/100`）；页面大面板只用 `bg-white` 或橙浅底，不自创奶油色。
- 卡片 / 面板 / 列表项 / 链接卡一律 `StickerCard`（链接卡 `asChild interactive`）；不要在调用处手写「圆角 + border + shadow-sticker」组合。
- 语义色固定映射：会认 = sky、会写 = rose、完成 / 正确 = emerald、复习 / 古诗 = violet、词语 / 日积月累 = teal（mint 卡）、错误 / 错题 = rose（danger 卡）、语文主色 = orange。新场景沿用此映射，不要新增第六种配色。
- 文字用令牌 `text-text-primary / secondary / muted`，不用 `text-slate-*`、不用 `/40` 这类透明度灰字；区块小标题不用 `uppercase`。
- 田字格线、认读 / 会写高亮等私有写法集中在 `chinese.css`（`cn-*`），颜色引用 `--kid-line` / `--kid-edge` / 暖色变量；田字格渐变格线保留 `visual-ok` 注释。
- 打印页（`cn-print-*`）是纸张样式，不套用屏幕卡片规范。

## Data model (DB-first)

### 单元专项练习

日常路线图和专项计划共用每个账号唯一的启用位置。启用任一计划会在同一事务中暂停先前启用的计划；从列表手动练习不会切换启用状态。首页「今日计划」和语文「今日」跟随当前启用计划。专项计划直达按保存的教材、单元、课次、题型及顺序续练；同范围有未提交题时优先恢复该题。计划卡片的专项进度沿用练习页去重后的题库与本轮提交计数，日常进度显示路线图已通关关数和总关数。

「创建专项练习计划」保存当前教材、单元、可选的课次、题型和练习顺序。「计划中心 → 语文计划」可直接创建日常路线图或另选范围创建专项计划。专项计划存于用户自己的 `chinese_special_plans`，打开时预选已保存的范围，沿用专项练习的题库、去重记录与批改流程。旧计划沿用整单元范围。归档只隐藏计划。

每册的 `/chinese/[bookSlug]/special` 支持分别多选、全选或取消全选单元和题型。「指定课次」从已选单元中多选课文或语文园地。作答页显示题目所属的单元和课次，语文园地显示园地名称。在「练习内容」下方选择练习顺序。默认按课练习，每课按页面的题型顺序练习。按题型练习时，每个题型覆盖所选单元和课次后再换题型。两种顺序均遵循教材课次且共用去重记录。题目快照保存所选单元、可选的课次、题型和顺序，继续练习和预取下一题沿用该范围。旧记录缺少课次筛选时使用整单元，缺少顺序时按课练习。标题旁的进度按当前范围统计，分子是本轮已提交的题数，分母是去重后的题目总数。重新开始一轮只重置所选范围。

服务端从本册课次、会写字和词语表生成题目。二下使用教材附录的 240 个词，专项、打印和词语卡共用。古诗和积累素材在 `src/special/recitation.ts` 标记可挖的词句，结合前册和截至该单元的会写字筛选，公开题例只标在对应空位。服务端按原文和具体位置预留空位，跨设备、单元和题型组合去重，耗尽后由用户显式开始新一轮。

书写时多格共用一个大田字格。笔顺题复用 `CharWriter`；自由默写通过 `recognizeInk.ts` 在设备上用笔画轨迹匹配汉字，保留原始作答笔迹用于复核。字形模板和许可证位于 `apps/web/public/chinese-handwriting/`。更新模板时运行 `python3 packages/chinese/scripts/generate-handwriting-templates.py`。自动判分采用保守的距离和候选差距阈值，识别不确定时允许孩子前进并提交待批。

`/api/chinese/special` 按登录用户读写题目快照、笔迹和逐格结果。写入与批改带并发保护；家长用当前账号 PIN 批改待定字格。迁移 `20261210035622_chinese_special_practice` 已应用至 `rosie-tokyo`。数据库将预留函数、书写记录和历史视图限制给服务端。

会写字专项每题默认独立写。看拼音写字和会写字专项必须先核对目标字的课内读音。课内词只采用音节数量正确且目标字标音一致的例子。已有标音发生冲突时，冲突词不再经由无标音组词进入题库。缺少合适例句时，看拼音写字跳过该题，会写字保留已核对的单字读音。整词标音按教材语境和权威辞典核对，多音字和轻声按词处理。答案的 `writingAids` 按字格累计已展示的范字轮廓、笔顺演示和自动笔画提示，切换模式或重写保留记录。批改与结果页共用书写方式标签，旧记录缺少该字段时显示「书写方式未记录」。

会写词直接显示拼音和作答格。五类专项在开始或继续书写时只读预取下一题，不写历史、不占题。点击「写好了」即展示答案和笔迹。保存时按当前账号、本轮范围和顺序确认下一题，数据库在同一事务内保存笔迹、预留并统计进度。预取命中时直接使用本机已有题面，预取失败或题目被其他设备取用时按原顺序补取。「自动切题」默认开启，按当前账号保存在本机浏览器。开启时，答案显示满 3 秒且保存成功后自动切题。关闭时停留在对照卡，点击「下一题」复用已确认的结果。返回专项首页时刷新最近练习，打开历史结果时停留在该题。

五类专项共用一张对照卡，同尺寸田字格并排显示范字和原笔迹。词语、古诗及积累题可逐字切换。有原笔迹时可叠加范字查看笔画位置，切换字格或打开叠加时暂停自动切题，完成对照后点「下一题」。

Runtime reads Supabase (like English `word_entries`):

| Table                              | Role                                                                              |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| `chinese_char_entries`             | 一字一档：拼音、部首、笔画数、组词（`phrases[]`）— 笔顺由 hanzi-writer 客户端加载 |
| `chinese_lessons`                  | 课文元数据 + `recall_phrases[]`（读一读记一记整句）                               |
| `chinese_lesson_chars`             | 课 ↔ 字编排：认读/会写、顺序、课内拼音                                            |
| `chinese_char_mastery`             | 用户掌握度（认读/会写分轨）                                                       |
| `chinese_weekly_plans`             | 用户周计划（legacy；`/today` 不再走此路径）                                       |
| `chinese_roadmap_plans`            | 路线图学习计划：教材、起始/当前课、每批 K 关、题型子集、状态、已完成课            |
| `chinese_roadmap_plan_lesson_runs` | 计划内每关练习记录（正确率、`by_type`、是否完成）                                 |

**Setup (Supabase SQL editor, in order):**

1. `docs/sql/chinese-char-mastery.sql`
2. `docs/sql/chinese-weekly-plans.sql`
3. `docs/sql/chinese-char-entries.sql`
4. `docs/sql/chinese-g1b/` — 按 README 顺序灌库，完成后跑 `99-verify.sql` 校验
5. 若库内仍有旧前缀 `g1-下::`，执行 `docs/sql/chinese-migrate-char-key-g1b.sql`（增量，不删数据）
6. `docs/sql/chinese-drop-stroke-order.sql` — 删除 `stroke_order` 列以减小字表体积（可选，与新版 app 配套）
7. `docs/sql/chinese-wrong-items.sql` — 错题本（可选，未建则错题不落库）
8. `docs/sql/chinese-char-entries-admin-rls.sql` — 字词维护页写权限（`/admin/chinese`）
9. `packages/chinese/sql/chinese-roadmap-plans.sql` — 路线图计划表 + 练习记录表 + RLS（`/admin/plans/chinese`、 `/today` 语文入口）

Regenerate upsert after editing TS backup:

```bash
pnpm --filter @rosie/chinese generate-sql
```

课文原文（单元页展示）：三册 `lesson-passages.ts` 统一由 `python3 packages/chinese/scripts/extract-lesson-passages.py` 生成；一下数据源为 `curated_passages_data.py`，二上/二下为 `curated_g2_passages.py`（含现行教材逐页校验修订）。生成结果必须通过 `pnpm --filter @rosie/chinese verify-data` 的课文覆盖率、分段和文本卫生检查。

Requires `hanzi-writer-data` (devDependency) for stroke order.

## Mastery model

- Table `chinese_char_mastery`: composite key `(user_id, char_key, track)` where `track` is
  `recognize` | `write`.
- Spaced repetition via `@rosie/core` `masteryUtils` (`advanceStage` / `regressStage`).

## Weekly plan (legacy)

- Table `chinese_weekly_plans`; defaults: Thursday week start, 4 new recognize / 3 new write per day.
- Days generated from `chinese_lessons.sort_order` via `lessonGroups` from `useChineseCharData`.
- **Legacy** — `/today` opens the enabled Chinese plan or uses the roadmap fallback (`useChineseRoadmapProgress`).

## Roadmap plans

Parent creates/manages plans in admin; child executes from `/today` or `/chinese`.

- **Hooks:** `useChineseRoadmapPlan` (CRUD, pause/activate, lesson runs, pointer advance) + `useChineseRoadmapProgress` (mastery roadmap fallback). Session stores: `chinese_roadmap_plans`, `chinese_roadmap_plan_runs`.
- **One active Chinese plan per user** across roadmap and special plans. The activation RPC switches both tables atomically, and both tables claim the same account key in `private.chinese_active_plan_claims`. Book (`book_slug`) is locked after create; the editor may change title, `lessons_per_batch` (K), `quiz_types`, and `current_lesson_key`.
- **Quiz types (plan-level subset of 5):** `recognize`, `stroke`, `phrase`, `passage`, `pinyin-write`. Practice URL: `/chinese/chars/practice?lessons=…&types=…&planId=…` via `buildChinesePlanPracticeHref`.
- **Batching:** K lessons per batch from `current_lesson_key`; no calendar dates. After a session, `advanceAfterSession` appends runs and moves the pointer.
- **Garden / 园地:** when a lesson has poems or accumulation content, those phases are always required (`isLessonCompleteForPlan`) even if not in `quiz_types`; pointer cannot advance until done.
- **Status:** `active` | `paused` | `completed` | `archived`. With no enabled Chinese plan, `/today` uses the roadmap completion or mastery fallback.

### Manual QA checklist

1. Run `packages/chinese/sql/chinese-roadmap-plans.sql` in Supabase SQL editor.
2. `/admin/plans` → 语文计划 → create a g1b plan with a subset of quiz types; activate it.
3. Enable a saved special plan and verify the roadmap pauses. Enable the roadmap again and verify the special plan pauses. Confirm direct practice and progress for both cards.
4. Edit plan: book is not editable; change K, quiz types, and current lesson — save succeeds.
5. `/today` → 语文 card opens practice with `planId` + selected types in the URL.
6. Finish a normal (non-garden) lesson → a run row appears in plan editor; plan pointer advances.
7. On a garden (园地) lesson → poems/accumulation phases appear; pointer does not advance until those are completed.
8. Pause the plan → `/today` falls back to mastery roadmap (no plan-driven practice link).

## Dependencies

- **`@rosie/core`** — Supabase, auth, `masteryUtils`, `getWeekStart`, shared mastery types.
- **`@rosie/ui`** / **`@rosie/rewards`** — shared chrome and gamification.
- npm: `react`, `next`, `clsx`, `@supabase/supabase-js`.

Chinese must never depend on another subject-module package.

## Public API

Single barrel (`src/index.ts`). Components exported as named barrel exports
(`export { default as CharFlashCard }`).

Imports **within** this package are **relative**. No path alias.

## App integration

Routes live in `apps/web/src/app/chinese/**` (parent creates thin shells).
`/chinese` 读取当前登录账号在本机浏览器主动选择的教材，直接进入该册首页。没有有效记录时显示选册页，`/chinese?choose=1` 可主动打开选册页。教材卡片和导航栏切换教材时保存选择；今日任务和旧练习路由继续使用独立的当前教材状态。
Admin字词维护：`/admin/chinese` → `apps/web/src/components/admin/chinese/`.
Admin路线图计划：`/admin/plans/chinese`（列表）、`/admin/plans/chinese/new`（创建）、`/admin/plans/chinese/[planId]`（编辑/记录）→ thin shells in `apps/web/src/app/admin/plans/chinese/`; UI from `@rosie/chinese` (`ChineseRoadmapPlanManage`, `ChineseRoadmapPlanEditor`).
园地识字加油站测验：`/chinese/garden`（从日积月累页入口）。
Add `@source` for `packages/chinese/src` in `apps/web/src/app/globals.css` when wiring routes.

## Commands

```bash
pnpm --filter @rosie/chinese typecheck
pnpm --filter @rosie/chinese lint
pnpm --filter @rosie/chinese audit-card-phrases
pnpm --filter @rosie/chinese enrich-card-phrases -- --apply
pnpm --filter @rosie/chinese verify-data
pnpm --filter @rosie/chinese generate-sql
```

Task-entry content blocks are generated by the web adapter from these existing book/data sources: passages, DB recognition characters and in-lesson pinyin, lesson words/recall phrases, poems and accumulation (including garden poems). Scoped poem details also support `/chinese/{bookSlug}/poems/{id}`. No automatic audio binding is inferred from matching titles; row resources may be maintained manually.

`WordFlashCard` 作为无持久化的词语卡从 barrel 导出。`CharWriter.characterData` 可注入本地笔顺数据（strokes/medians/radStrokes）；省略时保持原加载方式。作业内容 demo 使用此属性，不修改正式书写记录逻辑。

个人朗读录音上传至百度网盘 `/airosie/project/record/chinese-reading-recordings`。读回放链接前由服务端核对录音记录所属用户。
