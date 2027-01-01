# @rosie/chinese

专项练习的 PracticeBoard 等待必写格本机识别完成后才允许提交。独立核对通过的字可自动提交，需要补认或有分歧时先展示最多四个笔迹候选，可选字、重写或保留原笔迹再核对。已确认的候选字直接与标准答案比较，保留原始笔迹，不再补认或转家长核对，停留到点击「下一题」。改写后原选择失效。

The Chinese module — **生字** (recognize + write tracks) + **古诗** — extracted as a standalone
workspace package.

**Scope rule for agents:** change Chinese behavior in this package only. Reach into `@rosie/core` /
`@rosie/ui` / `@rosie/rewards` for shared primitives. Do not import other subject modules.

## 收藏加练

- 各册首页的「我的收藏」进入 `/chinese/[bookSlug]/favorites`。通过 `favorites/FavoriteButton` 读写 `chinese_question_favorites`，按账号、册别和题键唯一。保存题面或来源标识，不复制个人答案、草稿和笔迹。列表支持跨册、按题型和关键词筛选、单题和多选加练。
- 金宝每日挑战按册别和题键匹配收藏，题面和答案来自当前题库。专项笔顺可通过 `resolveCharacterChoice` 指定收藏的笔次，普通专项和历史重放仍按原预留编号生成。更改收藏键格式时同步维护 Web 的 `challenge-chinese-favorites.ts`。
- `FavoritesPage` 每题独立作答。普通题答对后调用 `credit_chinese_favorite`，与正式题共用每日奖励记录。练习册由 Web 提供单题视图。专项从原预留编号恢复题目及笔次，诗文错题可按教材条目还原。加练提交标为 `favorite`，使用独立轮次和 `in_round=false`，保留家长批改，排除在计划、续练及正式错题统计之外。
- 积累新错题键带册别，旧记录没有册别时从当前教材定位。看图写话和阅读原稿仍由学生主动提交，家长通过后结算。

## 云朵结算

- 迁移 `20261226071526_chinese_question_cloud_rewards` 按账号、上海日期和题键去重。选择、填空和组词 1 朵，独立写字、写词、拼音拼写 2 朵，仿写、阅读简答和积累 3 朵，古诗 5 朵，看图写话 10 朵。判错不占当天奖励，独立改对可获得。提示、跟写、跳过和仅查看答案不发奖。
- 综合练习逐题用 `settle_chinese_practice_v3` 和固定的 `live:<范围>:<题键>`、原开练时间结算。结束时 `finish_chinese_live_practice` 汇总已到账题，剩余题与原计划一起结算。旧快照有暂计金额但没有题键时仍使用 v2。单独练字、园地和课文回想复用 v3。专项保存或补判时按已提交的作答结算。诗文在专项按整组结算，综合练习不二次发放。
- 分项自测通过 `save_chinese_scored_review` 随进度一起结算。自主核对须先有笔迹、输入或录音，再确认掌握。看图写话和阅读简答等家长通过，AI 建议不代替家长判定。钱包和经验以数据库流水为准。

## What's inside

- 选字组词与课文填空使用 `QuizBlankText`（Web 通过 `@rosie/chinese/quiz-blank` 引用）。题面保留 `□` 标记，显示为橙色虚线，选择后原位显示字词。自动跳题的选字练习答对后展示 500 毫秒。生字认读和看拼音写词答错后停留，手动继续。手写识别的待补认符号不使用填空样式。
- **Chars (`components/chars/`)** — flash cards, pinyin quiz, **hanzi-writer 笔顺书写** (`CharWriter`).
  聊天字卡经应用层按词境核音并过滤暂停词后传入 `providedPhrasesOnly`，仅展示服务端给出的例词。普通字卡仍按课次补充核过的例词。
- **Page chrome (`components/ChinesePageLayout.tsx`)** — shared responsive page shell and heading
  specification for book home / 今日 / 生字 / 阅读 / 古诗 / 积累 pages. Use a width variant instead
  of introducing one-off page gutters or heading sizes. The book navigation and the page shell
  share width and gutters in `chinese.css` through the shell's `data-cn-width` attribute.
- **Poems (`components/poems/`)** — illustrated poem list and line-by-line handwritten dictation.
- **`ChineseContext`** — aggregates `useCharMastery`, `useChineseCharData`, `useChineseWeeklyPlan` (legacy).
- **Roadmap plans (`hooks/useChineseRoadmapPlan.ts`, `components/plans/`)** — parent-managed study plans; `/today` prefers active plan over mastery roadmap.
- **`utils/g1b/` · `utils/g2a/` · `utils/g2b/`** — per-book textbook TS (一下 / 二上 / 二下). 生字/组词数据（`chars.ts`/`phrases.ts`）是 **备份**，用于生成 SQL upsert（运行时字表读 Supabase）；单元/课文/古诗/日积月累/类型（`units.ts`/`lesson-passages.ts`/`poems.ts`/`accumulation.ts`/`types.ts`/`stats.json`）在**运行时**通过 barrel 消费。
- **看拼写字词库（`pinyin-write-words.ts`）** 随应用发布。老师词表单列并标 `source: 'teacher'`。所有消费者通过 `getBookPinyinWriteWords` 取词。同课同词同音时保留老师来源，读音冲突、字音不对齐、与校对依据不符或待核时整组暂缓。生字库页「老师词语」开关 → `?teacher=1` → 练习/打印/词语卡 `teacherOnly`，快照 scopeKey 含 `|tw=1`。
- **`utils/chinese-helpers.ts`** — `charKey`, lesson char lookups, shuffle; re-exports `getWeekStart`.
  周计划按北京时间选周，排期用 `shiftCalendarDay`。统计练习记录时，先用
  `businessDate(finishedAt)` 将完成时间换算为北京时间的日期。

## 教材内容和人工复核

### 教材版本

- 所有年级、所有册次统一采用最新版统编语文教材。每次新增、导入、修订或筛选内容，先通过人民教育出版社或国家中小学智慧教育平台确认对应册次的最新版本，记录版次及页码。不得用旧版教材补缺或按旧课号套用内容。
- 按新版目录、课名、正文和附录核对课文、古诗、园地、积累、认写字、组词和听写词。课名相同也要核对认写要求。版本或归课存疑的内容留待复核，暂不出题。
- 老师词表和拓展材料单列来源，按新版课次核对。拓展听写优先选择孩子能理解、日常会用，且用字在前册或截至本课的写字表中已学的词。仅要求会认的字不自动纳入听写。
- 2026-12-12 二上按国家平台附录第 108–115 页同步 35 组认写字位（会认 482、会写 250），迁移 `20261212143017_sync_current_chinese_textbook` 已应用并回读。背记清单只保留原页差异。词语表第 117 页《寒号鸟》补录的 8 词在 `g2a/pinyin-write-words-textbook.ts` 标记 `source: 'textbook'`，与老师词、拓展词分别维护。三册核对范围见[核对记录](UNIT-SUMMARY.md#三册核对记录)。

### 单元总结与审核

二上各单元认写字位、听写差异、版次和家长操作步骤见[单元核对表](UNIT-SUMMARY.md)。

- 三册学生目录由 `src/utils/student-unit-summary.ts` 按会认字、会写字、听写词语、易错字、词语积累、句式仿写、课文复习、园地与背诵归组，只显示有内容的模块。听写按同课同词合并，字卡沿用服务端核音的例词。其余组词并入默认折叠的拓展词语，搜索命中时展开。教材版次差异仅在家长审核中显示。学生分组不参与审核指纹计算。
- 入口在每册首页和单元页，地址为 `/chinese/[bookSlug]/units/[unit]?view=summary`。课文原文留在原页。三册从未过滤的线上课次、认写字位、字档、课后词句及静态原始词库、诗文和积累汇总。二上另有连续印刷页 1–27 的背记清单、国家平台教材附录、园地和课后要求，见 `src/utils/g2a/summary-*.ts`。一下、二下仅汇总已有内容。没有对应清单时，不推断已覆盖全册纸本。
- `src/utils/unit-summary.ts` 仅经服务端子路径 `@rosie/chinese/unit-summary` 引用。识字、写字按课次分开；同课同词可在多个栏目出现，共用一条审核。二上会写词依据平台教材第 116–118 页，清单和老师补充单列。清单听写原件没有注音，补录读音稿须经家长核定才展示。摘要签核不将补录词自动写入练习词库。
- 任一单元总结的「整册审核」仅限管理员，不使用家长 PIN 或限时票据。专项批改等其他流程的 PIN 保持不变。`useUnitSummary` 按单元读取，全部成功才展示 `BookReview`。默认看整册待审核，疑点优先。按单元和审核键去重，已通过、需修订、已归档计入已审核。筛选和搜索限定跨页全选范围，不改变进度。
- 服务端按课次、认写类别、教材记录、词境和登记的整词音生成校验提示，仅向审核管理员返回 `SummaryRow.check`。提示不参与内容指纹，不写入人工审核表，也不改变学生出题规则。家长标记「需修订」对全体学生生效。字档可在 `/admin/chinese` 修改，课次和静态来源按下述录入流程修正。不要通过签认掩盖数据问题。
- 已确认移出听写的补充词按册、课、词登记在 `scripts/pinyin-word-readings.json` 的 `excludedDictation`，同步移出原词库和待核登记。原清单保留顺序，历史意见仅在家长「全部内容 → 听写留档」只读展示，不计入待处理。原审核及暂停键保留。明确保留课文用法的词可标 `keepInPassage`，仅限该课原文朗读和点读，练习仍按原规则暂停。
- `/api/chinese/unit-summary` 每次 POST 核对管理员身份。保存时逐单元重建原始内容、听写归档资格和指纹，由仅服务端可调用的 `save_chinese_unit_reviews` 在事务中逐项比较旧版本。任一项冲突整批回滚。审核账号仅保存在服务端。内容变更后须重审，显式暂停和归档不会被批量通过覆盖。来源被阻断时禁止通过。已应用迁移 `20261212065621_chinese_unit_reviews`、`20261212065734_restore_g2a_lesson_recall` 和 `20261212193144_chinese_book_review_batches`。
- `chinese_review_holds()` 仅提供按册分组的暂停键。字位用 `recognize|write:课次:字`，词语、组词、课后句和积累共用 `text:课次:完整词句`，诗用 `poem:作品ID`。管理员移出听写时保存 `archived`，返回 `dictation:课次:完整词`。普通听写、打印和专项按完整词过滤，课文与字音依据仍使用 `reading` 模式。家长在其他设备改动后，请联网回到应用同步。已提交成绩和冻结作业保持原样。

### 录入和维护

1. 使用 [语文录入技能](../../.agents/skills/add-chinese-lesson/validation.md) 和[来源模板](../../.agents/skills/add-chinese-lesson/source-template.md)。按最新版统编教材的册次、课次、认写类别、原句和字位记录。教材和老师题纸缺失、读音或归课存疑时，保留原始资料及疑点，避免发布争议题。新增及变更逐条由实际复核者签认。曾出错或多解的条目请另一位成人或老师独立复核。原页或词义有变时重审。
2. 课内认写读音的页码依据在 `scripts/lesson-reading-evidence.json`。课次词音、原题勘误和待核原因分别记入 `scripts/pinyin-word-readings.json` 的 `readings`、`corrections` 和 `pending`，待核词同时标 `pendingReview: true`。按词义核定后同步更新来源、登记和标记。勿将复核者姓名等私人信息写入客户端可读的 JSON。历史行指纹只用于识别沿用项，不算人审记录，不能用当前值重算以绕过校对。
3. 二上扩词从仓库根目录用 `python3 packages/chinese/scripts/generate-g2a-pinyin-write-words.py` 生成原卷复核表，另存签核版后加 `--publish <已签核.csv>` 才写静态词表。老师表独立核对。组词补录只输出候选，填写报告内的 `humanReviews` 后用 `--apply-report`。后台编辑时对照展示的本册认写音和教材原页，逐一确认变更，来源及复核记录另存。后台修改字头无法代替课次和静态词表修订。
4. `chinese-word-pinyin.ts` 按汉字格对齐儿化。课文点字按出现位置取词境读音。`chinese-phrase-readings.json` 按字和词记录可唯一回对的目标音，`chinese-character-reading.ts` 补充原句用例。新例词需核词义、目标字位置及词内音，避免跨词套用字头音。字卡例词与单字题只用能匹配当前读音的例子。同字认写异读保留两种课内音。
5. 由用户手动触发 `verify-data` 核对课次、例词、老师词、合并词、待核隔离和已登记的教材依据。检查结果不代表人工审核通过。按原题在普通练习、专项、字卡、打印及课文点读检查最终显示、音频和判分。线上只定向勘误确切命中的旧题，不覆盖作答、成绩或掌握度。一下线上仍使用 `g1-下::字` 与无前缀课次键。

## 视觉约定（软糖贴纸）

- 身份色 = **橙**：主按钮 / 强调用 `orange`（Radix `color="orange"`、实心 `bg-orange-600` 白字、浅底 `bg-orange-50/100`）；页面大面板只用 `bg-white` 或橙浅底，不自创奶油色。
- 卡片 / 面板 / 列表项 / 链接卡一律 `StickerCard`（链接卡 `asChild interactive`）；不要在调用处手写「圆角 + border + shadow-sticker」组合。
- 语义色固定映射：会认 = sky、会写 = rose、完成 / 正确 = emerald、复习 / 古诗 = violet、词语 / 日积月累 = teal（mint 卡）、错误 / 错题 = rose（danger 卡）、语文主色 = orange。新场景沿用此映射，不要新增第六种配色。
- 文字用令牌 `text-text-primary / secondary / muted`，不用 `text-slate-*`、不用 `/40` 这类透明度灰字；区块小标题不用 `uppercase`。
- 田字格线、认读 / 会写高亮等私有写法集中在 `chinese.css`（`cn-*`），颜色引用 `--kid-line` / `--kid-edge` / 暖色变量；田字格渐变格线保留 `visual-ok` 注释。
- 打印页（`cn-print-*`）是纸张样式，不套用屏幕卡片规范。

## Data model (DB-first)

### 今日语文分组练习

「今日语文」的课次卡按会认字和会写字分组，字卡预览和进度各自独立。每组可整组练、点选多个字或只练未答对的字。单练从 `chars/practice` 进入，`lessons` 限一课，`track=recognize` 只考识字表的课内读音，`track=write` 只考写字表的笔顺。可用 `chars` 指定连续汉字，按课内顺序与当前可练字表取交集。单练不附加词语、诗文等阶段。续练按课次、认写类别和选字范围分别存档。

按原有掌握记录累计各组曾独立答对的字，辅助练写不计答对。普通路线每组都通过后解锁下一课。启用路线图计划时，单练只更新生字掌握记录，完成计划仍需走整批入口。启用专项计划时沿用专项入口。

### 古诗文与日积月累讲解

古诗和日积月累每页只显示一次操作提示。点诗文正文或整条词句直接打开讲解，插画和诗题仍进入详情。
古诗列表、园地诗和词句积累用 `onExplain` 传递册次、内容类型、原始条目 ID 和显示标题。
应用层 `ChineseStudyHelp.tsx` 按需打开「不不讲解」，复用 AI 聊天接口和每轮教材暂停筛选。
语文包不依赖 AI 包。弹窗只读，关闭后留在原列表，不预取题目、不结算成绩。
诗文详情使用 `/chinese/[bookSlug]/poems/[id]?view=study`。不带参数的原链接和作业仍直接进入
逐行默写。作答区不挂载讲解入口。积累条目的引用一律使用 `accumulationItemId` 和筛选前的索引。

三册现有 21 首古诗和 47 条积累的辅助讲解分别存于 `src/utils/poem-explanations.ts` 和
`src/utils/accumulation-explanations.ts`。仅覆盖下方「古诗和积累默写」表已登记的教材和页码。
释义、画面、例子及记法为辅助文字。应用层在暂停筛选后，用原文各行含标点直接拼接作键。
教材调整时同步核对讲解与逐行对应关系，不能按旧课号套用。无需模型生成即可讲解已有条目。

### 古诗和积累默写

三册古诗、园地诗、词句积累、生字综合练习及路线图中的诗文共用 `special/RecitationPractice` 和专项的 `PracticeBoard`。古诗逐行默写，积累按教材条目依次练习各个片段。识字加油站仍考认读。对话中的古诗由学生点按开始，作业样例只在本机演示手写和对照。

古诗默写的诗卡按原文标出当前行，卡底显示行号和本行书写进度，提交后显示服务端已完成行数。必写与选写混排时在格上标明要求。选写格可点「学写」或「跳过」，落笔后原位显示撤销和清空。宽屏按句长排成一行，窄屏按可用宽度换行。

每次按一首诗的 `poemId` 或一条积累的 `accumulationId` 开始独立复习。服务端将来源保存到题目快照的 `scopeRecitation` 并纳入 `scopeGroup`，预取、重试和从最近练习续练都限于该来源。沿用专项原题号、首交计入本轮的规则和家长 PIN 批改。积累的错题和暂存位置用教材原序生成的条目 ID，暂停条目不影响后续题号。

综合练习仍按一首诗或一条积累结算一次。古诗独立计分字正确率达到 60% 算答对，积累要求计分字全部正确。有待批字或没有独立计分字时只记练习，不增减积累错题，不发奖励。之后家长批改达到标准时，更新专项记录并结算奖励。

### 二上专项练习与全册知识总结

- 完成页只统计已保存的作答。手写按整题汇总，待批、无独立计分字、自评与需巩固分别显示，不推断共享已练题的成绩。手写练习册从现有历史读取本轮判定，补判按作答编号更新。分项自测和综合练习在本机按账号、题单及轮次保留最近一轮的题号和提交结果，计分不依赖云端的通用已练标记。批改后的最新结论仍在「批改与订正」查看。

- 二上分项自测的生字认读与每日练「只认读」词共用 `SpellingPractice.tsx`。字音按课次取，词音按字位取，轻声要主动选择。沿用原题号，首答整题判分后再显示逐字反馈。原地重拼只作巩固，错题重练可更新成绩。未提交的字母、声调和词内位置按账号、轮次、题号在本机续练。今日语文选音和手写练习独立。

- `/chinese/g2a/special` 默认展示 `special/WorkbookShelf`。八项手写、十项综合练习和看图写话直接开始或继续。题卡按单元、课次、题组列题。跳题轮转未答顺序，已练单题、指定范围、错题和从头练习进入加练。再练一轮只更换当前专项轮次。首轮仍按原题号和等价书写标记去重。
- 目录的「错题重练」和完成页的「重练专项全部错题」按当前专项全册取题，不改目录筛选。题卡仍可按所选范围重练。「重练本次错题」只取完成页统计中的错题和自评「再练练」。两类入口均沿用加练题单，手写按最新逐字批改结果归并到原题。笔顺加练在原题键后加 #笔次，按原错笔次出题并回写对应的批改结果。
- 二上专项练习册在目录按单元、课次多选，按账号在本机记住范围。手写目录、预留、续练和跳题都按同一范围取题。综合练习通过 `final-review/scopedRound.ts` 仅展示选中范围，提交只移除当前题，跳题只轮换可见位置。范围外的题单记录保留。恢复全册后重新显示最近手写和原自测题单。看图写话不按课程筛选。
- 目录通过 `formalHistory=1&books=1` 及可选的 `units` 和 `lessonKeys` 获取当前可见手写题键和状态。手写快照的 `scopeWorkbook` 记录起点和可选加练题键，空数组表示整册加练。新一轮和加练使用独立的 `scopeGroup` 与 `scopePass`。旧手写记录继续从最近手写打开。
- 迁移 `20261227034430_chinese_special_workbooks`、`20261227034902_chinese_special_workbook_drills` 已应用至 rosie-tokyo。综合练习按 section 在 `chinese_final_review.workbooks` 保存剩余题单、轮次、已交数及跳过已练设置。综合和写话的加练按 section 加 `:drill` 分开保存。写话正练仍用 `picture_queue`，自定义和原分项自测仍用 `queue`。用原计奖 RPC 传入带专项名的题单，保留版本锁、旧数组调用和原题奖励。跳题不更新轮次或已交数。
- `?mode=custom` 显示单元、课次和插画选择区。手写八项和分项自测十类分别支持组内多选，看图写话单选且不限单元。共用「开始练习」，计划只处理正式练习。家长批改分手写专项、看图写话和「阅读与练习册」。原有 `?mode=custom`、计划、范围和续写链接保留。全册总结在「练习内容」标题旁，旧期末链接转到 `?view=summary`。Web 路由从 `g2a-cn` 提取每日练的看拼音词序，第一天使用样页。语文包不导入练习册包。
- `ReviewControls.tsx` 按需加载，使用原题库和 `sections.ts` 的十类及细分题组。可以跨类多选题组，按所选范围连续练习，指定课次时只选对应课次的题。续练仍按已保存题单，已练标记以最新记录为准。`?view=training` 保留全部自测题组、错题和补写入口。全册总结支持查字词、遮答案、按组练习和打印。综合练习轮换各类，阅读题保持同篇连续。互动题由 `exerciseBank.ts` 从可见题目生成，`useTrainingRound.tsx` 按原题键存进度。朗读录音只在本题本机回放。
- `src/final-review/bank.ts` 组合当前账号可见的认写字位、词语、诗文和人工编写的分项练习。课次键采用册内短键，作答 ID 跨筛选保持稳定。课后要求、园地、附录和背诵范围沿用 `utils/g2a`，按 2026 年秋国家平台统编二上第 1–118 页。换版时同时核对题卡的出处和原题定位。
- `dailyScope.ts` 逐字查一上 100 字、一下 200 字和二上 250 字的累计写字表，包含园地。查词时标出来源，二上标到单元及课次。仅出现在识字表中的字可认读，词语表收录、教师补充、样题频次和作答结果都不更改书写要求。第 1–27 天按阅读、识字课顺序匹配，计入此前园地已学写的字。课次提前只提示。公开练习只计看拼音完整答案，每日练整本算一份。至少两份标为样题复现。北京案例只说明活动形式，不能当作全市词频。
- `wordBank.ts` 复用通过校音的词语。以当前版本计，236 个附录词、1 个老师补充词、140 个拓展词覆盖 175 个会写字。其余 75 字只补目标字，另补“转、数”的不同课内音。每日练中含超纲字的 102 词另列「只写学过的字」，90 词只写已学字，12 词整词认读，均不计入基础自测。按字位从 `dailyReadings.ts` 取词内读音。
- 二上专项、诗文默写和每日练通过 `writing-options.tsx` 共享本机当前账号的选写设置。默认自动给出选写字、显示标记、允许自主挑战。挑战得分展示和挑战错题收集默认关闭。笔顺挑战独立于原题，点击「写好了」才反馈，错题使用独立键 `g2a::<字>::challenge`，独立写对后消除。未交的旧题按现行字表恢复，保留笔迹和跟写记录，清除必写字的误跳。已交记录和成绩保持原样。
- `useFormalHistory` 读取当前账号二上正式专项的提交、待批、续写和错题。服务端 `readFormalHistory` 按题、笔次、字位合并已判结果，跳过、辅助与待批不能消除判错。曾误跳且尚无独立作答的必写格单列「补写漏练字」，不计错题。订正和补写自测按不同题键单独存档。读取概况不传笔迹。
- `20261222131225_chinese_final_review`、`20261223075149_chinese_picture_review_queue` 和 `20261223113534_chinese_continuous_review` 已应用至 rosie-tokyo。按账号和册次读写，分项自测与看图写话分别使用 `queue` 和 `picture_queue`，各限 1 MiB。两者分别保留本次已完成题数和练习版本。开始时传入完整题单，之后由 `save_chinese_continuous_review` 校验账号、进度版本与当前题，逐题推进。原题单保留，从迁移时剩下的题开始计数。
- `practiced` 按原题号记录已练标记。`results` 保留旧结果，只新增不确定（weak）和确定答错（wrong），练会后清除对应复习标记。未提交的笔迹、选项和写话草稿只暂存在本机，按账号、专项、练习版本和题号隔离。成功提交或确认更换题单后清理当前草稿。
- `special/sharedReview.ts` 按原词、读音和必写位置匹配手写与自测，整词、补字、读词、背诵和默写分别判断。正式手写的必写格全部独立提交后由 `readFormalHistory` 返回等价题号，跳过、仅辅助和只写一部分不计。自测已练标记在手写选题、续练、预取和计划进度中去重。双方只共享已练状态，保留各自成绩、批改与错题。关闭「跳过已练」或主动重练时可再练。
- 看图写话按《二年级上册看图写话》14 题双阶练习编排。第 1 页为示范，第 2–15 页为 01–14 题，第 16–22 页是初阶和高阶范文。`@rosie/chinese/picture-writing` 供练习与服务端共用。保留第七单元拓展题的 `four-pictures-<slug>` 题号和原顺序，示范不入队。旧双图题已移除，旧续练题单按可见题号过滤。原卷 JPEG 在 `apps/web/public/chinese/picture-writing/`，第 12 题单独提示向爸爸道谢。选图与范文入口为 `/chinese/g2a/special?topic=picture-writing`。
- `@rosie/chinese/sentence-board` 导出 `SentenceBoard`，练习册、开放式句子题、写话、阅读简答和学生订正共用。停笔 750 毫秒后本机识别，识别明确且笔画数吻合时自动录入，否则保留候选供确认。键盘、标点和换行共用 `PaperMark[]`。分项自测按原题键暂存草稿，口答题保留录音。学生订正可以逐字修改或重写一份。
- `PictureEditor` 的阅读简答默认使用写字板，看图写话默认使用 `HandwritingPaper`。两者都能切换写字板与作文格。原卷 18 列、初始 8 行，每段开头空两格。标点栏按符号占一格或两格，行首句末标点附在上行末格。手写区限定触笔捕获、防长按选中与触笔优先，键盘区保留原生编辑。停笔时不识别、不跳格。换格落笔、点选其他格、插入标点、换段或点「下一格」「写好了」时，已离开的格子通过 `special/inkReader.ts` 在本机识别。补写后离格重新识别，按笔迹对象核对异步结果，低置信或识别失败保留原稿，可选字、重写、键盘补认或直接提交家长批改。候选字仅供自由写话，不参与专项判分。
- 手写、键盘与拍照共用正文，草稿按原题键保留逐格笔画。保存时有外部照片优先使用该照片，否则将有笔迹的作文格绘制成 JPEG 使用原作品附件。设备重绘 JPEG 后按当前题暂存。确认保存或批改时上传，每次修改后再次保存会新增作品，重试沿用作品 ID。自评或提交家长批改后推进题单。作品集可回看和删除，批改引用的照片随原稿保留。仅服务端访问 `chinese_picture_works`，迁移 `20261224140109_chinese_picture_works` 已应用至 rosie-tokyo。
- `/api/chinese/picture-writing` 调用智谱 `glm-4.6v-flash`。主动识别只发送作答照片，保留错字，□ 需手动补认。学生确认后主动批改，服务端读取保存的文字和原题图，按四幅图、开头六要素和语言给出建议与润色示例。每次模型调用占 1 次共享额度，已保存的反馈可复用，无自动判分。

### 家长批改与订正

- 看图写话与分项自测阅读简答共用 `PictureEditor`。未识别的格子保留笔迹和 □。提交成功把专项题目标记为已练，待批不计错。已另存的作品可直接送批，复用作品编号。选择等客观题仍按原规则判分。
- `/api/chinese/parent-reviews` 只按当前账号读写 `chinese_parent_reviews`，题面、原文和参考答案由服务端解析。迁移 `20261224144008_chinese_parent_reviews` 已应用至 rosie-tokyo。「阅读与练习册」同时收录阅读简答和练习册手写原稿，方格笔迹可按落笔顺序回放，原稿随格保存未自动确认时的核对提示。原稿、家长核对文字和评语分别保存。订正仅对「需要订正」的版本开放，新增一份记录，关联上一版。
- 家长 PIN 校验后可判优秀、通过或需要订正。核对文字后可主动用 AI 辅助，按次占共享额度，练习册另需授权。模型建议只供家长参考。学生在「批改与订正」看原稿及结果。

### 单元专项练习

专项手写和独立诗文默写按账号与作答编号续写。落笔结束、撤销、清空、跳过、切换模式及辅助练写会立即更新本机草稿。自由书写、单字跟写和各选写格的「学写」进度分别保存。点「暂存」记录当前题和已有笔迹，未落笔、尚未选择答案也能暂存。暂存请求只上传点击时的内容。停笔、退出、切后台、恢复联网和重进都不会触发上传。暂存后新增的笔迹可在本机继续，跨设备续写前需再次点「暂存」。从同一计划进入时优先续练已暂存且未提交的题，核对教材、单元、课次、题型、顺序及本轮范围。最近练习可按作答编号续练。重开一轮不沿用旧进度或笔迹。

迁移 `20261221140347_chinese_special_writing_drafts` 已应用至 `rosie-tokyo`。服务端核对账号、作答、草稿版本和未提交状态。草稿不写成绩，不计进度，不触发判分或家长批改。正式提交在同一事务内清除云端草稿，客户端确认提交后清理本机副本。不同设备同时编辑时拒绝覆盖已经更新的版本。

二上「会写字部首」(`radical`) 和「会写字笔顺」(`stroke-order`) 在会写字书写后单独勾选。两者各按所选课次的写字表每字一题，沿用字位暂停和分题型去重。部首读线上字档，`special/characterChoices.ts` 排除异形和已登记的其他检字入口。三册字档勘误和生成规则见[部首核对记录](RADICALS.md)。笔画读已校序的名称表，笔数与字档不符或名称不全时不出题。演示仅使用匹配名称表指纹的字形。

题目快照保存目标字和候选池，以作答 UUID 固定笔序和四个选项，预取使用下一题的预留 UUID。新一轮重新抽取，原题重试、续练和看结果保持一致。选择题提交单格 `selection`，服务端按原题判分，不进入家长批改或生字掌握度。迁移 `20261216115325_chinese_special_character_choices` 已应用至 `rosie-tokyo`，只扩展二上专项计划题型。

语文专项笔顺题用 `StrokeOption` 显示笔形。首错标红并锁定该选项，可再选一次。首错仅按账号、作答编号和笔次保留在当前标签页的 `sessionStorage`，不计分、不揭示答案。首次答对或第二次选择时才提交一次。答对沿用自动切题设置，再错显示正确答案并等待手动切题。

`CharacterChoiceExercise` 与 `textbookStrokeNames` 供 Web 练习册复用。传入 `onSequenceEnd` 时答后演示全字并保留目标笔高亮。语文专项仍单独演示目标笔。两处的组题、作答和进度各自管理。

专项页的手写题和选择题随当前题只读预取后续最多 6 题。提交后立即显示本地初判并开放「下一题」，手动和自动切题共用预取题。进度暂计本机作答，成绩与奖励以服务端为准。`useChoiceQueue` 在页面内按顺序后台保存，每题自动重试最多两次，失败后保留队列供手动重试。手写草稿按账号、作答编号和题目键恢复，正式保存确认后清理。前一题返回的预留编号和题面与预取一致后才提交后续答案。预取失效则回到服务端确认的题目。预取用尽或本轮结束时等待确认。

首页和今日报告共用专项计划的本轮已交题数与去重后的总题数。启用计划另取同题库、同轮次最近的首次交题时间 `lastSubmittedAt`，按北京时间判断今天是否练过。迁移 `20261212184103_record_special_submission_time.sql` 已应用，`chinese_special_attempts.submitted_at` 仅在首次提交时记录，预留和家长批改不计为新练习。已有 85 条作答保留空时间，计入本轮进度，不推断练习日期。服务端通过 `chinese_special_latest_submission` 查询，客户端只读取汇总。

日常路线图和专项计划共用每个账号唯一的启用位置。启用任一计划会在同一事务中暂停先前启用的计划；从列表手动练习不会切换启用状态。首页「今日计划」和语文「今日」跟随当前启用计划。专项计划直达按保存的教材、单元、课次、题型及顺序续练；同范围有未提交题时优先恢复该题。计划卡片的专项进度沿用练习页去重后的题库与本轮提交计数，日常进度显示路线图已通关关数和总关数。

「创建专项练习计划」保存当前教材、单元、可选的课次、题型、练习顺序和「跳过已练」设置。「计划中心 → 语文计划」可直接创建日常路线图或另选范围创建专项计划。专项计划存于用户自己的 `chinese_special_plans`，打开时预选已保存的范围，沿用专项练习的题库、去重记录与批改流程。旧计划沿用整单元范围。归档只隐藏计划。

二上「会写词」收录教材词和老师词，「拓展词」单独勾选，默认不选。两类均沿用 `g2a:word:词语` 题号，按当前词表分别计数。原计划的 `word` 只练会写词。从最近练习恢复拆分前的快照时沿用原先包含两类词的范围。一下、二下维持原题型。

各册「跳过已练」默认开启，旧链接和旧计划同样适用。只有本轮已提交的题会被跳过，判错和待批也计入，打开但没提交的题可继续。关闭后，手动开始从头练习，按本次已提交题目独立计数，首次提交的题仍计入本轮。计划直达和进度卡按同一账号、教材、范围及顺序取最近一次复习，历史记录沿用原来的复习进度。迁移 `20261212165753_chinese_special_word_scope_and_skip` 已应用至 `rosie-tokyo`。`advance_chinese_special_practice` 在同一账号锁内保存答案、核对预取题和预留下一题。

每册的 `/chinese/[bookSlug]/special` 支持分别多选、全选或取消全选单元和题型。「指定课次」从已选单元中多选课文或语文园地。作答页显示题目所属的单元和课次，语文园地显示园地名称。在「练习内容」下方选择练习顺序。默认按课练习，每课按页面的题型顺序练习。按题型练习时，每个题型覆盖所选单元和课次后再换题型。两种顺序均遵循教材课次且共用去重记录。题目快照保存所选单元、可选的课次、题型和顺序，继续练习和预取下一题沿用该范围。旧记录缺少课次筛选时使用整单元，缺少顺序时按课练习。标题旁的进度按当前范围统计，分子是本轮已提交的题数，分母是去重后的题目总数。重新开始一轮只重置所选范围。

标题下同时列出所选题型的已练题数和总题数，突出当前题型。一词或一句计一题。迁移 `20261212105358_chinese_special_kind_progress` 已应用至 `rosie-tokyo`。服务端根据本轮已交题目在当前去重题库中的位置汇总各题型。园地诗同时选中日积月累和古诗词时只计入日积月累，单选古诗词时沿用同一题的进度。

服务端从本册课次、会写字和词语表生成题目。二下使用教材附录的 240 个词，专项、打印和词语卡共用。`src/special/recitation.ts` 按原诗的一行、谚语或对联的半句、歇后语的答句出题。独立名言提供句意，四字成语按释义整词默写，可提示首字拼音、完整拼音或听读，易混成语默认提示首字拼音。未学写的字可单独查看范字。`answerText` 保留片段内部的标点与空格，`answer` 仅包含要写的汉字。服务端按原文和具体位置跨设备、单元和题型去重，只有与原题空位相同的题标注出处。历史题保留原快照。

本次默写范围依据国家中小学智慧教育平台统编语文 **2022 课标修订版**（2026-11-01 目录快照，电子版权页未标印次）。下表为教材印刷页码，释义和提示由练习提供。

| 教材 | 古诗（含园地） | 其他积累 |
| --- | --- | --- |
| [一下](https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=b87e153f-a64c-451a-aa6c-6ed9ac7d6821&catalogType=tchMaterial&subCatalog=dzjc) | 12、23、35、39、61–62、110 | 45（成语及注音）、57、75、94 |
| [二上](https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=2ce8f153-7bff-4c97-b6db-9aac414fea19&catalogType=tchMaterial&subCatalog=dzjc) | 12、37、39–40、81–82、93 | 19、26、51、65、79、105 |
| [二下](https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=0f93b83e-b3c2-4a5d-8acd-ea460ab962d4&catalogType=tchMaterial&subCatalog=dzjc) | 1–2、12、69–70、98、111 | 25、38、52、67、80 |

词语和诗文上方展示逐格笔迹与识别结果，下方共用一个大田字格。点笔迹切格，点识别结果可改选候选字。识别完整后 0.5 秒跳到下一空白必写格，手动切格或继续书写会取消跳格。每格可单独撤销和清空，必写字写完、选写字练写或明确跳过后一次提交。笔顺题复用 `CharWriter`。自由默写与二上综合练习的固定字格共用 `special/InkFeedback.tsx`。落笔后预热模型，停笔 750 毫秒后按笔迹对象缓存本地识别。单格和完整短词只从原笔迹提候选，选字时保留当时展示的候选列表，未选字时才按自动识别规则核对。轨迹与 PP-OCRv6 分别在 Worker 运行，只对最终计分字取证。保留原始作答笔迹用于复核。字形模板和许可证位于 `apps/web/public/chinese-handwriting/`。更新模板时运行 `python3 packages/chinese/scripts/generate-handwriting-templates.py`。自动判分由 `inkPolicy.ts` 统一决定。先保存原笔迹和已就绪的本地证据，再由 `refine-ink` 按账号、题号、提交批次和版本补判。页面关闭、识别失败或超时保留待批。只将需要补认的编号笔迹图交给智谱，不发送答案、题干和本地识别结果，使用共享 AI 日限额。未选字时，分歧不采用多数票，自动判错需三方一致。易混字有关键笔画检查或保留人工审核。家长 PIN 验证后可复核待批与纠正自动结果，不覆盖已人工判定的字格。历史结果不回算。阈值为初始值，调整前请用独立的已人工核对笔迹分别统计误判对、误判错和待批率。

`/api/chinese/special` 按登录用户读写题目快照、笔迹和逐格结果。写入与批改带并发保护；家长用当前账号 PIN 批改待定字格。迁移 `20261210035622_chinese_special_practice` 已应用至 `rosie-tokyo`。数据库将预留函数、书写记录和历史视图限制给服务端。

专项练习在窄屏点本轮进度可展开课次和分题型统计。单字题从上到下显示题目、识别结果和书写区。会写字专项每题默认「独立写」，用 `InlineHandwritingPad` 保留自由笔迹，独立作答使用本地识别，符合补认条件时与其他默写一样核对编号笔迹，仍不确定的交家长核对，跟写只记练习。必写格完成识别和必要的候选确认后可提交。「看笔顺」和「跟着写」使用 `CharWriter`，跟写保留逐笔纠错，写完才显示「写好了」。`PracticeBoard` 分别保留本题的自由书写和跟写草稿，只提交当前模式的笔迹。

看拼音写字和会写字专项必须先核对目标字的课内读音。课内词只采用音节数量正确且目标字标音一致的例子。已有标音发生冲突时，冲突词不再经由无标音组词进入题库。缺少合适例句时，看拼音写字跳过该题，会写字保留已核对的单字读音。整词标音按教材语境和权威辞典核对，多音字和轻声按词处理。

会写字和古诗、积累的 `unlearned` 字格按格累计 `writingAids`。书写完成前打开范字、跟写落笔、看笔顺、笔画提示分别记为 `outline`、`trace`、`demo`、`strokeHint`，切换模式或重写保留记录。写完后的对照不增加辅助记录。`guided` 只标记笔顺引擎确认写完。批改与结果页共用书写方式标签，旧记录保留原判分，缺少该字段时显示「书写方式未记录」。

二上词语、拓展词、古诗和日积月累统一按前三册累计写字表逐字判断，其他册诗文沿用所在单元的 `unlearned` 快照。只有选写格可跳过（`skipped`），可恢复书写或从「学写这个字」回填原笔迹。选写字自行写完记 `practice`，使用辅助写完记 `assisted`。会写字专项的独立写提交本机识别证据，跟写完成记 `assisted`。`skipped`、`practice` 和 `assisted` 均不进入设备识别、独立正确率和家长待批。整题按提交计一次进度，全部跳过时可点「看答案」，不产生分数。自动切题只看必写格的独立判分，至少一格正确，其余格只能是正确或跳过。

会写词直接显示拼音和作答格。书写题在开始或继续书写时只读预取下一题，不写历史、不占题。点击「写好了」即展示答案和笔迹。保存时按当前账号、本轮范围和顺序确认下一题，数据库在同一事务内保存笔迹、预留并统计进度。预取命中时直接使用本机已有题面，预取失败或题目被其他设备取用时按原顺序补取。「自动切题」默认开启，按当前账号保存在本机浏览器。独立书写逐格显示识别状态，认准后定位下一空格。必写格书写完整、笔画数吻合且可以判对或补认时自动提交。选字确认可主动完成该格。开启自动切题时，初判或异步补判全对后展示 0.5 秒再切题。判错的格子可单独重写，不覆盖原成绩。识别冲突、辅助练写和待批答案保留主动操作。关闭时停留在对照卡，点击「下一题」复用已确认的结果。返回专项首页时刷新最近练习，打开历史结果时停留在该题。

综合练习 `ReviewInkExercise` 处理写字表、词语、每日练必写格和正式错题补写。纸上练习保留自评。屏幕手写按同一规则判分，按需通过 `/api/ai/workbook` 的 read 补认。结果沿用自测题单及奖励。未判定时可修改或主动送批。送批由 `/api/chinese/special` 的 review-ink 按题号还原题目，保存在 `chinese_special_attempts`，以 `question.reviewInk` 标记来源，`in_round=false`，不计入正式专项轮次、错题或最近练习。家长通过手写专项队列核对。自测首次记录保留待批状态。

分项自测的选择、配对、排序和拼音拼写在填齐后判题，答对后展示 0.5 秒再继续，答错停留。草稿恢复不触发自动切题。

五类专项共用 `AnswerReview` 对照卡。单字并排对照，词语、古诗及积累题一次展示全部范字和对应笔迹。多字在窄屏或长句时上下排列，两组田字格按相同位置换行。叠加开关作用于整题。看过范字或切换叠加时暂停自动切题。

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
- Each new `review_history` item can carry `answeredAt` from the pinyin choice or the final
  accepted stroke. Batch completion, delayed confirmation and retries preserve that value.
  Leave it absent for older answers whose original time is unknown. The review scheduling
  date and lesson settlement remain separate.

## Weekly plan (legacy)

- Table `chinese_weekly_plans`; defaults: Thursday week start, 4 new recognize / 3 new write per day.
- Days generated from `chinese_lessons.sort_order` via `lessonGroups` from `useChineseCharData`.
- **Legacy** — `/today` opens the enabled Chinese plan or uses the roadmap fallback (`useChineseRoadmapProgress`).

## Roadmap plans

Parent creates/manages plans in admin; child executes from `/today` or `/chinese`.

- **Hooks:** `useChineseRoadmapPlan` (CRUD, pause/activate, lesson runs, pointer advance) + `useChineseRoadmapProgress` (mastery roadmap fallback). Session stores: `chinese_roadmap_plans`, `chinese_roadmap_plan_runs`.
- **One active Chinese plan per user** across roadmap and special plans. The activation RPC switches both tables atomically, and both tables claim the same account key in `private.chinese_active_plan_claims`. Book (`book_slug`) is locked after create; the editor may change title, `lessons_per_batch` (K), `quiz_types`, and `current_lesson_key`.
- **Quiz types (plan-level subset of 5):** `recognize`, `stroke`, `phrase`, `passage`, `pinyin-write`. Practice URL: `/chinese/chars/practice?lessons=…&types=…&planId=…` via `buildChinesePlanPracticeHref`.
- **Batching:** K lessons per batch from `current_lesson_key`. The `settle_chinese_practice_v2` RPC locks the plan, merges completed lessons, advances the pointer, writes runs and awards clouds (`chinese`) in one transaction. Batch seconds are divided among lesson runs. Free practice and individual tracks in `ChineseCharsPracticeSession` use the same receipt. Standalone special exercises keep their own existing grading rules.
- **Practice rewards:** Version 5 drafts retain the pending count under `earnedMoons`. Only the acknowledged `source` and `amount` drive `PracticePetReward`. Replaying a previously paid moon receipt shows the original `english` currency.
- **Retry:** A completed draft keeps its start and finish times across midnight until acknowledged. The receipt key combines owner, practice scope and original start time. Free practice uses the same receipt and reward path without roadmap rows.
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
pnpm --filter @rosie/chinese enrich-card-phrases
python3 packages/chinese/scripts/enrich-card-phrases.py g1b g2a g2b --apply-report <已人审.json>
pnpm --filter @rosie/chinese verify-data
pnpm --filter @rosie/chinese generate-sql
```

Task-entry content blocks are generated by the web adapter from these existing book/data sources: passages, DB recognition characters and in-lesson pinyin, lesson words/recall phrases, poems and accumulation (including garden poems). Scoped poem details also support `/chinese/{bookSlug}/poems/{id}`. No automatic audio binding is inferred from matching titles; row resources may be maintained manually.

`WordFlashCard` 作为无持久化的词语卡从 barrel 导出。`CharWriter.characterData` 可注入本地笔顺数据（strokes/medians/radStrokes）。省略时使用 Hanzi Writer 加载器。作业内容 demo 使用此属性，不修改正式书写记录逻辑。

`CharWriter` 的笔迹、范字和 `StrokeDemo` 共用 1000 × 1000 田字格与 5% 留白。`useWritingQuiz` 由 Hanzi Writer 处理运笔和判定，抬笔后由 `WritingLayers` 原位绘制手写轨迹。撤销或从指定笔重写同步回退笔顺。带独立提交按钮的调用方使用 `onProgress` 接收当前草稿，其他练习在孩子点「写好了」后触发 `onQuizComplete`，避免纠正最后一笔时重复结算。普通笔顺页新字先演示，复习先独立写。

`onQuizComplete` 返回 `totalMistakes` 和 `assisted`。辅助练写计完成，不改变掌握度、错题状态、独立正确率和答对奖励。普通笔顺页可点「独立再写一次」开启新尝试。日常看拼写字按词结算，任一格用过辅助则整词只计练习。进度快照和计划记录的 `by_type` 用可选的 `practice` 单列辅助题数，`total` 和 `correct` 只含计分题。

笔顺演示、跟写、提示和逐笔对照共用 [笔画名称和核对记录](STROKE-NAMES.md)。维护脚本为 `scripts/generate-stroke-names.py`。未核定的笔画仅显示笔序。写偏的起笔提示不参与判分，未通过的红色轨迹保留到重试或撤销，不计入作答。

有明确穿插关系的横、竖由 `strokePlacement.ts` 根据已写笔迹平移当前笔的判定中线和提示，并核对实际交点。端点相接、缺笔、字形不匹配或交点不可靠时沿用原判定。原始笔迹和标准范字保持不变。每次错笔在原格慢放当前笔，计入 `strokeHint`，可手动重播。开启减少动态效果时自动提示为静态，仍可主动播放。重新落笔会中止演示。

个人朗读录音上传至百度网盘 `/airosie/project/record/chinese-reading-recordings`。读回放链接前由服务端核对录音记录所属用户。
