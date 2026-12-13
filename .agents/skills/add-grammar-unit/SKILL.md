---
name: add-grammar-unit
description: Add or re-extract Cambridge grammar units in Rosie, including PDF extraction, JSON review, Baidu page images and Supabase grammar_units. 用于添加、批量提取或重新录入剑桥英语语法单元。
version: 1.5.0
trigger: /add-grammar-unit
---

# /add-grammar-unit — 新增/重提取语法单元

用法：`/add-grammar-unit <unit>`（如 `12`）或 `/add-grammar-unit <a>-<b>`（如 `2-10`）。
指定书：`/add-grammar-unit --book intermediate <unit>`（默认 `essential`）。

架构速记：内容是带 `type` 判别的 jsonb 数据块，渲染层是 type → 组件注册表（未知块型降级
`unsupported` 不崩溃）。数据在 `grammar_units`（复合 PK `(book, unit_number)`，RLS 只读，
写入走 service-role），进度在 `grammar_mastery`（复合 PK `(user_id, book, unit_number)`）。
前端信息架构：`/english/grammar`（书籍列表 + 全局检索，结果按书分区）→
`/english/grammar/{book}`（书内单元列表）→ `/english/grammar/{book}/{unit}`（单元页）。
原文图存于共享百度网盘 `/airosie/project/grammar-pages/`。按[项目文件存储](../../../docs/project-file-storage.md)保留相对对象键，普通单元用 `{book}/unit{NNN}/page-{NNNN}.png`，文件名使用 PDF 页码。
`grammar_units.page_images` 的 `page` 为印刷页码，`path` 只存相对键。完整结构为 `[{page, path, type, crop?}]`（`crop` 为内容区域
归一化 0-1000 坐标 `{x1,y1,x2,y2}`，新提取的页才有，旧数据无此字段）。前端三 tab：讲解/练习/原文，
页码角标 `p.N` 可点击弹出原文图片预览。
书尾延展位 116-169：附录（appendix-1~7）/补充练习（supp-01~35，仅练习无 lesson）/学习指导
（guide-p272~283）；锚点列 `units`/`supp_entries`/`study_guide_units`（migration 0028）记录
书尾内容与正文单元的关联；`search_text` 列（migration 0029）是讲解块展平的检索文本
（口径与 ai-sync-db 的 grammarBlockLines 一致，不含练习题/答案），供首页 `/english/grammar`
（书籍列表页）全局检索使用：前端懒加载全量 search_text 后纯客户端匹配（普通模式只搜
标题/分类元数据，高级模式搜全文并展示命中摘要高亮；检索跨所有书执行，结果按书分区，
仅未锁定单元参与，结果上限 30 条）。

## 前置条件

- [提取脚本](../../../scripts/extract-grammar-unit.mjs)使用 `apps/web/.env.local`。图文提取需要 `AI_EMBED_API_KEY` 和 `AI_EMBED_BASE_URL`。`--no-upload` 跳过网盘与数据库写入，仍可能向已配置的视觉模型发送教材页。
- 入库需要 `NEXT_PUBLIC_SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY` 和 `/admin/sync` 中有效的共享网盘授权。服务端凭据不得写入交付物。仅要求提取时停在本地审核稿。
- 安装依赖、环境检查、启动服务、构建、测试、类型检查和页面验收均由用户手动触发。提取和入库保留脚本内置的页码校验与上传校验。
- `pdftoppm` 可用（brew poppler）
- PDF 按书放置：`docs/english/剑桥初级英语语法.pdf` / `剑桥中级英语语法.pdf` / `剑桥高级英语语法.pdf`
- migration `0025_add_grammar_book_dimension` + `0026_add_grammar_page_images` 已应用；
  `0028`（锚点列）/`0029`（search_text）未应用不阻断——CLI 会逐列降级重试，但建议应用

## 工作流（每个单元）

复制此清单跟踪进度：

```
- [ ] Step 1: 核对页码映射
- [ ] Step 2: 提取（先 --no-upload）
- [ ] Step 3: 质量审核（对照原书页图）
- [ ] Step 4: 入库（--upload-only，含图片上传 + 数据 upsert）
- [ ] Step 5: 用户手动验收页面
- [ ] Step 6: 后置同步（AI 知识库 / 锚点）
```

**Step 1: 核对页码映射**

page-map 按书分文件：essential → `scripts/grammar-page-map.json`；其他书 →
`scripts/grammar-page-map-{book}.json`。查对应文件是否有该单元条目（格式
`{ "<unit>": { "pdf": [..], "book": [..] } }`）。
**必须确保 page-map 中有该单元的条目**（pdf 页码 + 书内印刷页码）。essential 缺失时
CLI 会用临时公式兜底并打 WARN；**非 essential 缺 page-map 直接报错**（临时公式是
essential 专用规律，禁止对新书兜底）。新书 page-map 用
`node scripts/grammar-page-map-gen.mjs --book <id> [--offset N] --range A-B` 生成
（未传 --offset 时跳过公式交叉验证，需人工核对）。
新增单元前，用 `pdftoppm` 渲染对应 PDF 页并肉眼确认角落印刷页码，补进 page-map。
已知规律（Essential Grammar in Use）：`book_page = pdf_page - 7`（8 个采样点验证恒定），
但仍需逐单元写入 page-map 以确保校验机制生效。

**Step 2: 提取**

```bash
node scripts/extract-grammar-unit.mjs --unit <N> --no-upload [--book <id>]
```

产物落在 `output/grammar-units/<book>/unitNNN/`：`page-NNNN.json`（原始提取）、
`lesson.json` / `exercise.json` / `unit.json`（组装结果，unit.json 是入库载荷）。
批量：`--range A-B`（顺序执行，逐单元失败不阻断后续）。

**书尾内容**用 `--backmatter <key>`：单 key（`appendix-1` / `supp-01` / `guide-p272`）、
逗号列表或同前缀区间（`appendix-1-7`、`supp-1-35`），产物目录为 `appendix-N` / `supp-NN` /
`guide-pNNN`。注意 key 必须零填充（`supp-01` 而非 `supp-1`，区间语法除外）；
补充练习依赖 `_keys/supp-index.json` 练习表，缺失时先跑 `--backmatter supp-index`。

**页码自动校验**：组装时 CLI 自动执行三层校验：
1. LLM 提取的 `bookPage` 与 page-map 期望值比对（一致→通过）
2. 检测 LLM 把 PDF 页码误当印刷页码的常见错误（`⚠` 警告，自动用 page-map 纠正）
3. 跨页连续性检查：两页书内页码应为 N, N+1（不连续→`❌` 错误，需检查 page-map）

校验输出 `✓ unit N: 页码校验通过` 即可继续；出现 `❌` 必须停下来核对。

**Step 3: 质量审核（关键，别跳过）**

打开 `output/grammar-units/<book>/unitNNN/unit.json`，对照 `output/grammar-pages/page-NNNN.png` 逐项核对：

| 检查项 | 标准 |
|--------|------|
| unitNumber / title | 与请求一致；CLI 的 WARN 必须查清 |
| sections 数量 | 与原书 A/B/C 小节一致 |
| 例句 bold 数组 | 加粗词都在句中能找到（找不到则不高亮，需修） |
| 练习 answer | 每题答案非空才可判分；开放题留空 `""`（展示不判分） |
| 填空 prompt | 空格统一为 6 个下划线 `______`，空格数与 answer 可拆分数量匹配 |
| bookPage | **必须与书内印刷页码一致**（非 PDF 页码），page-map 有值时自动覆盖 LLM 输出 |
| page_images | 每页有对应条目，`page` 为书内页码，`type` 为 lesson/exercise；`crop` 如有应包住全部教学内容不切边（缺失仅 `⚠`，不阻断） |
| unsupported 块 | 出现即说明模型输出了未注册块型，见下方「框架扩展」 |

质量不行 → 人工修 `page-NNNN.json` 后重跑 `--unit N --no-upload` 重新组装，
或 `--unit N --no-upload --force` 整体重提取。

**Step 4: 入库**

```bash
node scripts/extract-grammar-unit.mjs --unit <N> --upload-only [--book <id>]
```

执行前按 `book` 和 `unit_number` 对照目标记录，保留管理员后续编辑。`output/grammar-pages/` 的 PNG 缓存仅按 PDF 页码命名。切换书籍时逐页确认图片来自目标书，避免用同页码的其他教材覆盖原图。

1. `--upload-only` 读取已审核的 `unit.json`，按 `page_images[].path` 通过 `putProjectObject` 覆盖并校验网盘文件。缺失的本地 PNG 可能只产生警告，先补齐所需原图再上传。授权失效时在「同步管理」续期后从受影响单元恢复。
2. 图片处理后，脚本向 `grammar_units` 插入记录，遇到唯一键冲突时按书及单元号更新。`scripts/grammar-search-text.mjs` 自动生成 `search_text`。图片上传和数据库写入分别记录结果，缺图或部分失败不得标为已完整入库。

保留审核后的本地产物以便续作。未经要求不提交或发布教材原件。

**Step 5: 用户手动验收页面**

`/english/grammar/<book>/<N>`：讲解/练习/原文三 tab 渲染、`p.N` 页码角标可点击弹出原文预览、
判题（填空答对变绿）、全部答对后 `grammar_mastery` 写入且书内列表出 ⭐已掌握。
旧 URL `/english/grammar/<N>` 自动重定向到 essential。再回 `/english/grammar` 首页用该单元
标题关键字切到**高级检索**验证能命中且摘要高亮正常（结果按书分区展示）。
登录态必须（无 guest 模式）。

**Step 6: 后置同步**

1. 任务包含 AI 知识库同步且单元有 lesson 时，用 `node scripts/ai-sync-db.mjs --tables=grammar_units` 同步讲解。该操作按表执行，依赖 `AI_EMBED_*` 与已运行的 Rosie 服务。服务不可用时标明待同步，不自行启动。
2. 旧记录缺失 `search_text` 时，按当前 `buildGrammarSearchText` 生成检索内容。需要数据迁移时遵循[仓库迁移指南](../../../supabase/README.md#forward-migrations)，只处理目标行。
3. 书尾内容调整时，核对正文单元的 `supp_entries`、`study_guide_units` 和补充练习的 `units`。保留现有有效关联，仅按原书依据修订受影响的锚点。

## ⚠️ 常见失误

| 现象 | 原因 / 处理 |
|------|-------------|
| `❌ 页码校验失败` | page-map 的 book 值错误——渲染 PDF 页肉眼核对角落印刷页码后修正 |
| `⚠ LLM 把 PDF 页码误当书内页码` | 常见现象，CLI 已自动用 page-map 纠正，无需人工干预 |
| `❌ 书内页码不连续` | page-map 的 book 值跳跃——检查是否有空白页/章节分隔页 |
| 页面显示「暂未支持的内容块（spelling_rule）」 | Prompt 允许 `spelling_rule` 但渲染层尚未注册——先走「框架扩展」再批量提取 |
| 练习无法判分 | `answer` 为空被判为开放题；核对原书答案页补齐 |
| 多空答案匹配不上 | `answer` 多空须用 `, ` 或 `. ` 分隔且段数 = 空格数 |
| `unitNumber 不一致` WARN | 页码映射错位（渲染到了别的单元）——修 page-map 重提取 |
| 提取结果明显缺内容 | 模型截断（max_tokens 上限）→ `--force` 重提取，仍失败则考虑单页拆两次提问 |
| 重提取已入库单元 | 先生成审核稿，合并线上编辑后再按授权入库，保留原行 |
| 入库报 `23502 title NOT NULL` | PostgREST merge-duplicates 冲突检测失效——CLI 已用 POST→409→PATCH 规避，若自行写脚本勿用 `resolution=merge-duplicates` upsert，改用 PATCH |
| `--backmatter supp-1` 报 key 不存在 | key 须零填充为 `supp-01`（区间语法 `supp-1-35` 除外）|
| 新单元在 AI 助手里搜不到 | 漏跑 Step 6 的知识库同步（`ai-sync-db.mjs --tables=grammar_units`）|
| 新单元在首页高级检索搜不到 | 行是经旧路径入库的没有 search_text → 跑回填脚本；或 migration 0029 未应用（前端提示「索引尚未生成」）|
| 首页高级检索一直显示「索引尚未生成」 | migration 0029 未应用或回填未执行；已应用已回填仍为空则检查 RLS/列权限 |

## 框架扩展（新块型 / 新题型）

提取产出未知块型时不要硬塞进现有类型，按四步流程走：
1. `packages/english/src/grammar/types.ts`：union 加成员 + `normalizeBlocks`/`normalizeExercises` 加分支；
2. `LessonView.tsx` 的 `BlockView`（或 `ExerciseView`）加渲染分支；
3. `scripts/extract-grammar-unit.mjs` 的 `EXTRACTION_PROMPT` 同步块型说明；
4. 将 `pnpm --filter @rosie/english typecheck` 和单元端到端验证列为用户手动验收项。

## 新增一本书

`book` 维度已全链路就绪（migration 0025 建列；`GRAMMAR_BOOKS` 注册表三本书；CLI `BOOKS`
按书配 PDF 路径；前端 `/english/grammar/{book}` 路由、书籍列表页、TOC 降级分区均已就绪）。
新增书剩余步骤：
1. PDF 放入 `docs/english/`（文件名与 CLI `BOOKS` 的 pdfPath 对齐）；
2. `node scripts/grammar-page-map-gen.mjs --book <id> [--offset N] --range ...` 生成
   `scripts/grammar-page-map-<id>.json`（非 essential 缺此文件时提取直接报错）；
3. （可选）在 `grammar-toc.ts` 的 `GRAMMAR_TOC_SECTIONS_BY_BOOK` 补原书目录；无数据时
   前端自动降级为每 10 单元一组的通用分区；
4. （可选）在 CLI `BACKMATTER_BY_BOOK` 补书尾注册表（附录/补充练习/学习指导）；
5. 批量 `/add-grammar-unit --book <id>`（或 `--range`）提取入库。
动手前先写设计文档过 review（阶段实施双关卡）。
