# Story 架构与数据约束

执行任务前重新打开下列当前文件；路径和结构可能继续演进，禁止只凭本文改代码。

## 数据与路由

- `packages/english/src/utils/story-types.ts`：`StorySeries` → `StoryVolume` → `StoryChapter`；chapter 含稳定 `key`、序号、标题、段落和章节 glossary。句子锚点由 `splitStorySentences` 生成 `{chapterKey}-sNNN`。
- `packages/english/src/utils/story-data.ts` 聚合编辑源 `storySeries`，仅供编写脚本和本地语料测试导入。中文经典分册 JSON 放在同目录的 `story-chinese-volumes/`，由 `story-chinese-classics.ts` 登记。章节摘要与正文分开，拼音按段落内 UTF-16 位置对齐。
- 系列和分册 slug 匹配 `^[a-z0-9-]{1,120}$`，章节 key 匹配 `^[a-zA-Z0-9_-]{1,120}$`。中文系列沿用 `zh-` 前缀，英文难词本在目录未加载时依此过滤。分册 slug 用于个人书签，避免跨系列重用。
- `apps/web/src/app/stories/[seriesSlug]/[volumeSlug]/[chapterKey]`：章节阅读；相邻层级分别为系列、分辑和 `full` 整辑连续阅读。
- `apps/web/src/lib/story-library.ts` 是服务端读取入口。书架、章节目录、音频对齐、同步和 AI catalog 均读取部署副本。English barrel 只导出所需类型、组件和工具，避免引入整套书稿。

## 版本与发布

- `scripts/tools/stories/pack-library.mjs` 将书稿与 `apps/web/public/story-timings/<系列>/<册>/` 的时间轴按册打包。保留源文件。录音或断句变化时，先更新受影响的 VTT。目录记录每册压缩文件的 SHA-256 版本。
- 单章正文随页面提供。整辑从书签章开始，通过需登录的 `/api/stories/chapter` 按需取章。缓存按账号、系列、册、章和版本隔离。版本冲突时重新打开书籍，避免混用不同版本的正文与时间轴。
- 如需备份，按[发布与恢复指南](../../../../scripts/tools/stories/README.md)核对目标项目，使用 `backup-library.mjs` 逐册回读校验后保存目录快照。仅服务端可访问的 `story_series` 和 `story_volumes` 保存网盘索引，不写正文或时间轴。恢复部署副本不会回写编辑源。

## 词汇与难点词

- 英文 `StoryReader` 从用户主动加载的词库或所选 CEFR 等级的已核验义项取得词条，以 `buildEntryMatchRegex` / `resolveMatchedWord` 匹配，再按 `(stage, unit, lesson, word)` 去重。
- 构造 chapter `ReadingPassage` 时使用 `stage: 'story'`、分辑标题作为 `unit`、chapter key 作为 `lesson`；这只是 PassageView 的故事来源标签，不是教材建模。
- `PassageView` 只接收该章命中词；`WordPopup` 显示词库来源与故事来源。不要传整书或整库，否则词卡导航会膨胀。
- 人工审阅章节 glossary。正文高亮排除与当前词库重复的条目，章节面板保留完整助读词表，可切换卡片和列表。

## 书签

- `StoryReader` 连续渲染段落和句子锚点，不做响应式分页。
- `useStoryReadingProgress` 按 `(user_id, volume_key)` upsert：保存起始章、首尾完整句的章内 index/text 和 `view_mode`。整辑视口可跨章，因此末句 index 不要求大于首句 index。
- 逐句阅读以当前高亮句为书签。恢复时先校验稳定 ID 对应文本，必要时以文本回退，并把首句滚到 sticky header 下方。保存只能由用户主动触发。

## 章节录音

- `storyContentKey(volume, chapter)` 形成 `volumeSlug:chapterKey`。scope 当前只能是 `chapter`。
- `useStoryRecordings` 先调用 `compressAudioToMp3`，再用其返回的真实 `blob/contentType` 决定扩展名。播放器目标为语音级 mono 32 kHz / 64 kbps MP3；转码失败时 helper 可返回原格式，禁止谎报 MP3。
- 每次保存生成独立 UUID。复用 `@rosie/core` 的 `uploadProjectMedia`、`signProjectMedia` 和 `removeProjectMedia`，文件位于百度网盘 `/airosie/project/record/english-story-recordings/` 下的用户目录。Supabase 的 `reading_recordings` 只存本人录音元数据，个人片段与公共朗读、书库备份分开。

## 集成点

- 首页「故事屋」进入 `/stories` 展示中英文 `StoryShelf`；Story 不进入教材计划、练习或 mastery。
- 新动态路由必须更新 `packages/ui/src/breadcrumb-map.ts` 的 label/labelMap。
- `apps/web/src/lib/ai-catalog-sync.ts` 当前逐章建立 `<english|chinese>:story:<series>:<volume>:<chapter>` 文档和章节 href；新增 Story 必须继续被聚合，除非当前架构已改变。
- 专项回归入口是 `apps/web/tests/english-story-reading.test.ts`；为新增分辑补层级、章节顺序、正文排除项、锚点和关键审计断言。
