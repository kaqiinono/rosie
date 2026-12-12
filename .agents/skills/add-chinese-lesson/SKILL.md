---
name: add-chinese-lesson
description: Add or update 部编版 Chinese textbook lesson content in @rosie/chinese — 课内字音、字卡组词、看拼写词（含老师词表）、课文、古诗和积累。 Requires web search verification against authoritative sources before writing data (no typos, wrong pinyin, or wrong line breaks). Use when adding 语文课文, 生字, 古诗, g2a, g1b, or /add-chinese-lesson.
version: 1.2.0
trigger: /add-chinese-lesson
---

# /add-chinese-lesson — 新增/更新语文课次

用法：
- `/add-chinese-lesson <lessonKey>` — 只处理一课，如 `u2-l3`
- `/add-chinese-lesson <book-slug>` — 处理整册，如 `g2a`（二年级上册）
- 不带参数 — 按用户在 `$ARGUMENTS` 里给的课次/年级处理

生字档、课次认写字和课次回顾词从 Supabase 读取，仓内数据用于生成定向迁移。课文、看拼音写词（含老师词表）、古诗和积累直接随应用发布。见 `packages/chinese/AGENTS.md`。

录入或修订前按 [内容校验](validation.md) 逐项核对受影响的答案。开放原件、课名或词义有待确认的项目留在复核表中。带 `pendingReview` 的词保留来源，暂缓进入练习。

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

静态字档键形如 `g1b::春`。线上一下沿用历史单字键，写入时复用模块的键映射。

辅助函数（写入 TS 时保持一致）：
```ts
// g1a → { grade: 1, semester: '上' }；g2b → { grade: 2, semester: '下' }
function parseBookSlug(slug: string): { grade: number; semester: '上' | '下' }
```

## 仓库结构

| 位置 | 作用 |
|------|------|
| `packages/chinese/src/utils/g{N}a/` 或 `g{N}b/` | 该册 TS 备份（如 `g1b` = 一年级下册） |
| `packages/chinese/scripts/curated_passages_data.py` | 课文原文权威源 → 生成 `lesson-passages.ts` |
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

完整流程、检索词模板、对照规则、报告格式 → **[validation.md](validation.md)**。

待发布的每项答案均需完成下列核对。

1. 用 **WebSearch** + **WebFetch** 检索至少 **2 个独立来源**（教材 PDF 镜像、人民教育出版社、可信教辅站）
2. 检索词含：`部编版` / `人教版` + `{N}年级{上|下}册` + `{课文标题}` + `课文` / `生字` / `识字表` / `写字表` / `原文`
3. 逐项对照：**汉字**（零错别字）、**拼音**（声调、多音字课内读音）、**古诗/韵文分行**（与教材一致）、**读一读记一记**整句
4. 输出 **校验报告**（模板见 validation.md）；报告逐项标出待核差异，只放行证据完整的条目
5. 版本有差异时，对照本册封面、课名、正文和附录，保留与实际用书一致的依据。老师扩展词单列来源。原件缺失或词义不能确定的条目标为待核并暂缓出题。

---

## 第二步：写入 TS 备份

按课更新下列文件（整册新课先确保 `types.ts` / `units.ts` 已存在，可复制 `g1b` 改 book slug 与 charKey 前缀）：

| 内容 | 文件 | 说明 |
|------|------|------|
| 单元目录 | `units.ts` | 课标题、`kind`、`requiresRecite` |
| 课 ↔ 字 | `lesson-chars.ts` | `recognize`/`write` + 对应 `*Pinyin` 数组等长 |
| 看拼音写词 | `pinyin-write-words.ts`、老师表及合并结果 | 逐课核对整词音、目标字位置、轻声和儿化，记录原题与依据 |
| 字档案 | `chars.ts` | 每字一条；`charKey`、`phrases[]`；部首/笔顺可留空由 generate-sql 补 |
| 读一读记一记 | `phrases.ts` + `chinese_lessons.recall_phrases` | 整句，非单字 |
| 课文原文 | `curated_passages_data.py` | 校验通过后再加；跑 extract 脚本 |
| 古诗 | `poems.ts` | `lines[]` 分行与教材一致 |
| 日积月累 | `accumulation.ts` | 园地谚语/名言等 |
| 偏旁/笔顺规则 | `radicals.ts` / `stroke-rules.ts` | 园地有则加 |

**课文原文写入顺序：**
1. 编辑 `packages/chinese/scripts/curated_passages_data.py` 中该 `lessonKey` 的段落
2. `python3 packages/chinese/scripts/extract-lesson-passages.py`
3. 确认 `g{N}a|b/lesson-passages.ts` 已更新

**多音字和轻声。** 同一课分别核对识字表、写字表和原句。字档首音只用于无词境的字头说明。例词显示、点读和答案都按词句里的具体字位核定。

**生成器及人工复核。** 二上生成器默认导出待审 CSV，保留 PDF 指纹、原题位置、拼音行和拟归课。逐行完成核定课次、词形、拼音、依据、实际复核人、日期和结论后，才可用 `--publish <已签核CSV>`。字卡补词默认只生成候选报告，`--apply-report <已复核报告>` 读取其中的 `humanReviews`。具体字段见 [校验说明](validation.md)。

**会认字 vs 会写字（教材版式）：**

| 类型 | 教材位置 | 提取来源 |
|------|----------|----------|
| **会认字** (`recognize`) | 课文正文之后、**两条横线之间**的识字行（含拼音，蓝色字为多音字课内读音） | PDF **识字表** 按课划分 |
| **会写字** (`write`) | 会认字**下方**的 **田字格**练字区 | PDF **写字表** 按课划分 |

禁止把写字表的字写入 `recognize`，或把识字表的字写入 `write`。若 PDF 末尾识字表/写字表与某课横线/田字格不一致，**以识字表/写字表为准**（与 `docs/tmp/extract-chinese-g2.py` 一致）。

**去重：** 同一 `charKey` 在 `chars.ts` 只保留一条；`lesson-chars.ts` 可每课重复出现同一字。

---

## 第三步：数据校验和人工验收

依项目约定，由用户手动运行 `pnpm --filter @rosie/chinese verify-data`。它核对结构和已登记的教材字位、字卡组词、基础表、老师表、合并后题库及已登记的词音。运行结果记录实际日期。尚未执行时写“待运行”。

逐条核验本次变更涉及的认写字位、目标字的课内词境、两张词表与合并输出。按教材确认段落和古诗分行。家长或老师对存在义项、标色、版次或原件差异的项在复核清单签核。按 [验收示例](validation.md) 最后核对孩子看到的题面、写字格和答案。

---

## 第四步：按数据来源发布

```bash
pnpm --filter @rosie/chinese generate-sql
```

- 仅修改静态词表或静态正文时，随应用版本发布。变更 Supabase 生字、课内字音或回顾词时依仓库迁移约定处理。
- **增量更新单课：** 只跑对应 upsert 片段，或手写 `INSERT ... ON CONFLICT DO UPDATE` — **禁止**对已有数据跑 `00-delete.sql`（见仓库 SQL 规则）
- **全新册首次灌库：** 按 `docs/sql/chinese-<book-slug>/README.md` 顺序；delete 脚本仅用户明确要求重建时使用
- 灌库后跑 `99-verify.sql`（若存在）

---

## 第五步：用户手动核对应用页面（若该册已接路由）

```bash
pnpm dev
```

打开 `/chinese/reading/<lessonKey>`、`/chinese/chars`（筛选到该课）、`/chinese/poems`：
- [ ] 课文分段显示正确
- [ ] 生字认读/会写数量与教材一致
- [ ] 古诗填空行与背诵一致

---

## 新册首次接入（额外步骤）

若用户要开放全新年级册（如二年级上册 `g2a`），除数据外还需：

1. 新建 `packages/chinese/src/utils/g2a/` 数据目录
2. 扩展 SQL 生成脚本，输出到 `docs/sql/chinese-g2a/`
3. `apps/web/src/app/chinese/g2a/page.tsx` + `/chinese/page.tsx` 入口卡片
4. UI / Context 按 `bookSlug` 传参（路由 `/chinese/g2a` 等）；**本 skill 只改数据时不动 UI**，除非用户明确要求开册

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
