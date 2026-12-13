---
name: add-passage
description: Add or correct an English textbook passage and its glossary in Rosie when the user provides the text and a stage, unit and lesson. 用于单独录入或修订英语课文。
version: 1.2.0
trigger: /add-passage
---

# /add-passage — 新增阅读课文

按 [英语模块指南](../../../packages/english/AGENTS.md) 维护 [reading-data.ts](../../../packages/english/src/utils/reading-data.ts) 的 `readingPassages`，只改目标课文数据。整课练习、语法和写作见 [add-english-lesson](../add-english-lesson/SKILL.md)，独立故事书见 [add-story](../add-story/SKILL.md)。

## 前置条件

从用户材料或已有记录确认课文、原题名和 `stage / unit / lesson`，如 `4A / Unit 5 / Lesson 2`。不同册可有相同单元和课次，归属不清时先询问。按完整三元组和 key 查重，修订已有课文时保留原 key 及无关字段。

## 推荐的文档格式

如果用户用 `docs/<KEY>.md` 提供课文，推荐三段式结构：

```markdown
# CONTENT
<课文文本，多段用空行分隔。dialogue 可以保留 **Speaker:** 标记>

# 超纲词汇
word1 /ipa/ 释义：n. 中文释义
word2 /ipa/ 释义：v. 中文释义

## 专有名词（了解即可）
ProperName1：中文释义
ProperName2：中文释义
```

解析规则：
- **`# CONTENT` 段** → 填入 `paragraphs` 数组
- **`# 超纲词汇` 顶层条目** → 进 `glossary`，`category: '超纲词汇'`
- **`## 专有名词` 子条目** → 也进 `glossary`，`category: '专有名词'` + `isProperNoun: true`

`glossary` 仅用于阅读查词和「难点词」面板。保留确有助读价值且未命中词库的词条，不参与 mastery、回想或前测。

## 执行步骤

### 1. 区分本课词与跨册高亮

从[共享词库](../../../packages/english/SHARED-VOCABULARY.md)的 `vocabulary_positions` 按 `(stage, unit, lesson)` 取得本课词。普通高亮还会匹配厚海其他册，开启「只看本课词」和段落回想都只用本课词。静态备份仅供参考，读不到当前词库时列出待核项。

### 2. 清理课文文本

按教材自然段保留原拼写、数字、标点和说话人。合并排版造成的句中断行，去掉说话人名称外的 Markdown 加粗。日期和小标题按正文段落索引放入 `paragraphTitles`。

修改已有课文的句子或分段前，按 [add-listening](../add-listening/SKILL.md) 对照 `readingSegments`、`listeningBreaks`、`narrationCues` 及已绑定听记锚点。分段或原文变化可能使人工对齐失效，列出需重标的片段，保留未受影响的标记。

### 3. 核对单词在课文中的出现情况

对每个 vocab 词跑一遍：
- 对照 `buildEntryRegex` 和 `resolveWordFormMatch` 核对完整短语及受支持的词形，保留原文。不要为增加命中率改写教材。
- **常见英语变体会自动匹配**:
  - 复数 `-s` / `-es`: `exam` → `exams`、`box` → `boxes`
  - 第三人称 `-s`: `walk` → `walks`
  - 过去式 `-ed`: `interview` → `interviewed`、`solve` → `solved`(silent-e 自动处理)
  - 进行时 `-ing`: `interview` → `interviewing`、`solve` → `solving`
  - `-y → -ies / -ied`: `try` → `tries` / `tried`
- `ie → y` 由规则生成器处理：`lie → lying`。**尾辅音双写不由规则猜测**，因为是否双写取决于重音而非末尾拼写；例如 `consider → considered`，但 `run → running`。
- **规则外形式依赖 `word_entries.word_forms`**:
  - 不规则动词：`think → thought`、`take → took/taken`
  - 不规则复数：`child → children`
  - 特殊第三人称：`have → has`、`be → is`
  - 特殊比较级：`good → better/best`
  - 需要尾辅音双写的规则动词/形容词：`run → running`、`stop → stopped`。在 `wordForms` 中填写实际形式，并在 `disableGenerated` 中关闭相应默认类别，避免错误的 `runing` / `stoped` 也被匹配。
- 如果正文出现规则外形式而词条没有 `wordForms`，记录待补位置、词性和词形。词库修订在任务范围内时按 [add-stage](../add-stage/SKILL.md) 更新原位置的 `position.word_forms`，保留 ID。不要重复建词或降级为 glossary。
- **不会**自动匹配派生词:
  - 名词派生: `solve` → `solution`、`care` → `careful`
  - 派生名词/形容词: `act` → `active`、`interest` → `interesting`(*实际能匹配,因为 `interest` + `-ing` 走简单后缀*)

如果**所有**重点词在课文里完全不出现，**向用户报告**（可能 dialogue 课文 vocab 是动词不同形式，或词汇要在课文之外教）。不阻塞继续,但要让用户知道。

### 4. 解析 glossary 数据

把 `# 超纲词汇` + `## 专有名词` 转成 `glossary` 数组。每个条目至少要 `word`、`meaningCn`、`category`。鼓励补 `meaningEn`(短句英文释义) 和 `ipa`(若文档没给则查英汉词典或留空)。

```txt
{
  word: 'advert',
  ipa: '/ˈædvɜːt/',
  meaningCn: 'n. 广告',
  meaningEn: 'a short notice promoting a product, job, or service',
  category: '超纲词汇',                  // 来自 # 超纲词汇 顶层
},
{
  word: 'Silva',
  meaningCn: '席尔瓦（学校的名字）',
  meaningEn: 'the name of the school in this passage',
  category: '专有名词',                  // 来自 ## 专有名词 子节
  isProperNoun: true,                    // 重要:专有名词必须打 true
},
```

`GlossaryPanel` 直接显示 `category`。难点词另有正文写法时，在 `matchForms` 填写实际出现的完整形式。

### 5. 追加到 readingPassages

新课按 `buildPassageKey(stage, unit, lesson)` 生成唯一 key。以下用已存在的 4A U5L2 示意字段，勿重复追加。

```txt
{
  key: '4a-u5l2',
  stage: '4A',
  unit: 'Unit 5',
  lesson: 'Lesson 2',
  title: 'A School on a Nature Reserve',
  paragraphs: [
    '第一段...',
    '第二段...',
  ],
  glossary: [                   // 没有难点词的课文可省略此字段
    // 超纲词汇 + 专有名词 entries
  ],
},
```

`stage`、`unit`、`lesson` 与共享词库中的课程位置逐字一致，包括空格。

### 6. 用户手动验收

安装、启动服务、构建、测试和检查均由用户手动触发。验收入口为 `/english/words/reading/<key>`。

- [ ] 册别、标题、自然段、小标题与原文一致。「预习」、段落回想和「只看本课词」范围正确。
- [ ] 跨册高亮显示正确来源，短语整体命中，变形词能打开原词卡并按原文挖空。
- [ ] 有 glossary 时可打开「难点词」并切换卡片和列表。已绑定的音频与句子仍对应。

单词卡原句和 Type D 按每个词所属课次的 `findPassage` 和 `findSentenceForWord` 判断可用性。今日阅读优先推荐当天新词涉及的重点课，否则按新词数选择有课文的课次。录入课文无需修改周计划。

## 用户提供的补充信息

$ARGUMENTS
