---
name: add-lesson
description: Use when adding or extending a Rosie math lesson, importing questions and illustrations from a PDF or images, or updating related printable worksheet variants.
version: 5.10.0
trigger: /add-lesson
---

# /add-lesson — 新增讲次

用 `/add-lesson <lessonKey>` 或自然语言指定讲次，可直接附上 PDF、题面或题解图片，也可指定本地文件。资料能唯一确定讲次时，可直接根据资料录入。给已有讲次补题时，只处理指定资料涉及的讲次，并同步「专题随机卷」。

`docs/math/lessons/{lessonKey}.md` 是可选的本地底稿。可按需读取对应旧稿。未指定材料且无法确定讲次时，先询问用户。先读 `docs/add-new-lesson.md`，再按需读各阶段指引。

---

## ⚠️ 常见失误

**新增讲次要完整注册。** 首页卡片与讲次页使用「第二步」的代码和注册项。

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

通用录题指引已受 Git 跟踪。`docs/math/lessons/` 内新建的逐讲底稿默认被 Git 忽略，可在本地用于查证旧题。

---

## 架构速览（lessonKey 统一命名）

**一个讲次、一个 ID：** `lessonKey` = `{grade}-{seq}`（如 `2-8`），用于 registry、路由、题目 ID、题海、计划、组卷和可选的底稿文件名。

| 层 | 路径 / 值（以 `2-8` 为例） |
|----|---------------------------|
| lessonKey | `2-8` |
| registry | `{ lessonKey: '2-8', grade: 2, seq: 8 }` |
| href / basePath | `/math/ny/2/8` |
| 题目 ID | `2-8-L1` |
| 题目源 | 指定的 PDF、图片，或可选底稿 `docs/math/lessons/2-8.md` |
| 数据文件 | `packages/math-content/src/utils/g2/lesson8-data.ts(x)` |
| 组件目录 | `packages/math-content/src/components/lesson/g2/lesson8/` |
| module-registry 键 | `'2-8'` |

**seq 规则：** 一年级 = 教材讲次号（`1-12` → seq 12）；二年级起 = 年级内从 1 递增（`2-8` → seq 8）。

`lesson-grade.ts` 的 `LESSON_GRADE` 由注册表自动生成。

**已有讲次示例（二年级第 7 讲）：**

| 层 | 值 |
|----|-----|
| lessonKey | `2-7` |
| 可选底稿 | `docs/math/lessons/2-7.md` |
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

### 题目来源

- **PDF**：直接读取指定文件，或解析可选底稿中明确引用的文件。用 `pdfinfo` 确认页数，`pdftotext -layout` 初步提取。用 `pdftoppm -png` 渲染所有相关页并逐页视觉核对。扫描、手写批注、公式和图形须对照原页。
- **图片**：按原始顺序读取。HEIC 可用 `sips` 转 PNG。标清来源文件和图序，区分题面、题解与旁注。
- **Markdown**：有既有底稿或用户提供文稿时可按指定讲次读取。PDF 和图片可以直接作为题源，逐讲 Markdown 按需保留。

### 逐题整理和裁图

1. 根据资料确定年级、讲次、课题和模块，按 `data.md` 整理原题号、例题或练一练归属及 Rosie 题目 ID。课前测逐题按知识点和主要解法匹配对应讲次。同一份课前测可以分属多讲，保留原测验名称和题号供追溯。记录源文件与页码或图序。保留教材跳号，按实际出现的题目清点各模块和总数。
2. 逐题提取完整题干、题解、答案和单位。共用题干的多个设问只录一条 Problem，第一问填写 `finalQ`、`finalAns`、`finalUnit`，其余按原顺序放入 `additionalQuestions`。数值题可按第一问和后续小问的顺序填写 `Problem.answerLabels`，仅供今日计划沉浸练习显示短标签，保留各问完整的 `finalQ`。题干和条件各自独立的小题按数据指引拆条。
3. 逐题与题库和其他来源版本对照，按下文判断缺题、缺题解或无需改动。有配图时，按 [配图规范](../../../docs/add-new-lesson/figures.md#从原文件裁切题面图和题解图) 裁切、核对并接入所需图片。竖式谜和交互题还应查阅 [组件指引](../../../docs/add-new-lesson/components.md)。
4. 讲次、题号、题意、答案或配图无法从资料唯一判定时，暂停对应讲次的录入，提供源文件、页码、题号和具体问题，等用户决定。

### 同题多版本与题解补充

适用于所有题目来源，包括课前测、课堂例题和练一练、课后巩固、练习册及附加题。

1. 按题干、条件、数值、原图和设问确认是否为同一道题。逐题对照空白版、各次课堂批注版及 Rosie 当前内容。教师可能只批注了前几题，后续版再补几题，同一文件里也可能一部分有解答、一部分留白。以每道题现有的题解覆盖情况决定是否补充。
2. 已有同题时保留原题 ID、模块和顺序，沿用已核实的干净题面。新资料补齐缺失的解题步骤、小问或图解，或提供更清楚的解法时，先核对题意和答案，再补到原题。题解图只裁本题与相应小问的图解和步骤。
3. 新版留白、仅写了已有答案、批注与已有解析重复，或现有题解更完整清晰时，保留现有内容。题解与题意或答案冲突，以及图解归属不明确时，保留已有内容并记录待确认。
4. 逐题清单记录原题 ID、所对照的来源与页码、补充或保留题解的理由，以及实际补充的文字解析或题解图。

中间渲染文件可放 `tmp/pdfs/{lessonKey}/`。新发布的静态题面图和题解图走[百度网盘讲次目录](../../../docs/add-new-lesson/figures.md#百度网盘讲次目录)，按原题 ID 和用途绑定。先读回确认文件和绑定，再决定是否清理本地静态副本。原件、整页渲染和临时文件留在本地。

---

## 第二步：按序生成

| 顺序 | 详情 | 产出 |
|------|------|------|
| 1 | [`data.md`](../../../docs/add-new-lesson/data.md) | `g{grade}/lesson{seq}-data.ts(x)` |
| 2 | [`components.md`](../../../docs/add-new-lesson/components.md) | `lesson/g{grade}/lesson{seq}/` 共 8 个 wrapper |
| 3 | [`registration.md`](../../../docs/add-new-lesson/registration.md) | registry + module-registry + 全部入口 |
| 4 | [`figures.md`](../../../docs/add-new-lesson/figures.md) | 题面图、题解图与图形组件 |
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

数值练习复用 `NumericAnswerPanel`，图表和试卷的独立数字空格用 `NumberPadField`，可编辑竖式沿用自带键盘。草稿保留字符串和未输完的小数，多空用 `|` 分隔，全部填成完整数字后才判题。

今日计划通过 `ScratchPadSession` 的 `planPractice` 复用原题和画布。乘除法竖式谜需要列出全部解时，按[数学组件指南](../../../packages/math-kit/AGENTS.md)设置 `requiredSolutionCount` 与 `solutionFills`，各组解互不重复、顺序不限。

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

核对 `COURSES` 中的 `href` 与讲次 `basePath` 一致。年级页的 [LessonSticker](../../../packages/math/src/components/LessonSticker.tsx) 按讲次 ID 选贴纸，没有专属贴纸时显示 `course.icon`。需要专属图案时再补映射。

### 禁止事项

- **新课程禁止** legacy 题目 ID（`56-L1`、`52-L1`）—— 使用 `{lessonKey}-{完整后缀}`；旧真实 ID 保留不动
- **禁止** href `/math/ny/56` 或 `/math/ny/g2/8`
- **禁止** registry / module / SEA / plan / quiz 使用 legacyId 或 `lessonNN` 根目录
- 保存可选底稿时，文件名使用 `{lessonKey}.md`，例如 `2-8.md`。
- **禁止** `SEA_LESSONS.id` 非 lessonKey；查讲次用 `findSeaLesson(lessonKey)`
- **禁止** `PROBLEM_TYPES` 与题目 `tag` 不一致

---

写入题库前，将本次提取结果与本讲已有题逐题对照，忽略排版空白，核对教材归属、题干条件、图表与设问。相同原题只保留一条，已有设问不重复追加，遗漏设问补入原记录并保留原 ID；仅题型相似或数字、条件不同的题分别保留。

## 第三步：交付与用户手动验收

所有 build / test / lint / typecheck、环境验证、启动服务、依赖安装、审计脚本和浏览器验证均由用户手动触发；代理不得自动执行。完成代码和完整注册后给出精简状态及待确认项，不以未运行的检查声称通过。

交付时提供供用户复核的逐题清单，含源文件、页码或图序、原题号、Rosie 题目 ID、裁图结果和待确认项。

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
- **有配图的题：** 核对题面、题解、草稿纸和适用的题卷或答案卷，按 [配图验收](../../../docs/add-new-lesson/figures.md#配图验收) 逐项确认。
- **有 custom-widget 题：** 详情页作答 + 草稿纸浮层答题区与「加入画布」（见 `components.md`）
- 今日计划沉浸练习中核对各问标签、单位和顺序，收起再展开题卡应保留答案和笔迹。「不会做」提交成功后只在当前题打开题解。

---

## 用户提供的补充信息

$ARGUMENTS
