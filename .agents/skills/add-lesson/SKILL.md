---
name: add-lesson
description: Add or extend math lessons, question types, and their printable random worksheet variants on the Rosie platform. Reads one per-lesson source file docs/math/lessons/{lessonKey}.md (template docs/math/new-lesson-template.md) — extracting complete questions and solutions from linked PDFs or supplied images when needed — confirms problem counts and grade before entering data, and generates package files + registry entries following docs/add-new-lesson/. Must complete full registration (not just the md file) or the grade homepage card will not appear.
version: 5.8.0
trigger: /add-lesson
---

# /add-lesson — 新增讲次

用法：`/add-lesson <lessonKey>` —— 只处理该讲（如 `2-8`），读取 `docs/math/lessons/2-8.md`。
用户指定给已有讲次补题或扩展题型时，只处理指定讲次，并执行下文「专题随机卷」的同步更新。
不带参数的 `/add-lesson` —— 处理 `docs/math/lessons/` 下**全部** `.md` 文件。

> **省 token：** 单讲只读 `docs/math/lessons/{lessonKey}.md`；先读索引 `docs/add-new-lesson.md`，再按阶段读 `docs/add-new-lesson/*.md` 单个详情文件。

---

## ⚠️ 常见失误

**只写 md 不够** —— 首页卡片与讲次页均来自代码注册，必须走完「第二步」全部产出。

| 现象 | 原因 |
|------|------|
| 年级首页无卡片 | 缺 `courses-data.ts` **或** `lesson-registry.ts` 未登记 |
| `/math/ny/2/8` 404 | 缺 `lesson-module-registry.ts` 的 `'2-8'` 键或组件目录 |
| 点进去空/报错 | 缺 `g2/lesson8-data.ts` 或 Provider/组件 wrapper |
| `/admin/math` 题型筛选为空 | 缺 `sea-data.ts` 项，或 `PROBLEM_TYPES[].tag` 与题目 `tag` 不一致 |
| 计划/组卷选不到讲 | plan / quiz / MathWeeklyPractice 键不是 **lessonKey** |
| 新讲缺少随机卷或课外题，或新增问法抽不到 | 同步该讲随机卷的目录、模板、原题映射、加载器和题库按钮，见下文「专题随机卷」 |
| 综合题库缺少某个来源 | `FilterPanel` 的 `sourceBtns` 或 `lesson-source-btns.ts` 未同步该非空模块 |
| 草稿纸答题区空白 / 无竖式 | 自定义答题组件未按 [`components.md`](../../../docs/add-new-lesson/components.md) 挂 `verticalPuzzle` 或 `figureNode` + `checkAnswer` |
| 分模块无「开始练习」 | 缺 `lesson-module-registry` 注册或 `PROBLEMS` 键与 Sidebar 不一致；分模块连刷由 `SectionListPage` 自动提供，见 [`routes.md`](../../../docs/add-new-lesson/routes.md) |

**年级列表数据流：** `courses-data.ts` → `lessonKeyFromHref(href)`（依赖 registry）→ `gradeOf(lessonKey)`。**registry + courses-data 都要改。**

`docs/` 在 `.gitignore` 中 —— 本地 md **不会**驱动线上页面。

---

## 架构速览（lessonKey 统一命名）

**一个讲次、一个 ID：** `lessonKey` = `{grade}-{seq}`（如 `2-8`），用于 registry、路由、题目 ID、题海、计划、组卷、本地 md 文件名。

| 层 | 路径 / 值（以 `2-8` 为例） |
|----|---------------------------|
| lessonKey | `2-8` |
| registry | `{ lessonKey: '2-8', grade: 2, seq: 8 }` |
| href / basePath | `/math/ny/2/8` |
| 题目 ID | `2-8-L1` |
| 本地题目源 | `docs/math/lessons/2-8.md` |
| 数据文件 | `packages/math-content/src/utils/g2/lesson8-data.ts(x)` |
| 组件目录 | `packages/math-content/src/components/lesson/g2/lesson8/` |
| module-registry 键 | `'2-8'` |

**seq 规则：** 一年级 = 教材讲次号（`1-12` → seq 12）；二年级起 = 年级内从 1 递增（`2-8` → seq 8）。

`lesson-grade.ts` 的 `LESSON_GRADE` 由注册表自动生成。

**已有讲次示例（二年级第 7 讲）：**

| 层 | 值 |
|----|-----|
| lessonKey | `2-7` |
| md | `docs/math/lessons/2-7.md` |
| 数据 | `utils/g2/lesson7-data.ts` |
| 组件 | `components/lesson/g2/lesson7/` |

| Provider | `G2Lesson8Provider` / `useG2Lesson8`（与路径一致） |

---

## 仓库结构

```
packages/math-content/src/                  # 课程内容层（讲次文件都在这）
  utils/g{grade}/lesson{seq}-data.ts(x)     # 题目数据
  components/lesson/g{grade}/lesson{seq}/   # 8 个 wrapper + Figure/
packages/math/src/utils/                    # 顶层聚合器（注册讲次改这里）
  lesson-module-registry.ts · sea-data.ts · quiz-lesson-meta.ts · catalog-data.ts
packages/math-kit/src/utils/                 # 讲次基础元数据与年级卡片
  lesson-registry.ts · courses-data.ts
apps/web/src/app/math/ny/[grade]/[seq]/     # 动态路由（勿新建 ny/N/）
```

import 示例（讲次内容用 `@rosie/math-content/*`，共享原语/hooks 用 `@rosie/math-kit/*`）：

```ts
import { PROBLEMS } from '@rosie/math-content/utils/g2/lesson8-data'
import HomePage from '@rosie/math-content/components/lesson/g2/lesson8/HomePage'
import { createLessonProvider } from '@rosie/math-kit/components/shared/createLessonProvider'
```

---

## 题号与历史兼容（先于数据生成）

完整编号规则、映射表和验收样例只维护在 [`data.md#题目-id`](../../../docs/add-new-lesson/data.md#题目-id)。先整理「教材题号 → 例题/练一练归属 → 平台 ID」再生成数据，保留教材编号及跳号。例题 `L1`、其练一练 `L1-1`，拆分小题用字母（`L1a`、`L1-1a`）。结合例题分组、标题、题型和教材顺序推断练一练归属；常规“例题 → 练一练 → 下一例题”可以直接推断，不要求标题显式写出所属例题。独立练一练用 `L1-1/L1-2`，同一个练一练的拆分小题用 `L1-1a/L1-1b`；完整推断规则见 `data.md`。来源、归属或拆分层级经推断仍有冲突才询问；已在本会话确认的规则和元数据不重复询问。

新课真实 ID 直接规范命名，**不添加 `displayId`**。旧题真实 ID 已有关联，**禁止重命名**；仅对编号需纠正且依据明确的旧课堂题显式补短题号 `displayId`，已符合规范的不重复填写。旧题也使用上述分组推断规则补齐显示号，并解除此前仅因练一练未映射而占用题号的兼容阻塞。仅对重复题号、整题与拆分题重叠或跨组归属仍有冲突的旧题保留编号并登记待确认，不把可合理推断的练一练留在清单中。

## 第零步：读索引

读 `docs/add-new-lesson.md`。

---

## 第一步：读题目并确认元数据

### 题目源 A：`docs/math/lessons/{lessonKey}.md`

无则按 `docs/math/new-lesson-template.md` 创建（文件名 = lessonKey，如 `2-8.md`）。

### 题目源 B：PDF（md 链接或用户直接提供）

1. 解析 md 中的相对链接并确认文件存在；用户直接提供 PDF 时，以该文件为源。
2. 用 `pdfinfo` 确认页数，再用 `pdftotext -layout` 做初步提取。
3. **必须**用 `pdftoppm -png` 渲染所有相关页并逐页视觉核对；扫描件、手写批注、公式或图形不得只依赖文本提取。
4. 同时提取题干与题解。同一题干的多个设问只录一条 Problem，保留完整题干与题解；第一问填 finalQ/finalAns/finalUnit，其余按教材顺序填 additionalQuestions（每项同样包含这三个字段）。只有题干和条件各自独立的小题才拆条；先记录教材题号及所属例题/练一练，再按 `data.md` 的映射规则生成真实 ID，保留原题编号到 `title`。
5. PDF 编号跳号时不得擅自补题；记录“源文件编号跳号”，但保证所有实际出现的题目都录入。
6. 把核对后的逐题清单和题解回填到 `docs/math/lessons/{lessonKey}.md`，使 md 成为可审阅的文本底稿，再生成代码。
7. 录入前报告每个模块题数和总数；纯数值、图形、竖式谜分别判断是否需要 figure/custom answer widget。

中间渲染文件放 `tmp/pdfs/{lessonKey}/`；完成后不提交这些临时文件。

### 题目源 C：仅图片

1. HEIC → PNG（`sips`）
2. 抄题写入 `docs/math/lessons/{lessonKey}.md`
3. 整理教材题号、练一练归属与拆分层级的映射；共用题干的多个设问使用一个整题 ID；独立拆条的小题才使用字母，规则见 `data.md`。

**录入前整理（已有会话确认直接沿用；仅缺失或矛盾的信息询问用户）：**

1. 通读全部章节，逐题列出教材题号、例题/练一练归属、平台 ID 映射
2. **grade**；未写则 `gradeForNewLesson()`
3. **seq**（见上表规则）
4. **lessonKey** = `{grade}-{seq}`；**basePath** = `/math/ny/{grade}/{seq}`
5. 数据路径 `g{grade}/lesson{seq}-data`；组件路径 `lesson/g{grade}/lesson{seq}/`
6. 本次录入哪些模块
7. 总题数清单

有交互组件或竖式数字谜时读 [`figures.md`](../../../docs/add-new-lesson/figures.md) 与 [`components.md`](../../../docs/add-new-lesson/components.md)。

---

## 第二步：按序生成

| 顺序 | 详情 | 产出 |
|------|------|------|
| 1 | [`data.md`](../../../docs/add-new-lesson/data.md) | `g{grade}/lesson{seq}-data.ts(x)` |
| 2 | [`components.md`](../../../docs/add-new-lesson/components.md) | `lesson/g{grade}/lesson{seq}/` 共 8 个 wrapper |
| 3 | [`registration.md`](../../../docs/add-new-lesson/registration.md) | registry + module-registry + 全部入口 |
| 4 | [`figures.md`](../../../docs/add-new-lesson/figures.md) | 宫格 / 图形组件目录 |
| 5 | [`components.md`](../../../docs/add-new-lesson/components.md) | **答题区自定义组件**（竖式谜、宫格）数据 + ProblemDetail + 草稿纸 |
| 6 | 下文「专题随机卷」 | 本讲随机卷、题型变式、原题映射、综合题库入口和课外题判分 |
| — | [`routes.md`](../../../docs/add-new-lesson/routes.md) | **只读** — 连续练习已由共享层提供，新讲次无需额外代码 |

**不再执行：** `apps/web/src/app/math/ny/N/**` 静态路由。见 [`routes.md`](../../../docs/add-new-lesson/routes.md)。

### 专题随机卷（新讲和已有讲次补题都适用）

1. 新增讲次时同时接入「随机出题」。更新已有讲次时逐题对照已有主题型和变式。只换数值或情境的原题映射到已有变式；改变已知条件、所求量、计数规则或解题步骤的问法，新增可单独勾选的变式。新增主题型还要加入普通卷的覆盖目录。
2. 二年级在 `packages/math-content/src/utils/g2/worksheets/lesson{seq}.ts` 维护稳定的分组、变式 ID、中文标签、随机模板及匹配的原题 ID 后缀。从该讲真实 ID 取后缀（包括多段后缀），不用显示编号。每个模板从卷号随机源取参数，提供完整题干、答案和必要图示，多问原题给全答案。没有合适原题的变式也要提供生成模板。
3. 新讲登记到同目录 `catalog.ts` 和 `banks.ts`，在本讲的 `FilterPanel` 配置 `worksheetHref`，链接到筛选页 `/math/ny/worksheets/g2-{seq}`。用户选好组卷方式、变式和题目来源，点击「生成试卷」后才进入预览。其他年级新增讲次时，扩展同一组卷流程的年级路由、目录和题库加载器，使用该年级的真实标识。复用专题试卷预览、答案打印和保存快照。
4. 将普通卷、全变式卷、原题不足回退、本次新增变式单选、题卷/答案卷图示和旧保存卷回看列入用户手动验收。新增类型、拆分变式或修正错题时，在同一改动中维护题库数据、随机出题逻辑和映射，保留已有变式 ID 与历史试卷。
5. `/math/ny/quiz/extra` 从 `catalog.ts` 自动发现二年级讲次，固定使用系统生成题。新增或修改模板时同时核对课外题的在线作答。生成器须能在服务端运行，直接返回题干、图示和参考答案。客观题的 `answer` 含完整解析时，可另填 `gradingAnswer`，只给题目实际要求的结果，例如 `鸡 7 只，兔 14 只`。按 `extra-grading.ts` 核对数值、单位、多空标签和选择题编号。画图、拼图和开放说明题保留完整参考答案，交卷后供自评。
6. 课外题用户手动验收包括确认本讲可选、全变式卷按每个已选变式出一道生成题、暂存后重开原卷，以及交卷后核对客观题判分和开放题参考答案。接入其他年级时，课外题前端讲次列表与服务端生成入口也要按年级识别讲次，避免同序号混用。

#### 既有讲次的专项组卷

1. **先定练习步骤。** 写清题面提供什么、学生做到哪一步。鸡兔同笼可以分别练配出一组、用补充条件求鸡兔各有几只。盈亏可以分别练从题意整理两行对联、看对联列式。和差倍可以分别练画线段图、看整理好的关系列式。画图或整理条件的专项保留必要的已知条件，设问停在画图或整理这一步。
2. **先列覆盖清单，再随机。** 对照本讲题库与随机卷目录，列出专项覆盖的大类、具体变式和隐含条件、单位换算、调整前后等容易遗漏的情况。要求全覆盖时，每卷都按清单逐项出题，随机只决定每种题的数值、情境或兼容搭配。共用题干的小问各自只用公共条件和本小问的条件，求数题要有唯一且符合题意的答案。
3. **接入现有组卷流程。** 在本讲 `lesson{seq}.ts` 的 `practices` 登记 `LessonPractice`，从覆盖清单得出题量并用卷号随机源生成。复用本讲的 `worksheetHref`、预览、保存、打印和「换一套」，用稳定的 `mode` 还原专项。共用题干的小问连续排列，各题使用同一 `sharedStem`。组卷选项旁的问号说明适合练哪一步、涵盖哪些题型，并给一个实际例子。
4. **手动验收专项。** 核对每份卷和换卷后的题型清单、旧保存卷回看、共享题干与 `1-1` 小问编号、题卷和答案。接入课外题时同步核对专项入口和判分。画图、分组、画对联供自评，客观列式题将最终结果写入 `gradingAnswer`，在 `answer` 中保留算式与解析。

### 连续练习（无需每讲实现）

注册 `lesson-module-registry` 后自动具备：

- **课前测 / 课堂 / 课后 / 练习册 / 附加题** — `SectionListPage` 顶栏「开始练习」+ 卡片点击进入，范围仅限本模块
- **综合题库** — 各讲 `FilterPanel`（`createFilterPanel`）筛选后「开始练习」
- **错题本** — `LessonMistakesPage`「一键练习」

统一走 `PracticeQueueProvider` + `MathPracticePortal`。**禁止**在新讲次接入 `ProblemPracticeSession`。详见 [`routes.md`](../../../docs/add-new-lesson/routes.md)。

### 组件模板

复制**同年级上一讲**目录，改 `BASE` / `lessonKey` / 色系 / Provider 名。生成新题前清除骨架中的旧题内容、旧真实 ID 和旧 `displayId`；兼容字段不得复制到新课。

**含答题区自定义组件时：** `ProblemDetail` 必须跟题型对齐（宫格 → 模板 A `1-47`；竖式谜 → 模板 B `2-7`）。草稿纸由 `ScratchPadCustomAnswerWidget` 自动接入，**勿**在讲次目录里再写草稿专用答题 UI。见 [`components.md`](../../../docs/add-new-lesson/components.md)。

### 仅部分模块时

`PROBLEMS`、HomePage `MODULES`、Sidebar、FilterPanel 与 `lesson-source-btns` 必须同步：每个**非空**模块都要有入口和来源按钮，每个空模块都不要展示。

`FilterPanel` 内传给 `createFilterPanel` 的 `sourceBtns` 与 `packages/math-kit/src/utils/lesson-source-btns.ts` 中该 `lessonKey` 的配置必须使用相同的模块键和标签；否则讲次页或跨讲次/后台筛选会缺少来源。

### 年级页卡片（强制登记）

`/math/ny/{grade}` 的课程卡片**只读取** `packages/math-kit/src/utils/courses-data.ts` 中的
`RAW_COURSES`，不会从 registry、SEA 或题目数据自动生成。每新增讲次必须添加一条卡片，至少包含：

```ts
const course = {
  href: '/math/ny/2/8',
  title: '…',
  description: '…',
  icon: '…',
  lectureNum: '第 8 讲',
  tags: ['…', '…', '…'],
  variant: 'amber',
}
```

完成后核对 `COURSES.some((course) => course.href === basePath)` 为 `true`；这是注册完成的必检项。

### 禁止事项

- **新课程禁止** legacy 题目 ID（`56-L1`、`52-L1`）—— 使用 `{lessonKey}-{完整后缀}`；旧真实 ID 保留不动
- **禁止** href `/math/ny/56` 或 `/math/ny/g2/8`
- **禁止** registry / module / SEA / plan / quiz 使用 legacyId 或 `lessonNN` 根目录
- **禁止** md 文件名用全局编号（`57.md`）—— 必须用 `2-8.md`
- **禁止** `SEA_LESSONS.id` 非 lessonKey；查讲次用 `findSeaLesson(lessonKey)`
- **禁止** `PROBLEM_TYPES` 与题目 `tag` 不一致

---

写入题库前，将本次提取结果与本讲已有题逐题对照，忽略排版空白，核对教材归属、题干条件、图表与设问。相同原题只保留一条，已有设问不重复追加，遗漏设问补入原记录并保留原 ID；仅题型相似或数字、条件不同的题分别保留。

## 第三步：交付与用户手动验收

所有 build / test / lint / typecheck、环境验证、启动服务、依赖安装、审计脚本和浏览器验证均由用户手动触发；代理不得自动执行。完成代码和完整注册后给出精简状态及待确认项，不以未运行的检查声称通过。

编号完成条件：教材编号和跳号一致、练一练归属明确、同讲次真实 ID 与有效显示编号分别唯一、完整多段后缀不截断、新课程无 `displayId`。旧题待确认项按 `data.md` 登记，保留旧编号，并明确其尚未完成教材核对。

以下命令仅供用户手动选择执行：

```bash
pnpm --filter @rosie/math typecheck
pnpm build
```

- `/math/ny/{grade}/{seq}` 全流程
- `/math/ny/{grade}`：新讲次课程卡片出现，标题、讲次号和题目数量正确
- `/admin/math` 题型/来源筛选
- 讲次综合题库：逐个确认每个非空模块均在「来源筛选」中出现，单选后题数等于该模块题数
- 分模块 **开始练习**、综合题库 **开始练习**、错题 **一键练习**（顶栏进度 + 答对自动下一题）
- 可选：`/admin/math-lesson-id-audit` 源码脏数据为 0
- **有 custom-widget 题：** 详情页作答 + 草稿纸浮层答题区与「加入画布」（见 `components.md`）

---

## 用户提供的补充信息

$ARGUMENTS
