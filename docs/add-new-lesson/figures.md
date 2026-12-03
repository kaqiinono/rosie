# 图表 / 交互题 / 配图

讲次含题面图、题解图、宫格组件或竖式数字谜时阅读。

> **竖式数字谜、答题区自定义组件的完整约定**（数据字段、ProblemDetail、草稿纸）见 **[`custom-answer-widget.md`](custom-answer-widget.md)**。本文档侧重宫格目录与配图。

---

## 数据文件

- 含 JSX 时数据文件改为 `lessonN-data.tsx`
- 在文件顶部 import 图形组件

---

## 目录

在 `packages/math-content/src/components/lesson/g{grade}/lesson{seq}/` 下建子目录，如 `gong/`、`Figure/`。

---

## 方格 / 数独类（custom-widget · 模板 A）

复制 `packages/math-content/src/components/lesson/g1/lesson47/gong/` 整目录，**重命名**子目录与 CSS 类前缀。

数据层用 `create-gong-problem.tsx` 生成 `figureNode` + `checkAnswer`。

`ProblemDetail` 用 [`components.md`](components.md) 模板 A（`1-47`）。

宫格组件须支持 `injectFigureGridCallbacks` 注入的 `onSubmit` / `onStateChange` / `initialState`。

---

## 竖式数字谜（custom-widget · 模板 B）

**不要**建独立 Figure 目录；用 `verticalPuzzle` + `makeVerticalPuzzleChecker`。

`ProblemDetail` 用 [`components.md`](components.md) 模板 B（`2-7`）。

详见 [`custom-answer-widget.md`](custom-answer-widget.md)。

---

## 从原文件裁切题面图和题解图

1. 将相关 PDF 页渲染成清晰的图像，或使用用户直接提供的图片。每道题先对应源文件、页码或图序、原题号与 Rosie 题目 ID，再按题裁切。跨页题按原顺序拼接，保留每个小问与对应图的关系。
2. **题面图**保留解题所需的完整图形、标号、尺寸、方向、坐标、图例和印刷题面。裁掉姓名、无关题目、页边信息和答案批注。若笔迹遮住原图或清理后可能改变题意，暂停该讲次并向用户确认。
3. **题解图**保留对应本题的图解、计算步骤和必要标注。对照题意和文字题解检查结论。解答过程不清楚、图文矛盾或图中内容无法归属时，带页码和题号请用户确认。
4. 裁完逐题检查边界、细线、符号与小问对应。仅正式接入的裁图进入代码仓库，原文件和整页渲染留在本地。

### 接入图片

| 用途 | 接入方式 |
| --- | --- |
| 静态题面图 | 使用 `figureNode` 引用裁图并填写描述图意的替代文本。需要图形才能解题时标记 `requiresFigure`。 |
| 静态题解图 | 将 `analysisImg` 指向裁出的解答图，按现有题解组件展示。 |
| 交互图形 | 复用项目对应的 `figureNode`、`checkAnswer` 或 `verticalPuzzle`，并保留答题和草稿功能。 |
| 已有媒体绑定 | 先查本题已发布的绑定，再决定是否需要补充静态资源。按现有共享组件处理题面与题解。 |

静态资源优先沿用该讲的现有目录与命名。新讲可参照[二年级第 15 讲](../../packages/math-content/src/utils/g2/lesson15-data.ts)，例如 `apps/web/public/img/math/lesson2-15/L3.png` 和 `L3-solution.png`。文件名使用真实题目 ID 的完整后缀，包括 `L1-1` 这样的多段编号。

题面配图可走「加入画布」，答题区组件走 `ScratchPadCustomAnswerWidget`。

### 配图验收

- 必需的题面图有实际静态文件、组件或已发布的媒体绑定。题面与题解的映射均与真实题目 ID 一致。
- 核对题目详情和草稿纸中使用的图。适用于组卷的原题，核对题卷、答案卷和保存后的回看。
- 在逐题清单记录源页、裁图用途、资源路径与待确认项，便于复核。

---

## CSS

模块专属样式放在包内 `.css` 并在组件 import；Tailwind 工具类仍由 `globals.css` `@source` 扫描 `packages/math`。
