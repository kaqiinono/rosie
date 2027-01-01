# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## 数据迁移执行偏好

当前任务需要 Supabase 数据或结构迁移时，由代理在同一任务中自动应用并核对结果。此操作已有用户授权，无需再次确认或交给用户手动执行。仅在遇到必须由用户处理的阻塞时请用户介入，并说明原因。

先从应用配置核对目标项目，再检查远端迁移历史和依赖。只应用当前任务所需且尚未执行的迁移，禁止使用 `--include-all` 强推。完成后读取远端迁移记录和相关结构或数据，按远端版本同步本地文件和状态文档。已应用的迁移只核对记录。数据库重置、破坏性操作和无关迁移另行授权。构建、测试仍由用户手动执行。

迁移 API 和 session pooler 的使用方法见 [Supabase 迁移指南](supabase/README.md#forward-migrations)。

For long-running, repeatable maintenance work (knowledge sync, catalog generation, audits, and
similar bulk jobs), prefer a resumable local CLI under `scripts/` over agent-driven manual loops.
Such scripts should be idempotent, observable, rate-limit aware, safe to rerun, and documented in
the owning package guide.

**Script placement:** `scripts/` root holds ONLY long-lived, reusable CLIs (referenced by npm
scripts, CI, skills, or docs) plus their companion data files (e.g. `grammar-page-map.json`).
Standalone tools may live in `scripts/tools/<category>/` alongside their usage guides.
One-off / temporary scripts (data fixes, diagnostics, migration patches, POCs, one-time SQL seeds)
go in `scripts/tmp/` and can be deleted at any time. When moving a script, update any references
and dirname-based root path resolution.

**Baidu share subtitles:** Run `python3 scripts/tools/movie/baidu-share-subtitles.py '<share URL>' '<code>'`
when asked to export subtitles from a single-video Baidu Netdisk share. See the
[movie tools guide](scripts/tools/movie/README.md).

## Monorepo layout

This repo is a **pnpm workspace + Turborepo**. There is exactly one deployable Next.js app
(single Vercel project / single domain); every subject module is its own package so it can be
worked on and type-checked in isolation. Each package has its own `AGENTS.md`.

```
apps/web/          # the Next.js app — ALL routes live here; Vercel Root Directory = apps/web
packages/
  core/      @rosie/core    — Supabase client, AuthContext, ImmersiveContext, shared types,
                              constants, masteryUtils, getWeekStart, confetti, nav/SW hooks
  ui/        @rosie/ui      — shared presentational components (buttons, chrome, backgrounds)
  rewards/   @rosie/rewards — four learning elements, balances, receipts and vouchers
  spirit-pets/ @rosie/spirit-pets — spirit catalog, growth, artwork, stories and feeding
  player/    @rosie/player  — content-agnostic playback engine + PlayerDock + media types
  calc/      @rosie/calc    — 口算
  math/      @rosie/math    — 人教版 lessons 12–44 + sea + catalog + quiz + weekly plan
  english/   @rosie/english — vocabulary (cards/quiz/spelling/weekly plan/mastery) + reading
                              + grammar (剑桥语法存 Supabase，厚海语法复用课文中的讲解与练习)
                              + writing (Write Source G1–G6、个人作品集、厚海写作接入)
  exams/     @rosie/exams   — 考一考：KET 内容/审核、练习模考、词汇补练与报告；API 由 web 承载
  audio/     @rosie/audio   — collections/favorites, /audio and /setting/audio
  chinese/   @rosie/chinese — 语文：生字认读/会写、古诗背诵、周计划（一下 / 二上 / 二下）
  ai/        @rosie/ai — RAG 知识库 + Rosie Agent（/ai、ingest、STT）
  tasks/     @rosie/tasks — 课程表、排课与课前提醒
  workbook/  @rosie/workbook — 练习册目录、版面、排期与进度计算
```

**Dependency DAG (no cycles):** everything → `core`. `ui`→rewards; `spirit-pets`→core,ui; `player` is standalone;
`math`→ui,rewards; `math-content`→math-kit,ui; `english`→player,ui,rewards; `chinese`→ui,rewards; `ai`→core,ui,player;
`audio`→english,player; `exams`→core,ui,player. A package must never import another subject module outside this DAG, and
`core`/`ui`/`rewards`/`player` never import a subject module.

**Imports & routes:** routes stay in `apps/web/src/app/**` and import the packages. Most
packages expose a **barrel** (`@rosie/english`, named exports). `@rosie/calc` page bodies are
imported by thin route shells via subpath (`@rosie/calc/pages/<name>`, exports map with
explicit `.tsx`). `@rosie/math` uses **deep subpaths** (`@rosie/math/components/lessonNN/...`)
because every lesson shares export names — this needs extensionless `exports` `"./*":"./src/*"`
plus a `paths` alias in BOTH `apps/web/tsconfig.json` and `packages/math/tsconfig.json` (see
`packages/math/AGENTS.md`). Inside a package, cross-file imports are **relative**. Packages are
wired into the app via `transpilePackages` in `apps/web/next.config.ts`.

**页面接入与组件复用**

- 当前操作中查看关联内容、参考资料或详情时，统一使用 `@rosie/ui` 的 `AppDialog presentation="bottom-drawer"`，不跳转页面或打开新标签。保留原页面的滚动位置、输入、答题和播放状态，关闭后将焦点还给触发控件。明确进入其他任务的导航入口仍使用正常路由。

- 应用界面、SVG、题号、标题和文本高亮统一使用 JSX。题库和编辑器保存的富文本只能通过 `@rosie/ui/RichText` 的题干或笔记模式显示。禁止直接写入 HTML、拼接界面字符串或使用 `srcDoc`。`pnpm lint:html` 扫描各应用与包的源码，随 lint 和 CI 执行。独立缓存恢复页保持脱离应用的文档响应。
- Rosie 自有界面必须优先使用 React 组件，由 Next.js 路由直接组合。独立 HTML 原型接入正式页或开发预览前，应先拆成组件。样式隔离使用作用域样式，按需加载使用现有的动态导入能力。
- 只有确实需要独立文档上下文时才使用 iframe，例如必须嵌入的外部服务、浏览器 PDF 预览或有明确隔离要求的内容。在调用处说明用途和组件方案无法满足的原因，按需开放 `sandbox` 与 `allow` 权限。需要跨窗口通信时，校验消息来源和结构，并限制传输的数据。
- 路由负责鉴权、数据接入、导航和页面组装。可复用视图通过明确的 TypeScript props 和回调接收数据与操作，相关状态和请求放在所属功能的 hook 或服务中，排期、计算等纯逻辑放在独立模块。正式页和预览页使用同一套视图，并各自提供数据和操作。
- 新建界面前先查所属功能或 `@rosie/ui` 是否有可复用组件。领域组件和逻辑放在所属包或功能目录，跨模块通用且与业务无关的展示组件放在 `@rosie/ui`。共享边界遵循上面的依赖图，优先用组合表达界面差异，避免重复实现和为假想用途提前抽象。

**Media note:** the reading pages build their own play queues via `@rosie/player`
directly. `@rosie/audio` consumes reading content one-way.

**Before extracting the next module, read [`docs/bug-report.md`](docs/bug-report.md)**
— the bugs/gotchas from this migration + a per-module extraction checklist. The most common
miss: every new `packages/<x>/src` with JSX needs an `@source` line in `globals.css`, or its
Tailwind classes won't be generated (a styling break that the build does NOT catch).

**Database migration history:** `supabase/migrations/` mirrors the hosted
Supabase migration history. Earlier files are archived in
`supabase/legacy-migrations/`; the former `public.schema_migrations` runner
is retired. Use `scripts/supabase-migrations.mjs` for remote migration
list/dry-run/push through the session pooler. See `supabase/README.md`.

**UI icons:** Prefer the project's Streamline Plump icons (`LearningIcon`) for colorful illustrations
and Lucide for line icons. Use other icon sources only when the project libraries cannot serve the task.
In `apps/web`, always import Lucide icons from `@rosie/ui`. If an icon is missing, add its named
re-export in `packages/ui/src/index.ts`. ESLint forbids direct imports of `lucide-react` and its subpaths.

**Visual guidelines:** the app follows the 「软糖贴纸」 visual language for a 7-year-old user — solid colors,
2px warm borders, flat bottom-edge shadows (`shadow-sticker*`), large radii, spring motion. Gradients, soft
blurred shadows (`shadow-sm/md/lg/xl`), glass blur and highlight layers are forbidden. Read
[`docs/visual-guidelines.md`](docs/visual-guidelines.md) before touching UI. `pnpm lint:visual` (part of
`pnpm lint` and CI) blocks new violations; legacy debt lives in `scripts/visual-style-baseline.json` and may only
shrink — never raise the baseline to get a change through. Cards/panels use `StickerCard` and tags use
Radix `Badge` (see the 场景→组件速查 table in the guide and `packages/ui/AGENTS.md`); hand-rolled card
class recipes are blocked by the `hand-card` rule, and hand-written native `<button>/<input>/<select>/<textarea>`
by the `native-control` rule (use `@rosie/ui/themes`; dark immersive areas wrap in `DarkScope`).

For Rosie artwork, illustrated entry cards, and mobile layout on the site and subject homepages,
follow [首页与模块首页的视觉规范](DESIGN.md#首页与模块首页的视觉规范).

**Styling ownership:** `apps/web/src/app/globals.css` holds ONLY global/shared styles — the Tailwind
import + `@source` scan list, theme tokens (`@theme`, design-token `:root`), shared `@keyframes`
exposed as `animate-*` utilities, and cross-package animations. **Module-specific CSS (custom
classes, module-scoped CSS vars, single-module keyframes) lives inside its own package** as a plain
`.css` file imported once from within the package (e.g. `packages/english/src/english.css` via
`index.ts`,
`packages/math/.../gong/gong.css` via `shared.tsx`). These plain CSS files are NOT Tailwind-processed
— Tailwind utility classes used by the components are still generated from `globals.css`'s `@source`.

## Commands

All commands run from the repo root; Turborepo fans them out across workspaces.

The web dev server writes to `apps/web/.next-dev`. Production build and preview share
`apps/web/.next`, so compiling while the dev server is open keeps their artifacts separate.
`pnpm dev` and `pnpm fresh` load the optional, gitignored `apps/web/.env.proxy.local`
at Node startup. The dev command explicitly enables `--use-env-proxy` on Node 24;
setting `NODE_USE_ENV_PROXY` only inside the env file does not reliably activate fetch proxying.
Set `HTTPS_PROXY` and `NO_PROXY` there. Restart the dev server after changing this file.

```bash
pnpm install                              # install all workspaces
pnpm dev                                  # dev server (turbo → web, Turbopack)
pnpm build                                # production build (turbo)
pnpm start                                # preview production build
pnpm lint                                 # lint all packages
pnpm lint:theme                           # reject accidental system-dark styles on light pages
pnpm lint:visual                          # reject new gradients / soft shadows / glass (docs/visual-guidelines.md)
pnpm typecheck                            # type-check all packages

# scoped to one module (the AI-context / fast-feedback win):
pnpm --filter @rosie/calc typecheck
pnpm --filter web build
```

No test suite gate is configured (Vitest exists under `apps/web/tests`). After any logic
change, run `pnpm lint`/`pnpm typecheck` to catch type errors. Before merging UI changes, run
`pnpm build` to confirm no TypeScript errors.

> **Keeping this file up to date:** When architecture, data flow, conventions, or tooling change, update AGENTS.md in the same commit. Module-specific guidance lives in that package's own AGENTS.md (e.g. `packages/calc/AGENTS.md`).

## Environment Variables

### Baidu Netdisk OAuth

`/setting` does not show personal Netdisk authorization. Signed-in users access shared
course resources without binding a Baidu account. The existing personal API
`POST /api/baidu/oauth/personal/start` and its credentials remain available in the backend;
the callback stores credentials by the verified initiator's user ID in
`baidu_user_oauth_credentials`. Admins manage the shared course and materials account
at `/admin/sync` through `POST /api/baidu/oauth/start`.
Both flows use a ten-minute, single-use state whose hash binds the target and initiator. Configure
`BAIDU_APP_KEY`, `BAIDU_SECRET_KEY`, `BAIDU_REDIRECT_URI` and the existing
`SUPABASE_SERVICE_ROLE_KEY`. The state table and both credential tables are
service-role-only, with no browser grants or RLS policies. New shared course media files belong on Baidu Netdisk. Supabase stores binding metadata. Project file routing and the Storage cutover are documented in [docs/project-file-storage.md](docs/project-file-storage.md). Legacy textbook narration maps keys such as
`5a-u3l1` to `/airosie/english/audio/5A/U3L1.mp3`. Authenticated audio-session POST establishes
an HttpOnly cookie; each audio stream validates its Supabase session and supports Range requests,
with project narration fallback from Baidu. Token refresh uses a database lease and compare-and-set persistence;
legacy shared credentials acquire their missing account identity on first use through Baidu
identity verification and a version-guarded update. Math replay checks this at session creation.
Ambiguous refresh failures require administrator reauthorization. Proxy audio is excluded from SW
caching. See `docs/baidu-oauth.md` for migrations, setup and manual verification.

The shared authorization card shows stored expiry and the last explicit online check.
Admin-only GET `/api/baidu/oauth/status` reads metadata; POST checks the live Baidu account
and uses the existing refresh lease when needed. Neither returns tokens. Resource failures
distinguish missing authorization, rejected authorization, uncertain refresh, and temporary
unavailability. Core owns their public error messages and same-origin media probes.

Each math lesson may publish one authorized Baidu directory. In `/admin/sync`, choosing a bookmarked directory
loads its direct MP4 inventory. Admins can refresh it after changing files. Saving the whole lesson atomically publishes its
real problem IDs and exact Baidu file IDs. Each file is unique per shared account across lessons.
Student replay controls read only published IDs. The authenticated media route resolves
the binding and checks the live file's parent directory before streaming. Migration
`20261101033221_manual_math_replay_bindings.sql` preserves unique legacy mappings from the old
lesson catalog and the frozen question-bank index. Requires the directory bookmarks migration first.
See `packages/math-kit/AGENTS.md` and `docs/baidu-oauth.md`.

Required for Supabase auth and cloud sync:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_APP_URL=       # production origin, used for password recovery redirects
```

Admin pages and shared-curriculum mutations require `app_metadata.role = "admin"`. During the
initial rollout, server API checks may additionally use comma-separated `ADMIN_USER_IDS` or
`ADMIN_EMAILS`; RLS always treats `app_metadata` as the authoritative role source.

Promote the initial parent account with the service-role Admin API (or Dashboard SQL) by setting
`raw_app_meta_data.role` to `admin`, then sign out and back in so the JWT contains the new claim.

Without these, auth will fail. The app requires login — there is no guest mode.

Optional (enables the word-library auto-fill feature in `/admin/words` and RAG / AI 助手 at `/ai` — OpenAI-compatible，如百炼）:

```
AI_EMBED_API_KEY=
AI_EMBED_BASE_URL=   # 业务空间 compatible-mode/v1
AI_EMBED_MODEL=      # optional embedding model（如 text-embedding-v4）
AI_EMBED_DIMENSIONS=1536
AI_CHAT_MODEL=       # 填词服务的备用模型配置（默认 qwen-plus）
AI_STT_MODEL=        # optional, defaults to whisper-1
ZHIPU_API_KEY=       # 智谱标准 API Key，服务端用于实时对话、英语写作教练、练习册、看图写话、难词本和故事屋英文查词
AI_CHAT_DAILY_LIMIT=100  # 实时对话、英语写作教练、练习册和看图写话共享每账号每日限额，0 关闭这些模型调用
```

`/api/ai/chat` 与 `/api/ai/writing-coach` 共用 `apps/web/src/lib/ai-daily-limit.ts`，
固定用智谱 `glm-4.7-flash`，不自动切换模型。语文基础讲解随项目保存。
写作反馈记录在个人作文本里，未创建对话，故不计入后台对话统计。
`/dev-preview/workbook` 的三页样板在浏览器内暂存。首笔停顿后通过独立 Worker 加载
`apps/web/public/workbook-ocr/v1/` 的 PP-OCRv6 Small 与 ONNX Runtime Web。仅缓存模型、
字典和 WASM。单格、整词和轨迹识别只接收笔迹，判题规则不参与候选生成。非阅读汉字格在本机另用参考字核对原笔迹的字形、笔次与方向。资源更新见
[练习册 OCR 说明](apps/web/src/components/workbook-preview/OCR.md)。系统自动交叉核验。只有主动检查或批改时，
需要补认的格子才通过鉴权的 `/api/ai/workbook` 分题发送编号笔迹图给 `glm-4.6v-flash`，
不附题面、答案或本地转录。开放题另用 `glm-4.7-flash` 评阅作答文字。每次模型请求单独
占用上述共享额度，不写入对话或正式成绩，无付费后备。识别冲突需确认，未判定的题不计分。
管理后台的「AI 用量」展示近 7 天对话统计。缓存、限额与失败处理见 `packages/ai/AGENTS.md`。
填词可单独设置 `AI_WORD_ENRICH_MODEL` / `AI_WORD_ENRICH_API_KEY` / `AI_WORD_ENRICH_BASE_URL`。
填词未设置专用密钥和地址时依次使用 `AI_CHAT_*` 和 `AI_EMBED_*`。

For authenticated English card lookups (`/api/word-enrich?purpose=story-dictionary`),
set `ZHIPU_API_KEY` in `apps/web/.env.local` and separately in the deployment environment.
The route tries `glm-4.7-flash` first, then the configured word enrichment provider
(default `qwen-plus`, potentially billable). Missing keys skip the corresponding provider.
Admin auto-fill only uses the configured word enrichment provider. If no provider is
configured, the route returns 503. Clients fall back to dictionaryapi.dev for English
definitions and pronunciation when AI lookup is unavailable.

`SUPABASE_SERVICE_ROLE_KEY` is also required for `/api/ai/knowledge/ingest` and catalog sync CLI (`pnpm ai:sync-catalog`). Embeddings and STT retain their own credentials and billing. The Chinese textbook explanation path does not require an embedding.

Optional for admin vocabulary photo matching at `/api/word-image`:

```
PEXELS_API_KEY=
ZHIPU_API_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Keep all three keys server-only. Matching requires all three. Manual upload and clear
work without the Pexels and Zhipu keys. `SUPABASE_SERVICE_ROLE_KEY` is also used by
`/api/forgot-password`.

API rate limiting uses `public.check_api_rate_limit` from migration `0006` with service-role-only
execution. Middleware stores only a SHA-256 identity hash and falls back to an instance-local
counter if the RPC is temporarily unavailable. The RPC request and response body share a 1.5-second
timeout. Failures open a 30-second per-instance cooldown; subsequent requests use local limiting,
and only one recovery probe is allowed after the cooldown before distributed limiting resumes.

Locally, env lives in `apps/web/.env.local` (moved there with the app in the monorepo migration).

## Deploying to Vercel

One Vercel project, one domain. Because the Next.js app lives in `apps/web` (not the repo
root), the project's **Root Directory must be set to `apps/web`** (Settings → General → Root
Directory). Keep **"Include files outside of the Root Directory in the Build Step"** enabled
(default) so the build can reach `packages/*` and the workspace root (`pnpm-workspace.yaml`,
`pnpm-lock.yaml`). That's the only manual setting.

Everything else is handled in-repo: `apps/web/vercel.json` (read from the Root Directory) pins
`framework: nextjs`, `installCommand: pnpm install`, `buildCommand: next build`, plus the SW/PWA
cache headers and rewrites; Vercel auto-detects pnpm from the root lockfile + `packageManager`.
The `@rosie/*` packages compile via `transpilePackages` in `apps/web/next.config.ts`. Production
env vars (`NEXT_PUBLIC_SUPABASE_*`, optional `AI_EMBED_*`) live in Vercel and are
unaffected by the migration. Optional: enable Turborepo Remote Caching (Vercel detects
`turbo.json`) to skip unchanged-package rebuilds.

## Architecture

This is a Next.js 15 App Router PWA for elementary school math and English learning, targeting a single child (Rosie). **Login is required** — Supabase is the sole data store. The app is almost entirely client-side with SSG; server Route Handlers include `word-enrich` (百炼填词) and `/api/ai/*` (RAG 助手).

### Settings and Admin (`/setting`, `/admin`)

`/setting` is the signed-in user's configuration hub. It shows personal configuration cards to
every authenticated user (calc settings, learning plans, stars/vouchers, media collections) and
also shows the global configuration section when `app_metadata.role = "admin"`. Personal detail
routes live under `/setting/**` and always operate on the current `user.id`.

`/admin/**` is reserved for global management and remains wrapped by `AdminGuard`. The account
button in `AccountBar` opens the account switcher with a link to `/setting`. Legacy personal `/admin/calc`, `/admin/awards`, and
`/admin/plans/**` URLs redirect to their `/setting/**` equivalents.

Global admin sub-pages include:

- `/admin/tools/audio-alignment` — annotate existing Story narration, textbook narration and
  bound textbook listening audio. Each confirmed mark takes effect immediately. The
  `20261125083627_audio_alignment` migration stores the current marks per track. The reading
  API serves WebVTT for Story and interval data for textbook reading. Existing timing data
  is brought in on the first save for a track.

- `/admin/sync` — shared Baidu authorization, account-scoped directory bookmarks and read-only file browsing,
  on-demand 路径 / 数学 / 英语 panels, per-lesson math replay and English lesson audio bindings. Under 英语 → Story, admins select an English series and book to bind one full-book recording and one recording per chapter. Directory APIs require an administrator.
  Shared callbacks return here. Legacy personal callbacks still return to `/setting`, which no longer displays a Netdisk card.
  电影剧场 saves one media directory per shared Baidu account and scans it and its descendants for unbound videos.
  MP4, MKV and RMVB drafts
  bind the video's actual containing directory and its selected subtitle files. See [Baidu OAuth](docs/baidu-oauth.md#电影剧场媒体目录).
  The theater subtitle editor saves per-language text, split, merge, insert and delete revisions
  in the existing versioned batch. Playback reads pending revisions immediately. Administrators
  sync the batch to the bound subtitle files when ready.
  An optional same-directory MP3, M4A or AAC track can be selected on creation or edited on an existing film.
  The player keeps internal audio as the automatic default and uses the external track when it can determine
  that the current video source lacks usable audio. Manual selection is available on films with a bound track.
  `TheaterPlayer` owns playback and source changes. `TheaterCaptionTracks` manages WebVTT tracks
  and their object URLs. `TheaterPlaybackSettings` presents caption, playback rate and audio controls.
  Migration `20261125105801_theater_external_audio.sql` is applied to `rosie-tokyo`.
  Rebinding a film validates its selected sources and saves them on the existing film as a draft.
  Moving a film out of the catalog archives its row and releases the video binding while retaining
  learning records and Baidu files. See [the theater binding workflow](docs/baidu-oauth.md#电影剧场媒体目录).
  The theater shelf supports collections with ordered seasons and numeric episode positions.
  Movie series use the same ordered bindings and keep each film's title on the shelf's
  resume ticket and in the collection. TV series retain season and episode labels.
  The authenticated shelf response includes the current viewer's saved standalone positions and
  the most recently watched on-shelf film or published episode with a positive saved position.
  Collection and season data are service-role-only. The Bluey importer validates the
  existing video and English subtitle pairs in their Baidu directories and stages all five
  seasons. The publication RPC releases the collection and its episodes together.

- `/admin/awards` — stars & voucher management (was previously at `/admin`)
- `/admin/users` — account management plus per-user parent PIN reset. Parent PIN hashes live in
  server-only `user_parent_pins`; missing rows use the default PIN `666666`. On `/setting/awards`,
spending is unrestricted while manual star grants and free vouchers require admin status or
successful server-side verification of the current user's parent PIN.

`/setting/calc` manages named口算策略. A user may create multiple strategies, but at most one is
enabled; that enabled row is the default used by normal口算 and direct entry from 今日计划.
- `/admin/words` — word-library (vocabulary) CRUD: stage = 词库, per-row add/edit/delete, single add (with AI auto-fill), and batch add (xlsx upload + paste). Uses `useWordData`'s per-row mutations (`addWords`/`updateWord`/`deleteWord`/`deleteStage`/`renameStage`), NOT the destructive `upsertByStage`.
- `/admin/word-images` — 管理员补齐缺图或逐词换图。服务端从 `vocabulary_positions` 读取中英文释义和例句，
  用 `glm-4.7-flash` 生成搜索词，手动改词时首轮优先用指定词。每轮从 Pexels 取最多 8 张候选，
  将候选预览和词义交给 `glm-4.6v-flash`，只保存通过儿童适宜性筛选且至少 80 分的最高分图片。
  无合格项时换词重搜一次，仍无匹配则保留原图并在本次页面标记待人工处理。无付费后备。
  配图沿用管理接口限流，不占用学习对话额度。人工上传的图片不参与自动替换，包括强制批量操作。
  选图前读取版本号，写入时校验，图片存共享网盘 `word-images`。
- `/admin/word-audit` — read-only data audit
- `/admin/english/writing-coach` — manual assessment of the writing coach on fixed G1–G6
  samples. Only an explicit run uses the administrator's shared AI allowance.
  The admin API reserves each sample version per administrator before calling GLM
  and keeps evaluation history separate from student manuscripts.
  See the [review guide](packages/english/WRITING-COACH-SAMPLES.md).
- `/admin/plans` — plan hub (math, English, Chinese roadmap plans)

The home 故事屋 card opens `/stories`, the shared Chinese and English story shelf. Legacy English reading story links redirect there.
Story pages, saved-word titles, audio alignment, sync and the AI catalog use
`apps/web/src/lib/story-library.ts`. The deployed catalog and per-volume gzip files
live under `apps/web/story-library/`. Baidu stores versioned backups. The two service-only
Supabase tables index verified copies. Repack edited books and timings before deployment.
See [story packaging and recovery](scripts/tools/stories/README.md).

### Subject modules — read the package AGENTS.md, not here

语文模块各年级、各册统一以最新版统编语文教材为准。新增、导入、修订和筛选教学内容时均不得沿用旧版教材的内容或课次编排。版本核对规则见 [语文模块指南](packages/chinese/AGENTS.md#教材版本)。

语文各册首页的「我的收藏」支持跨册选题加练。语文包管理账号收藏和独立练习，Web 负责接入练习册原题。加练与正式练习共用上海日期下的同题奖励，不推进原计划。见 `packages/chinese/AGENTS.md`。

语文各册的「专项练习」支持单元多选、分题型进度、词语和诗文多格默写、设备端识别和家长 PIN 批改。题库、去重和作答存储见 `packages/chinese/AGENTS.md`。

二上「专项练习」默认打开专项练习册。八项手写、十项综合练习和看图写话按专项续练，题卡支持跳题、指定范围加练和新一轮。原多选与建计划入口在「自定义练习」，旧自测题单保留。综合练习与全册总结共用十类目录。手写与自测按实际书写要求共享已练标记，成绩和批改分开。旧期末入口转到全册总结。Web 路由将每日练词位传给语文包，练习册与语文共用 `@rosie/chinese/daily-word-scope` 逐字判断书写范围。题库、错题与进度见 `packages/chinese/AGENTS.md`。

二上看图写话按双阶练习原卷收录 1 道示范和 14 道四幅图练习。默认作文格逐字本机识别，支持标点快捷栏、拍照和键盘输入。`/api/chinese/picture-writing` 按账号读写作品。照片存共享网盘私有目录，作品文字和批改记录存 Supabase。照片识别和看图批改由学生主动发起，分别计入共享 AI 额度。本地手写识别不占额度。

二上看图写话、分项自测阅读简答和语文练习册的分格手写、造句及阅读手写题可通过 `/api/chinese/parent-reviews` 提交原稿。专项练习的「家长批改」用家长 PIN 核对、评阅和按需调用 AI。孩子在「批改与订正」查看原稿、评语和订正记录。

语文「单元总结」中的「整册审核」由管理员直接进入，无需家长 PIN。可跨单元批量通过或移出听写。审核版本、归档范围和学生端过滤见 `packages/chinese/AGENTS.md`。

Each subject module is its own package with an authoritative in-package `AGENTS.md`. To work on a
module, **read that package's AGENTS.md** (scoped, up to date) instead of relying on this file:

| Module | Package           | Routes                                      | Guide                         |
| ------ | ----------------- | ------------------------------------------- | ----------------------------- |
| 口算   | `@rosie/calc`     | `apps/web/src/app/calc/**` (thin shells)    | `packages/calc/AGENTS.md`     |
| 数学   | `@rosie/math`     | `apps/web/src/app/math/**`                  | `packages/math/AGENTS.md`     |
| 英语   | `@rosie/english`  | `apps/web/src/app/english/**`               | `packages/english/AGENTS.md`  |
| 考试   | `@rosie/exams`    | `apps/web/src/app/exams/**`, `/admin/exams` | `packages/exams/AGENTS.md`    |
| 音频   | `@rosie/audio`    | `/audio`, `/setting/audio` | `packages/audio/AGENTS.md`    |

Shared foundations: `@rosie/core` (Supabase, contexts, types, constants, utils), `@rosie/ui`,
`@rosie/rewards` (stars/wallet/vouchers), `@rosie/player` (playback engine + `PlayerDock`).
`@rosie/tasks` reads owner-scoped timetable data through core. See `packages/tasks/AGENTS.md`.
Adding a new math lesson is a guided flow — see `.Codex/skills/add-lesson` + `docs/add-new-lesson.md`.

Math plans at `/setting/plans/math` use the plan UUID for editing, practice and offline settlement.
Multiple regular plans and one active random plan can share a day. See [the math plan rules](packages/math/AGENTS.md#数学计划).

### 练习册

`/workbook` 与 `/admin/workbook` 使用 [练习册指南](packages/workbook/AGENTS.md) 和 [导入工具](scripts/tools/workbook/README.md)。
练习册按年级上下册、学科和专项组织。导入清单配置默认册次和专项例外，重新归类保留页键、进度和排期。
正式页与预览直接进入当前题。原卷只读，进度、选写设置与整页批改在题卡内。正式页自动保存个人进度。
阅读作答和分区题图需要在题卡内按页授权，主动检查时才可能发给智谱，沿用共享额度。
题图通过 `/api/workbook/page` 鉴权读取部署副本，原件和发布快照存共享网盘。书架统一直接开始或续练，停止新增排期。今日计划和作业看板按页显示已有排期与完成状态。
二上单元词语按原卷完整收录。阅读理解按篇合并跨页题，使用同一套练习册进度保存选项、笔迹和原文画线。导入清单及参考答案规则见练习册指南。
二上语文《日积月累专项训练》按八个单元整理原题、变式和拓展，另有跨单元辨析和五套模拟卷。题目按原下标保存，报告按首次作答统计，复习推荐不写入排期。详见练习册指南。
二上数学《数学错题专项巩固》提供基础、变体、混合练习和综合试卷。学习报告按题号去重统计首答、覆盖和订正。题序和判分规则见练习册指南。
数学练习册的草稿按题随练习册进度保存，复用数学画板的复制题图和标记工具。数学课程和计划的草稿仍按各自的练习记录保存。

### 灵宠与学习奖励

语文和数学的 `PracticeCompanion` 接收当前练习的已确认回执，按 `actual_gain` 展示本轮经验。数学练习册的客观题由 `/api/workbook/math` 复核，与保存进度一起结算。见 `packages/workbook/AGENTS.md`。

练习奖励按实际到账自动计入灵宠成长，四科元素保留，青龙每天前 40 朵云按 1:1 加经验，之后减半，白泽直接分享青龙实际增量的 25%。其他成长和分享仍按每天前 10 EXP 全额、之后减半、最高 15 EXP 处理。结果页读取服务端 dailyGain，禁止按本轮奖励反推实际到账。九尾狐按已结算的专注和计时作业番茄成长。饱腹、灵力和退化在服务端按上海日期处理。小铺与灵宝阁继续使用同一个币钱包，家长在 `/setting/spirit-pets` 设置假期保护和消费规则。详见 [灵宠指南](packages/spirit-pets/AGENTS.md)。

### English writing

`/english/writing` uses the writing workspace in `@rosie/english`. G1 through G6 each have a
36-week daily course with project-level progress in the existing private manuscript.
Daily lessons include local hints and optional, authenticated feedback. The web route
resolves lesson criteria and validates GLM's selections against the submitted text.
Write Source genre lessons and independent prompts share the same editor as 厚海
reading assignments. Supabase stores private drafts and finished works through a versioned save function. See
[the writing guide](packages/english/AGENTS.md#english-writing).

`/setting/plans/writing` schedules one Write Source grade per owner and Shanghai week.
The homepage and writing workspace count saved lessons of the planned grade,
including multiple lessons on one day. The daily card opens the selected grade's
next lesson. The week card keeps the planned grade visible.
Writing plans are independent of word plans and homework bindings. The English package
also owns genre-specific help choices, delayed prompts, independent challenges and family reports.
English Story and textbook readers can save sentences to the owner's writing notebook.
The creation tab manages those notes and one private, versioned book layout per account.

### Shared English vocabulary

English word plans share `weekly_plans`. The `plan_kind` column distinguishes a one-day
assignment from a multi-day plan. Date-based reads prefer the daily assignment, and explicitly
bound homework keeps its plan ID and date. See `packages/english/AGENTS.md`.
Configured plans keep all required words on each scheduled day and allocate preview words
once by the confirmed lesson quotas. The saved assignment is shared by the plan, homework,
and offline practice. Question mode and word-level progress live in the existing plan JSON.
`WeeklyPlanSession` owns practice state and persistence. `WeeklyPlanDayGrid` shows the day
selection and cumulative word counts, and `WeeklyPlanActions` presents the practice options.

English course positions, including 厚海, retain their IDs and link to shared headwords,
verified senses, usage and spelling groups. The admin and vocabulary import entry points use
the catalog RPCs. The new skill progress and source receipts are installed by the two
`shared_english_vocabulary` migrations. See [the migration and import guide](packages/english/SHARED-VOCABULARY.md).
Single-entry spelling corrections that change the headword archive the old position and
rebind plan keys in the same transaction. See [后台纠错](packages/english/SHARED-VOCABULARY.md#后台纠错).
「我的超能力」at `/superpowers` offers a KET/PET/FCE reading vocabulary assessment.
Its service-only, owner-scoped attempts and reviewed banks use the vocabulary assessment migration.
During the assessment, the seen-words list shows each saved answer's English definition and result.
Publication and calibration use the [assessment workflow](packages/english/SHARED-VOCABULARY.md#词汇量测评).

The `/superpowers` reading assessment can retain a V1 fixed-bank answer sheet alongside
a V2 frequency-band pilot. The English package owns selection and scoring, the web API
owns owner-scoped persistence and pilot access. See [the pilot contract](packages/english/SHARED-VOCABULARY.md#v2-个人试测接入).

### 考一考

`/admin/exams/images` provides a source-page crop task workspace. Temporary originals are
admin-only in the Baidu project folder; finished crops upload to the exam media directory
and bind to the draft's image slot with version checks and idempotent receipts. Deleting an
authoring task cleans unused originals while preserving electronic questions, finished images
and bindings. Cleanup protects published/current content and historical attempt references.
See `docs/exams-image-workbench.md` for configuration, applied migrations and manual acceptance.

`@rosie/exams` owns versioned KET content, complete-group practice, mock attempts,
submitted-scope review, parent/admin assessment, independent vocabulary review and reports.
The web app owns every route and server adapter. `/exams/ket` resumes mock exams on each
paper card. `/exams/ket/practice` shows saved progress and resumes each complete group.
`/exams/reports` shows learning reports. `/admin/exams` manages exam content and publication, and
`/admin/exams/attempts` requires an explicit target user. First publication checks required
questions, answers and media. Published content edits switch the student catalog atomically.
The `/admin/sync` exam panel saves the authorized Baidu listening directory on selection.
The server validates selected files and reads listening durations before binding them across versions of
the same paper. The editor shows publication results at the header. All private APIs use no-store
responses and SW NetworkOnly rules.

Draft and publication edits use version checks and server audit records. Attempts freeze
content/media revisions, register material-family exposure before disclosure, and persist
answers, timing and operation receipts through service-only RPCs. Mock timeout freezes the
last saved answers; listening uses the reviewed finite program with an exclusive player lease
and recorded technical interruptions. Opening or starting an exam uses recorded bindings and
durations. The media proxy authorizes actual playback requests. PIN authorization opens only the current speaking
Part script for ten minutes. Private recordings are stored in Baidu under `/airosie/project/record`. Playback and manual assessment history remain owner-scoped; ungraded writing/speaking is pending, not zero. Optional reflection reasons
are stored separately and never inferred from skill tags or used to change scores.

Vocabulary links use canonical `word_entries.id` plus validated snapshots. An app-layer
bridge joins exams and English; exams never imports English. Exam word-review batches and
new-material application evidence do not write mastery, Boss, plans or rewards. Reports
separate first independent/new-material evidence from help, repeated work and interruptions.
The service-only `read_exam_report_context` RPC aggregates historical attempt and exposure
data for the requested owner and returns eligible manual reviews in one report-window query.

The seven local exam migrations, source bundles, importer and runtime source are written;
the user subsequently authorized and completed the seven hosted migrations through this task.
Both full papers and both Trainer training bundles are now imported as drafts with private
solutions; extraction samples remain unimported. Image binding is handled by the crop workbench;
audio binding remains manual. Publication and
application runtime checks remain unexecuted. See
`docs/exams-environment-status.md` for the applied versions and configuration record.
Real authoring bundles in `packages/exams/source-data` stay outside browser imports. Media,
source/solution review and real vocabulary links must be completed before explicit publication.
See `packages/exams/AGENTS.md`, `docs/exams-manual-acceptance.md` and the exam handoff for
current contracts, content gaps and the manual acceptance sequence.

### Practice entry management

Today-plan completion and homework check-ins share the existing time-tree revision.
After a persisted daily goal, subjects call `notifyPlanCompletion` in core. The web app
coalesces notifications, manual check-ins and same-day offline sync in `planSync.ts`.
The server reads progress for bound subjects and applies only the matching day's open
board units. Manual credit affects the plan display only. See `packages/tasks/AGENTS.md`.

Homework course selection supports progression stored in the existing binding JSON:
enabled by default on saving the new settings, daily, weekly on a chosen weekday, or once per homework
occurrence following its recurrence schedule. Homework mode freezes its schedule in the binding and
shares period calculation with generation; split/flower sessions and rescheduling never advance it again.
Weekday-only daily work skips weekends. New occurrences freeze their course at generation; completion and
makeup never advance these snapshots. Legacy unsaved bindings retain their completion cursor.
See `packages/tasks/AGENTS.md` and `docs/task-practice-entries.md`.

`/setting/task-entries` manages owner-scoped named links and full ordered parameter lists. Homework
selects only an entry and start row; immutable bindings and per-occurrence snapshots protect ongoing
work from catalog edits. Garden revision commits advance each whole homework occurrence once.
Web owns subject catalog adapters. Opening `/setting/task-entries` loads the saved list only. Preset creation and refresh, including English reading and grammar, run when the user clicks 内容预设.
See `docs/task-practice-entries.md`; migrations `20261113160000_task_practice_entries.sql` and `20261115104405_apply_task_practice_presets.sql` are required.

### Tomato timer

`/tomato` and `/dev-preview/tomato` compose the same React timer under `apps/web/src/components/tomato/`.
Render timer controls, dialogs and the mascot in JSX. `useTomatoTimer` owns actions, audio and
deadline recovery. `timerEngine.ts` handles round transitions and rewards on fresh state drafts.
Clock components refresh the display independently of persistence.
The formal route saves timer, task and reward snapshots in owner-scoped `tomato_timer_sessions`
with revision checks. The compact preview runs with a temporary session.

On `/tomato`, `useTomatoHomework` reads the same today's assignments and scheduled units as
the homework checklist. Both use `useTimeTree`, the server clock and the shared `StepPanel`
for completion. A paused step holds the active slot. The server moves its effective start
forward by the pause duration on resume or settlement so only focused time earns rewards.
Tabs broadcast account-scoped revisions and refresh the authenticated scene. Homework receipts
contribute to the displayed daily tomato count and never enter `tomato_timer_sessions`.
The growth diary merges positive homework receipts by step ID with custom timer sessions for
the latest 80 focus entries. It counts unique Beijing dates across both sources, including
older check-in dates loaded on demand through the owner-scoped `/api/time-tree?focusBefore=YYYY-MM-DD`.
Only the existing wallet and custom daily stats supply totals. The merged list never grants rewards.

### Lucky wheel

`/draw`, `/dev-preview/draw` and life-tree blind boxes compose the React renderer under
`apps/web/src/components/draw-wheel/`. React owns the stage, workshop, result dialog and mascot. `wheelSession.ts` coordinates the
server receipt, frozen spin layout, Canvas animation and audio. The preview uses an in-memory sample pool. The formal
workshop, weighted server draws, preferences and history share the existing reward/penalty catalog
with life-tree blind boxes. Entries are repeatable; optional no-repeat disables them.
Fulfilment retains entries. Tree reservations protect edits and are released on redemption.
The service-only workshop RPC uses pool locks, catalog revisions and operation receipts.
`draw_workshop` is a user session store; no persistent business state is stored locally.
Migration `20261114122234_draw_wheel_workshop` is applied to the hosted database. See
`packages/rewards/AGENTS.md` and `docs/draw-wheel.md` for contracts and manual acceptance.

### Life tree

The play bubble shares the life-tree scene. Homework completion awards and the account play timer use existing row-commit receipts. The homework availability label reads course and travel intervals clipped to the Beijing evening window. See [the play rules](tree.md#收获与家庭预算).

`/dev-preview/time-tree-bubbles` previews the academic and play bubbles. The live scene
passes each step's priority and estimated minutes to its academic bubble. Pending bubbles use an 80px
diameter and a title of at most four characters. Running bubbles use 96px. A segmented
inner arc shows priority and duration. The live scene ranks eligible bubbles by task state,
urgency and priority. The fishbowl toggles between the normal queue and all eligible bubbles on one screen.
Released bubbles shrink to fit, down to 44px, then share space with stationary overlapping rims.
Date labels open task lists. See `tree.md`.

The row-storage release of `/api/time-tree` requires migration `20261119121651_time_tree_row_storage`
and protocol 2 together. Bubbles use owner-scoped step rows, practice cursors use binding rows,
and fruit, diary and tomato spending use individual object rows. The scene and dated history use
separate projections. Commands return idempotent deltas. See the cutover, rollback and latency
acceptance instructions in [tree.md](tree.md#生命树分行存储与切换).

The first scene, polling, history and retry read saved data. Supabase Cron dispatches daily
Beijing-date rollover and pending homework changes to the authenticated
maintenance endpoint. Template saves also request an owner-scoped sync. See the migration and
Vault configuration in [tree.md](tree.md#凌晨结算与排期更新).

Academic weekly, biweekly and three-weekly homework can count repetitions or require completion of a frozen lesson checklist. Course advancement is independent of the completion target. The nullable `task_homework.completion_mode` preserves legacy configurations. See `packages/tasks/AGENTS.md` and `tree.md`. Migration `20261128004743_periodic_homework_completion` is applied to rosie-tokyo.

Legacy weekly academic assignments use one occurrence per configured week. Estimated minutes are the total weekly goal, and homework-based course progression groups the configured batches in that occurrence. Users choose when and how often to save progress. Normal sync consolidates open current/future weekly work and carries forward flowers already earned. Biweekly and three-weekly academic assignments still use per-occurrence flower collection. A versioned garden commit stores each session and its rewards. See `tree.md` and `packages/tasks/AGENTS.md`.

Biweekly and three-weekly academic assignments share one bubble per cycle, keep each occurrence's availability date, and carry unfinished work onto the nearest available date after rollover. Flowers belong to the assigned leaf for fixed tasks and the actual completion date for cycles. A leaf settles as soon as its fixed academic tasks are complete. The cycle projections require migration `20261120153920_time_tree_multiweek_cycle_bubbles`, applied to `rosie-tokyo`.

Daily homework supports an owner-saved `include_weekends` option, defaulting off for new definitions
and remaining on for existing definitions. Migration `20261115104319_task_homework_include_weekends.sql`
is applied to the hosted database (2026-11-15). Garden sync excludes untouched current/future
weekend occurrences into a reversible holding list; history and work already started are preserved.
See `packages/tasks/AGENTS.md` for the persistence and manual acceptance contract.

Date labels on `/time-tree` open task lists with progress and status, including grouped historical
dates. Past tasks support makeup work and future scheduled tasks support early execution without
changing their planned date. Only manually started future tasks enter the bubble queue. The shared
StepPanel and server engine apply this behavior to homework views as well; practice binding keeps
its existing active-occurrence guard. Date-list cards start collapsed. Today’s list accepts one-off custom crown bubbles with zero duration and same-day life-bubble completion and expiry. Lists show saved learning content, task instructions and
occurrence notes. Unbound pending tasks use read-only previews from the homework session cache
and garden cursor; browsing does not bind or advance practice. See `tree.md`.

The life tree header can minimize the page to a draggable launcher above the AI assistant.
Minimizing returns home, and the launcher stays available during navigation until the tree
reopens. Both launchers share the core drag hook and save their positions independently.
The life-tree launcher retains the screen wake lock during the active homework's same-site practice
navigation and releases it at completion, countdown expiry or outside the tree and that practice route.

`/time-tree`, the execution list at `/tasks/homework` and the homework view of `/today/calendar`
share the account's versioned Supabase garden via `POST /api/time-tree`. The route derives the
owner and timestamps on the server, snapshots homework occurrences, and atomically commits
timing, rewards and blind-box reservations. Completion always grants uncapped base sunlight and water;
early timed completion doubles both. The life tree shows a three-second reward toast at the top. API responses
provide server time for client countdown calibration. The life tree places a separate tomato card
beside the homework drawer. Homework starts five-minute rounds. Timed completion records one tomato
per planned round. Tomato rewards double when recorded elapsed time is at least half the plan and below the full planned duration, including direct completion with recorded elapsed time. Flexible flower assignments record
tomatoes only when the entire assignment is complete. The tomato wallet initializes from saved
homework receipts and defaults to 10 tomatoes per gem and 100 per blind-box draw. Each gem and
the blind box have separate PIN-protected prices that take effect the next Beijing calendar day.
The existing garden commit charges the draw only when it reserves a prize. The growth diary reads
tomato earnings from homework receipts and writes gem or blind-box spending alongside the debit.
Children redeem eligible wishes directly. Parent PIN gates time entry and next-day settings.
The decoration book spends sunlight and water in the existing account commit. It keeps ownership
and expiry in the account state. The browser hides expired decorations using calibrated server
time. Parents set each decoration's seven-day base price in the existing PIN-protected settings.
See `tree.md` for the live rules.

### Dev previews

`/demos` is the central menu for standalone UI demos. Add new standalone preview links in `apps/web/src/app/demos/page.tsx`.

`/spirit-pets` and `/dev-preview/spirit-pets` share [@rosie/spirit-pets](packages/spirit-pets/AGENTS.md)
and the 2.1.0 media under `apps/web/public/pets/spirits/v1/`. The preview keeps its simulations
in memory. The formal page uses `useSpiritPets` and the authenticated `/api/spirit-pets` route.
Only the server supplies the owner to `spirit_pet_state` and `change_spirit_pet`. The latter
updates XP and records the debit in one transaction. All seven pets can grow.
The fox spends the time-tree tomato balance. Only confirmed free focus rounds earn one
additional tomato via `/api/spirit-pets/focus`. Homework keeps its original receipt.
`/spirit-pets/challenge` and `/spirit-pets/review` use `/api/spirit-pets/activity`.
Web assembles questions, Postgres freezes the deck, grades each first response and
settles Pixiu XP. Subject triggers enqueue practice evidence for per-account reconciliation
when spirit state or an activity is read. Daily boundaries use Asia/Shanghai.
An earned form can be selected independently of XP. The four subject homepages receive a
`SpiritEntry` from Web. `PracticePetReward` opens the shared drawer from a saved result via
`openSpiritFeeding`. Subject packages stay independent of the gallery and account code.

The [wallet](packages/rewards/AGENTS.md) tracks 口算星星、英语月亮、数学太阳、语文云朵.
Prior Chinese moons stay with English. Chinese settlement, calc settlement and English/math
practice awards use stable receipt IDs. Feeding, voucher redemption and manual spending
serialize per account in Postgres. Voucher costs come from the saved price only once.
ROSIE coins are a separate wallet. Only explicit four-element exchanges credit coins.
The Web shop at `/spirit-pets/shop` and parent controls at `/setting/spirit-pets` share
`useRosieWallet`. Web authenticates the owner, checks parent approval on the protected
endpoint and sends validated commands to the service-only shop RPC. Food interactions
consume inventory only. Never count historic `coins_earned` as ROSIE coins.
The default spirit page opens the seven partner cards. Pet links keep the existing gallery.
Outfits and the single Lv.8 tree guardian live on spirit profiles. The album uses frozen
portraits and owner-scoped milestones. `/spirit-pets/teach` reuses studied questions and
stores independent lessons via `spirit_teach`, without practice receipts or rewards.
Web supplies `PracticeCompanionProvider` outside exams, administration and previews.
Subjects pass local answer signals via `@rosie/ui`. Only settled XP movements enqueue
automatic evolutions. The authenticated `/api/spirit-pets/celebration` route saves
preferences, claims those receipts and records one Shanghai-day plan keepsake.
Manual check-ins remain labelled in keepsakes and never supply practice evidence.
See [灵宠系统实施方案](docs/spirit-pets.md).

`/dev-preview/homework-content` selects actual owner-scoped saved task content by subject and parameter row, then directly renders the same `HomeworkContentPanel` used by life-tree details. It reads `usePracticeEntries` without creating presets, binding occurrences or writing progress. Detail URLs resolve the selected row's real variables. The preview uses the current catalog; life-tree retains its frozen occurrence snapshot. See `docs/homework-content-demo.md`.

`apps/web/src/app/dev-preview/**` holds visual-only demo pages with static mock data (no Supabase).
`/dev-preview/exams` remains the in-memory review surface for 14 exam presentations plus a
handwriting assessment workflow demo. It shares `AnswerChoiceGroup`, `MatchingBoard`,
`InlineChoiceField` and `SentenceHighlightText` with formal exam rendering. The handwriting
assessment workflow is approved for formal use, gated by the new handwriting migration
(`20261113170244`, applied; readiness RPC returns true). The demo creates no attempt or learning record;
code and source-referenced samples live in `apps/web/src/components/exams-preview/`.
Formal attempt, submitted review and admin previews use `ExamGroupRenderer` with authored
activities, answer slots and sentence ranges. Four corrected r2 drafts retain 36 media bindings;
they remain unpublished and frozen old attempts remain unchanged. The sentence-annotation
migration `20261113163105` is applied; the service-only capability RPC returns true.
The capability fallback remains for environments without this migration.
See `docs/exams-question-rendering.md` and `packages/exams/AGENTS.md`.
The outdated `/dev-preview/time-tree` prototype and its standalone in-memory store/seed are removed.
Use `/time-tree` for the production life tree (rules in `tree.md`). Shared scene code remains in
`apps/web/src/components/tree-demo/garden/`: model types, layout, TreeScene, Sky, Bubbles, particles,
audio, styles and shared dialogs are still used by production. Do not delete this directory as demo-only.
The illustration intentionally uses gradients and glow, marked `visual-ok: 插画`; controls use `@rosie/ui`.
The separate organic 3D tree preview route is retired.

### Data Flow

All data hooks (`useWordMastery`, `useMathPracticeStats`, `useWordData`, `useWeeklyPlan`, etc.) read and write Supabase directly. Each hook receives `user: User | null` from `AuthContext` and does nothing when `user` is null.

**Caching:** user-scoped lists/maps go through `createUserSessionStore` in `@rosie/core` (module-level
per-user cache + inflight dedupe). Remounting a page after `ready` must not refetch the same store.
Prefer `patchSessionData` on mutation; after localStorage hydrate use `refreshInBackground` (not
`invalidate`). Avoid remount-`useEffect` selects and avoid adding Zustand/TanStack Query for this
unless explicitly requested. See `.cursor/rules/session-store-data-fetch.mdc` and
`packages/core/AGENTS.md`.

Mastery writes use `createMasteryPersistence` with owner-scoped version checks.
English vocabulary evidence retries from local storage and IndexedDB using the original answer IDs.
Pending practice is account-scoped. Keep unacknowledged work on sign-out and clear only the submitted revision.
Learning days follow Asia/Shanghai via `@rosie/core/calendar`. Use `useTodayStr` for mounted views.
Math and AI share assignment identity and completion rules via `@rosie/core/plan-assignments`.

`localStorage` is used only for UI preferences, filter/selection state, and a little transient
session state — never for persistent user data (exception: optional optimistic hydrate for large
catalogs like vocab, reconciled via `refreshInBackground`). These keys live in `STORAGE_KEYS`
(`@rosie/core` constants) — e.g. `MATH_SIDEBAR_COLLAPSED`, English/Chinese filter + selection keys,
`WEEKLY_PLAN_LAST_*` and documented session-intermediate exceptions like
`RESCUE_QUEUE` / `ADMIN_DRAFT_STAGES`. All persistent user configuration (including plan generation
parameters) is stored in Supabase.

`AuthContext` (in `@rosie/core`) wraps the entire app and exposes `user`. Per-subject state lives in
its own context (e.g. `WordsContext` for English; per-lesson `LessonNProvider` for math, built by the
`createLessonProvider` factory in `@rosie/math`). Module-specific details live in each package's AGENTS.md.

One account is active across tabs in a browser profile. The account drawer and the
`/auth` picker share `useAuth`. `/api/auth/accounts` keeps inactive ordinary accounts'
refresh tokens in path-scoped HttpOnly cookies for up to 90 days. It checks the verified
identity and current administrator status before returning a fresh session.
An administrator first signs in with a password. A custom six-digit parent PIN
allows switching back on the same browser for up to 90 days. The default PIN
`666666` never unlocks an administrator. The browser holds a random HttpOnly
key and `admin_switch_tickets` stores a single-use encrypted refresh token.
The server verifies the target account's PIN. Five failed attempts, a changed
PIN or an expired ticket require password login. Removing accounts or
signing out of this browser leaves other devices and account-owned drafts intact.
See [the core account lifecycle](packages/core/AGENTS.md#account-switching).

### Weekly Planning System (cross-cutting)

Both math and English share a weekly plan system with the same Thursday-start week convention:

- `WeeklyPlan` / `MathWeeklyPlan` — stored in Supabase (`weekly_plans` / `math_weekly_plans` tables); each plan includes `weekStartDay` and `newWordsPerDay`/`problemsPerDay` as dedicated integer columns
- `useWeeklyPlan` / `useMathWeeklyPlan` — hooks managing plan generation and daily progress
- The home page asynchronously loads the four daily progress cards (口算、英语、数学、语文)
  above the menu, with direct practice links. The home header keeps account and reward controls together.
  The plan heading opens `/today` and offers manual backup and offline sync. Home cards share a footer
  only in rows with actionable drafts (two columns on mobile, one row on desktop). Keep clear actions
  scoped to the confirmed subject and revisions. Preserve newer drafts and unsettled submissions.
- The Chinese cards open the account's enabled plan, which can be either a daily roadmap or a saved special plan. The database limits both plan types to one enabled plan per account. The plan list also links directly to practice for paused plans.

### PWA

- 仅 iPad 主屏幕独立模式由 AppContent 标记 `data-ipad-standalone`。globals.css 为系统状态栏下方的模糊区统一预留 `--app-top-inset`。普通页面沿用文档留白，脱离文档流的全屏练习单独使用该变量，嵌入式练习不重复预留。
- Service Worker: `public/sw.js` (Workbox CDN, no npm dependency)
- Manifest: `public/manifest.json`
- SW is registered via `ServiceWorkerRegistrar` component mounted in root layout
- `next.config.ts` sets no-cache headers for `sw.js` and `manifest.json`

**Offline / Service Worker notes:**

- SW caches HTML (NetworkFirst), JS/CSS (StaleWhileRevalidate), images (CacheFirst 30d)
- `pnpm dev` registers the SW, but Workbox loads from CDN — full offline requires network on first load
- When modifying offline behavior, always test in **`pnpm start` (preview) mode**, not `pnpm dev`. The SW behaves differently in development
- After changing `public/sw.js`, hard-reload the browser (the SW update cycle is async)
- `/reset-cache` is a standalone recovery page for stale HTML and client assets. It resets the app's Service Worker and runtime page/script caches while preserving the offline pack and login storage.

The home 今日计划 section prepares the device-local offline learning pack through 离线同步.
With a saved pack, the home page switches to offline when the connection or online services
are unavailable. An automatically opened offline overview returns home when services recover
and leaves active practice open. The same four
cards and a Life Tree list are available at `/offline` after preparing on that device.
The Service Worker saves only its app shell. Account-scoped plan snapshots, downloaded
math figures and the operation queue are in IndexedDB. Explicit logout clears local
access. The same account can unlock and sync its retained work after signing in again.
The offline queue settles ordinary calc, English weekly plan and supported numeric math
exercises. Chinese is a progress snapshot. Life Tree's downloaded task proofs allow
ordinary timed, unbound tasks to preserve their original Beijing date and receive base
sunlight/water. Practice-bound and flower-collection tasks remain viewable. Math and
English replay use `20261124070850_offline_learning_settlement` and
`20261212190934_practice_answer_times`, both applied to `rosie-tokyo`.
Keep [per-answer timestamps](apps/web/src/lib/offline/README.md) intact across retries.
Teaching verification compares the original answer time with the teaching session start.

Offline plan conflicts retain the affected operation for manual sync. Independent plans and dates
continue syncing. The hosted [practice and reporting migrations](supabase/README.md#forward-migrations)
protect draft versions, separate offline math answers from open work, settle Chinese sessions once,
and record correct-answer evidence and special practice submission times.

### Path Aliases

`@/` maps to `src/` (configured in `tsconfig.json`).

---

## Coding Standards

### Task Execution Workflow

1. Before modifying UI, read `docs/visual-guidelines.md` and check theme tokens in `src/app/globals.css` (Tailwind v4 uses CSS variables — there is no `tailwind.config.js`)
2. After any logic change, run `pnpm lint` to confirm no type errors
3. When modifying offline / Service Worker behavior, test in `pnpm start` (preview) mode, not `pnpm dev`
4. When adding a new page route, check `packages/ui/src/breadcrumb-map.ts` and add a breadcrumb entry — otherwise the page only shows a plain 返回首页 button (no level-by-level back navigation)

### Component Structure

- Use **function components** and **Hooks** exclusively
- File order: `imports` → `Interface/Types` → `component logic` → `JSX return`
- All client components must have `'use client'` at the top

### Tailwind CSS

- Tailwind CSS **v4** — PostCSS plugin, **no `tailwind.config.js`**. Theme customization goes in CSS variables inside `src/app/globals.css`
- Use Tailwind utility classes only; do not write raw CSS in `.css` files
- Follow **mobile-first**: write base classes first, then `md:` / `lg:` overrides
- For complex conditional class combinations, use `clsx` or `tailwind-merge`

### TypeScript

- **No `any`** — all props and state must have explicit types
- Use `type` for component props; use `interface` for API/Supabase response shapes
- Shared types live in `@rosie/core` (re-exported per package as needed); a package keeps its own narrow types local

### Naming

- Components: `PascalCase.tsx` (e.g. `FlashCard.tsx`)
- Hooks and utilities: `camelCase.ts` (e.g. `useWordMastery.ts`, `english-helpers.ts`)
- Shared constants (including `STORAGE_KEYS`) and utility helpers (including `todayStr`) live in `@rosie/core`

### 受控 UI 组件

- 所有页面的数据请求都必须展示与真实请求状态同步的加载反馈。页面级等待统一使用 `@rosie/ui` 的 `LoadingOverlay`，传入 `placement="content"` 展示 Rosie 转圈动画。页面布局为加载区域分配页头、导航等占用后的剩余视口高度，动画在该区域水平、垂直居中。局部请求和提交操作按受控组件清单处理。
- 请求成功、失败或取消时及时结束对应的加载态。并行请求按各自影响的内容区管理；同一区域依赖多个请求时，等待所需数据就绪再展示结果。成功返回空数据后才显示空态。已有缓存可继续展示，后台请求期间使用局部加载提示。
- 业务页及业务包新增或修改控件时，先查阅 [受控组件入口清单](packages/ui/AGENTS.md#受控组件入口清单)。命中适用场景时必须从指定入口导入，通过公开属性选择变体、尺寸和状态。
- 新增或修改通用控件时，必须优先使用 Radix Themes 提供的组件和样式，通过 `@rosie/ui/themes` 导入；已有业务封装使用清单指定入口。禁止用原生标签搭配 Tailwind 类、手写 CSS 或内联样式自行实现控件，包括按钮、下拉框、输入框、Tab 和弹窗。
- 发现多个页面重复实现同一控件，或新需求适合沉淀为共享组件时，主动提醒用户，列出复用场景、可复用的现有组件或 Radix Themes 组件，以及建议的公开接口；用户确认后再封装并登记。
- 调用处可安排控件在页面中的位置与外部间距。禁止通过 `className`、`style`、父级选择器或事件拦截覆盖受控组件的外观，以及悬停、按下、焦点、禁用、加载等交互状态。
- 组件能力不足时，先说明具体使用场景、现有接口的限制和建议扩展的接口，等待用户确认后再实施。确认前禁止在业务页复制组件、直接使用底层原语或临时覆盖样式绕过限制。

`/dev-preview/exams` now opens the 14-pattern in-memory question interaction gallery in
`apps/web/src/components/exams-preview/ExamTypePreview.tsx`. It uses student-visible excerpts,
provided question-image crops and explicitly labelled synthetic examples; no source-data or
private solutions are imported. Local microphone recording is optional and never uploaded.
Question-bank revisions await user review. See `docs/exams-question-rendering.md` for coverage,
recognition rules, gaps and manual acceptance. The earlier single-notice preview remains in
`ExamAnswerPreview.tsx` but is no longer the route entry.

Task-entry rows also hold display content and multiple media references. Opening a due bubble uses
`preparePractice` to bind without starting its timer. Inline audio/video use the shared player;
English sentence and Chinese reading/recognition/words/poem/accumulation content comes from
existing source data. See `docs/task-practice-entries.md` for resource discovery and refresh behavior.
