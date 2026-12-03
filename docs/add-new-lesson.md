# 新增讲次操作指引（索引）

> 适用场景：新增一个数学讲次，录入题目并注册到平台。
>
> **讲次 ID：** 全程只用 **lessonKey**（`{grade}-{seq}`，如 `2-8`）— registry、组件路径、数据路径和可选底稿名均由此派生。
>
> **路由：** 动态页 `apps/web/src/app/math/ny/[grade]/[seq]/`，勿建 `ny/N/` 静态目录。

---

## 路径对照（一表通）

以 **lessonKey `2-8`**（二年级第 8 讲）为例：

| 用途 | 路径 |
|------|------|
| 题目源 | 指定 PDF、图片，或可选底稿 `docs/math/lessons/2-8.md` |
| 数据 | `packages/math-content/src/utils/g2/lesson8-data.ts(x)` |
| 组件 | `packages/math-content/src/components/lesson/g2/lesson8/` |
| registry | `{ lessonKey: '2-8', grade: 2, seq: 8 }` |
| 年级页卡片 | `packages/math-kit/src/utils/courses-data.ts` 的 `RAW_COURSES` |
| href | `/math/ny/2/8` |
| 题目 ID | `2-8-L1` |

**规则：** `g{grade}/lesson{seq}` — 其中 `seq` 来自 registry（一年级=教材号，二年级起=年级内序号）。

---

## 概览

每新增一个讲次需要：

- **新建** registry 一行 + 年级页卡片 + module-registry 模块 + 数据 + 8 个组件 wrapper
- **修改** courses-data、sea-data、plan、quiz、source-btns（**键 = lessonKey**）
- **不必**新建 App Router 路由 shell

导航：`LessonAppHeader` / `LessonSidebar` / `LessonBottomNav`，wrapper 里设 canonical `basePath`。见 [`navigation.md`](add-new-lesson/navigation.md)。

**专题随机卷：** 新增讲次或补充题型时，同步更新变式目录、随机模板、原题映射及综合题库入口。流程见 [add-lesson 技能](../.agents/skills/add-lesson/SKILL.md#专题随机卷新讲和已有讲次补题都适用)。

**连续练习：** 注册后各学习模块「开始练习」、综合题库筛选练习、错题「一键练习」由共享 `PracticeQueue` 自动提供，**无需每讲额外代码**。见 [`practice-queue.md`](add-new-lesson/practice-queue.md)。

---

## ⚠️ 铁律

1. 新课 ID：`{lessonKey}-{完整后缀}`，先映射教材题号与练一练归属，禁止 legacy 前缀、裸 ID 和 displayId。旧真实 ID 禁止重命名；完整规则见 [data.md](add-new-lesson/data.md#题目-id)。
2. href / basePath：`/math/ny/{grade}/{seq}`。
3. 可选 Markdown 底稿的文件名与 lessonKey 一致，例如 `2-8.md`。
4. 组件在 `lesson/g{grade}/lesson{seq}/`，不是根目录 `lesson57/`。
5. 构建及渲染均由用户手动验收，代理不自动运行检查或浏览器验证。
6. **答题区自定义组件**（竖式谜、宫格）必须走 `custom-answer-widget.md` 统一逻辑；禁止题面 `<pre>` 竖式、禁止 per-lesson 草稿答题 UI。

---

## 读取题目

直接读取指定的 PDF 或图片，有旧底稿时可按需参考 `docs/math/lessons/{lessonKey}.md`。记录源文件、页码或图序、原题号和 Rosie 题目 ID。有图时按 [配图指引](add-new-lesson/figures.md) 逐题裁切并接入。

---

## 按需阅读

| 步骤 | 文件 |
|------|------|
| 数据 | [`data.md`](add-new-lesson/data.md) |
| 组件 | [`components.md`](add-new-lesson/components.md) |
| 导航 | [`navigation.md`](add-new-lesson/navigation.md) |
| 注册 | [`registration.md`](add-new-lesson/registration.md) |
| 路由 | [`routes.md`](add-new-lesson/routes.md) |
| 图形 | [`figures.md`](add-new-lesson/figures.md) |
| **答题区自定义组件** | [`custom-answer-widget.md`](add-new-lesson/custom-answer-widget.md) |
| **连续练习** | [`practice-queue.md`](add-new-lesson/practice-queue.md) — 只读，新讲次无需实现 |

---

## 文件清单

```
[ ] 原始题源及逐题对应关系已核对，有配图时所需资源已接入
[ ] utils/g{grade}/lesson{seq}-data.ts(x)
[ ] components/lesson/g{grade}/lesson{seq}/*   (8 wrappers)
[ ] lesson-registry.ts
[ ] packages/math-kit/src/utils/courses-data.ts — `RAW_COURSES` 新增卡片
[ ] lesson-module-registry.ts                  — 键 = lessonKey
[ ] courses-data.ts
[ ] sea-data.ts                                — id = lessonKey
[ ] lesson-source-btns.ts
[ ] plan/page.tsx、MathWeeklyPractice.tsx
[ ] quiz/page.tsx、quiz/[id]/*、print/*
```

---

## 用户手动验证

代理完成文件和全部注册后停止，不自动执行 build/test/lint/typecheck、环境验证、审计脚本、依赖安装、启动服务或浏览器验证。以下仅供用户手动执行；编号样例和旧记录验收见 [data.md](add-new-lesson/data.md#手动验收样例与历史保护)。

```bash
pnpm --filter @rosie/math typecheck
pnpm build
```

访问 `/math/ny/{grade}/{seq}`；可选 `/admin/math-lesson-id-audit`。

**连续练习：** 各模块页（pretest / lesson / homework 等）顶栏「开始练习」、综合题库「开始练习」、错题「一键练习」；顶栏显示进度，答对自动下一题。详见 [`practice-queue.md`](add-new-lesson/practice-queue.md)。
