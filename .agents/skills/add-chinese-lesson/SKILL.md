---
name: add-chinese-lesson
description: 按最新版统编语文教材新增或修订 Rosie 课次、生字读音、组词、听写词、课文、古诗、积累和单元总结依据。适用于语文教材录入、勘误及 /add-chinese-lesson。
version: 1.3.0
trigger: /add-chinese-lesson
---

# /add-chinese-lesson — 新增/更新语文课次

用法：
- `/add-chinese-lesson <lessonKey>` — 只处理一课，如 `u2-l3`
- `/add-chinese-lesson <book-slug>` — 处理整册，如 `g2a`（二年级上册）
- 不带参数 — 按用户在 `$ARGUMENTS` 里给的课次/年级处理

生字档、课次认写字和课次回顾词从 Supabase 读取，仓内数据用于生成定向迁移。课文、看拼音写词（含老师词表）、古诗和积累直接随应用发布。见 `packages/chinese/AGENTS.md`。

新增、导入、修订或筛选前，先通过人民教育出版社或国家中小学智慧教育平台确认该册最新版统编教材，记录版次和页码。禁止使用旧版补缺或沿用旧课号。按[内容校验](validation.md)逐项核对，原件、归课或词义存疑的项目留待复核。带 `pendingReview` 的词保留来源，暂缓进入练习。

同步更新单元总结依据，按[单元反查](validation.md#单元反查)从原件逐栏找遗漏，再从线上展示逐项回查课次和例词。向家长提供具体单元和待核项，模型不得代签。

---

## 册别命名（book slug）

**上下册用 `g{N}a` / `g{N}b`，禁止 `grade-up` / `grade-down` / `g{N}-上` 作目录或 charKey 前缀。**

| book slug | 含义 | DB `grade` | DB `semester` |
|-----------|------|------------|---------------|
| `g1a` | 一年级上册 | 1 | `上` |
| `g1b` | 一年级下册 | 1 | `下` |
| `g2a` | 二年级上册 | 2 | `上` |
| `g2b` | 二年级下册 | 2 | `下` |

静态字档键形如 `g1b::春`。线上一下沿用 `g1-下::春` 和无前缀课次键，二上、二下的线上课次键带册别前缀。迁移前按目标库核对键映射。

辅助函数（写入 TS 时保持一致）：
```ts
// g1a → { grade: 1, semester: '上' }；g2b → { grade: 2, semester: '下' }
function parseBookSlug(slug: string): { grade: number; semester: '上' | '下' }
```

## 仓库结构

| 位置 | 作用 |
|------|------|
| `packages/chinese/src/utils/g{N}a/` 或 `g{N}b/` | 该册 TS 备份（如 `g1b` = 一年级下册） |
| `packages/chinese/scripts/curated_passages_data.py` | 一下课文与课序 |
| `packages/chinese/scripts/curated_g2_passages.py` | 二上、二下课文，同键内容由 `curated_g2_passage_repairs.py` 覆盖 |
| `docs/chinese/<book-slug>/` | 可选：用户提供的源文档 / 草稿 |
| `docs/sql/chinese-<book-slug>/` | 由 `generate-sql` 生成的灌库脚本（如 `chinese-g2a/`） |

**lessonKey 规则：**
- 正课：`u{unit}-l{lesson}`，如 `u3-l5`（lesson 用教材课序，非单元内序号）
- 语文园地：`u{unit}-garden`
- 快乐读书吧：录入 `units.ts` 但不进路线 / 周计划（`lessonKind: 'happy_reading'`）

---

## 第零步：确认范围与源材料

用户至少提供 **一项**（缺则先问，不要猜）：

1. **年级 + 学期**（如 二年级上册 → book slug `g2a`）
2. **课次标识**（`lessonKey` 或「第 X 单元 第 Y 课《标题》」）
3. **源内容**（任选）：教材 PDF / 扫描图 / 贴在对话里 / `docs/chinese/...` 下的 md

推荐用户源文档格式见 [source-template.md](source-template.md)。若用户只给 PDF/图片，先提取为 `docs/chinese/<book-slug>/lessons/<lessonKey>.md` 再往下走。

**确认 checklist（写入前口头汇总给用户）：**
```
第 X 单元 · 《课文标题》（lessonKey: uN-lM）
- 认读字 N 个 · 会写字 M 个
- 课文段落 P 段 · 古诗 K 首 · 读一读记一记 R 条
- 目标册：g2a（二年级上册）· charKey 前缀 g2a::
```

---

## 第一步：逐项对照教材和原题

**在改任何 TS 文件之前**，对本课全部待写入内容执行校验。

按 [validation.md](validation.md) 联网交叉核对至少两个独立来源。对照新版目录、课名、正文和附录，逐项核对认写要求、汉字、声调、多音字课内读音、古诗或韵文分行及回顾词句。记录每项依据和待核差异，只放行证据完整的条目。

---

## 第二步：写入 TS 备份

按课更新下列文件（整册新课先确保 `types.ts` / `units.ts` 已存在，可复制 `g1b` 改 book slug 与 charKey 前缀）：

| 内容 | 文件 | 说明 |
|------|------|------|
| 单元目录 | `units.ts` | 课标题、`kind`、`requiresRecite` |
| 课 ↔ 字 | `lesson-chars.ts` | `recognize`/`write` + 对应 `*Pinyin` 数组等长 |
| 看拼音写词 | `pinyin-write-words.ts`、老师表、二上教材补录表及合并结果 | 二上教材补录与老师词进入「会写词」，拓展词独立选练。按[词表规则](validation.md#二上听写词)核对来源与归课 |
| 字档案 | `chars.ts` | 每字一条；`charKey`、`phrases[]`；部首/笔顺可留空由 generate-sql 补 |
| 读一读记一记 | `phrases.ts` + `chinese_lessons.recall_phrases` | 整句，非单字 |
| 课文原文 | 按册选用上表的 Python 源文件 | 生成 `lesson-passages.ts` |
| 古诗 | `poems.ts` | `lines[]` 分行与教材一致 |
| 日积月累 | `accumulation.ts` | 园地谚语/名言等 |
| 偏旁/笔顺规则 | `radicals.ts` / `stroke-rules.ts` | 园地有则加 |

**课文原文写入顺序：**
1. 一下按本册 `lessonKey` 和 `LESSON_ORDER` 维护。二上、二下用 `<bookSlug>::<lessonKey>` 定位，已有修订覆盖的课次改覆盖项。
2. `python3 packages/chinese/scripts/extract-lesson-passages.py`
3. 确认 `g{N}a|b/lesson-passages.ts` 已更新

古诗和积累变更时同步核对 `packages/chinese/src/utils/poem-explanations.ts` 和 `accumulation-explanations.ts`。讲解按原文 `lines.join('')` 含标点取值，改字、标点或分行都要核对逐行对应关系。积累条目 ID 使用筛选前的原序。

**多音字和轻声。** 同一课分别核对识字表、写字表和原句。字档首音只用于无词境的字头说明。例词显示、点读和答案都按词句里的具体字位核定。

**生成器及人工复核。** 二上生成器默认导出待审 CSV，保留 PDF 指纹、原题位置、拼音行和拟归课。逐行完成核定课次、词形、拼音、依据、实际复核人、日期和结论后，才可用 `--publish <已签核CSV>`。字卡补词默认只生成候选报告，`--apply-report <已复核报告>` 读取其中的 `humanReviews`。具体字段见 [校验说明](validation.md)。

**会认字 vs 会写字（教材版式）：**

| 类型 | 教材位置 | 提取来源 |
|------|----------|----------|
| **会认字** (`recognize`) | 课文正文之后、**两条横线之间**的识字行（含拼音，蓝色字为多音字课内读音） | PDF **识字表** 按课划分 |
| **会写字** (`write`) | 会认字**下方**的 **田字格**练字区 | PDF **写字表** 按课划分 |

按新版识字表和写字表分别录入，不能从一类推断另一类。同字在两表中读音不同时分别保留。附录与正文不一致时保留页码和差异，存疑项暂缓出题。

**去重：** 同一 `charKey` 在 `chars.ts` 只保留一条；`lesson-chars.ts` 可每课重复出现同一字。

---

## 第三步：数据校验和人工验收

由用户手动运行 `pnpm --filter @rosie/chinese verify-data`，核对结构、已登记的教材字位、字卡组词、各来源词表、合并后题库和已登记的词音。运行结果记录实际日期。尚未执行时写“待运行”。

逐条核验认写字位、课内词境、来源词表与合并输出。实际复核者签认本次新增和变更，曾出错或多解的条目请另一位成人或老师独立复核。按[验收示例](validation.md#用户手动验收)核对题面、写字格和答案。

---

## 第四步：按数据来源发布

- 仅改静态词表、正文、诗文或讲解时，随应用版本发布。需要生成 SQL 素材时可按册用 `python3 packages/chinese/scripts/generate-chinese-upsert.py <bookSlug>`，只提取本次需要的变更，不执行整册重建脚本。
- 变更线上课次、生字、课内字音或回顾词时，由代理按[迁移指南](../../../supabase/README.md#forward-migrations)在同一任务中完成定向迁移。先从应用配置核对目标项目、远端历史和依赖，只应用当前任务尚未执行的迁移，已应用的只核对记录。回读远端版本和目标数据，按远端版本同步本地文件和状态文档。
- 禁止使用 `--include-all` 或 `00-delete.sql`。旧题只定向勘误确切命中的条目，保留作答、成绩和掌握度。重置或破坏性操作另行授权。

---

## 第五步：用户手动核对应用页面（若该册已接路由）

由用户手动启动应用，按本次改动核对 `/chinese/<bookSlug>` 下的对应页面。
- [ ] `/reading/<lessonKey>`、`/chars` 核对分段、点读、认写数量和词境读音。
- [ ] `/poems/<id>?view=study` 与 `/accumulation` 核对讲解。古诗详情去掉查询参数进入逐行默写，积累按条目分段默写。
- [ ] `/units/<unit>?view=summary` 核对学生展示与管理员「整册审核」，`/special`、词语卡和打印核对听写分组、暂停与归档。

---

## 新册首次接入（额外步骤）

仅在用户明确要求开册时，新增 `packages/chinese/src/utils/<bookSlug>/`，扩展 `chinese-books.ts` 册别注册、`chinese-book-content.ts` 内容映射和生成脚本。沿用 `apps/web/src/app/chinese/[bookSlug]/` 路由和 `/chinese?choose=1` 选册入口。只改数据时不动 UI。

---

## 禁止事项

- 未做网络校验就写入字词句
- 凭记忆默写课文/古诗（必须检索对照）
- 用 OCR/PDF 提取结果不经校验直接入库
- 为「凑数」擅自改教材认读/会写划分
- 对生产库跑 delete/truncate 清表

---

## 用户提供的补充信息

$ARGUMENTS

## 延伸阅读

- 网络校验细则：[validation.md](validation.md)
- 推荐源文档格式：[source-template.md](source-template.md)
- 模块架构：`packages/chinese/AGENTS.md`
