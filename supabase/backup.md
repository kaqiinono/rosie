# Rosie 数据库备份

定时任务已在 [私有备份仓库](https://github.com/kaqiinono/rosie-supabase-backup) 启用。
首尔首份归档 `rosie-supabase-20261119T080930351Z-462a845c.tar.gz` 已于北京时间
2026 年 11 月 19 日 16:14 通过百度网盘读回校验，大小 55,355,678 字节。
独立下载也验证了归档和其中八个导出文件的 SHA-256。
[首次成功运行](https://github.com/kaqiinono/rosie-supabase-backup/actions/runs/44485231977)

东京首份归档 `rosie-supabase-20261120T043116244Z-39538ad0.tar.gz` 已于北京时间
2026 年 11 月 20 日 12:34 通过百度网盘读回 SHA-256 校验，大小 55,180,962 字节。
[东京首次成功运行](https://github.com/kaqiinono/rosie-supabase-backup/actions/runs/44674939234)

GitHub Actions 工作流 `Supabase backup to Baidu` 每天北京时间 03:17 导出 `rosie-tokyo` 的
Supabase 数据库。原首尔项目已停止定时导出。每天北京时间 10:43 查找近 30 小时内通过上传校验的备份。
手动运行时选择 `backup` 导出或 `check` 巡检。
工作流失败通知使用 GitHub Actions 的仓库通知。定时工作流依赖 GitHub 调度。

东京和已有的首尔归档共用百度网盘目录 `/airosie/backup/supabase`，保留 7 天。
旧格式 `rosie-supabase-<UTC 时间>-<随机后缀>.tar.gz` 是明文，包含儿童学习记录、账户数据和服务端授权数据。
启用 age 后，新文件以 `.tar.gz.age` 结尾。已有归档不会自动重加密。
限制网盘目录访问权限。工作流不发布数据库文件为 Actions Artifact，临时文件在任务结束时清理。

**部署边界**　本仓库提供脚本和工作流。实际定时任务运行在独立私库，
本仓库的 CI 不会同步过去。私库需另行切换，未验证其新归档前仍按明文备份处理。

## 配置

在独立的私有备份仓库的 **Settings → Secrets and variables → Actions** 配置：

| 类型 | 名称 | 值 |
| --- | --- | --- |
| Variable | `SUPABASE_TOKYO_BACKUP_POOLER_URL` | Supavisor Session pooler 的无密码 URL，端口 5432，用户名格式为 `rosie_backup.<项目引用>` |
| Secret | `SUPABASE_TOKYO_BACKUP_DB_PASSWORD` | 专用数据库导出账号密码 |
| Secret | `SUPABASE_TOKYO_SERVICE_ROLE_KEY` | `rosie-tokyo` 项目的 Supabase 服务端密钥 |
| Secret | `BAIDU_APP_KEY`、`BAIDU_SECRET_KEY` | Rosie 共享百度网盘应用的服务端凭据 |
| Variable | `SUPABASE_BACKUP_AGE_RECIPIENT` | 单个以 `age1` 开头的 X25519 公钥。配置后自动启用加密 |
| Variable | `SUPABASE_BACKUP_REQUIRE_ENCRYPTION` | 切换时设为 `true`，防止公钥缺失时继续生成明文 |

凭据配置完成后，将仓库变量 `ROSIE_BACKUPS_ENABLED` 设为 `true`，再在默认分支启用备份。备份任务通过现有共享百度授权访问目标目录，
采用与站点相同的续期锁和版本检查，因此可以独立于 Rosie 网站运行。
若百度授权失败或续期结果不确定，在 Rosie「同步管理」重新授权后再次运行。
在 GitHub 设置中为该仓库开启失败通知。

每次备份使用 PostgreSQL 17 客户端做逻辑导出，额外保存迁移历史、受管理 schema 的结构参考、
Vault 加密数据及各文件 SHA-256。启用加密后，导出前先用公钥试加密，导出后只上传密文及密文的
`.sha256` 回执。脚本先读回归档校验，再上传并读回回执，成功后才按 7 天规则清理两种格式的过期文件。
巡检重新下载最近 30 小时内最新的成对文件，核对文件名和摘要。配置公钥后，巡检只承认加密归档。
巡检不持有私钥，不能证明归档能解密或数据库能恢复。百度网盘媒体和 Storage 对象内容不包含在逻辑导出中。

## 切换到加密备份

1. 在受信任的离线设备上安装 [age](https://github.com/FiloSottile/age)。
   在仓库外的受保护目录生成密钥，独立保管至少两份私钥副本。只将公钥写入 Actions 变量。
   私钥不得放入 Git、工作流、日志或同一网盘目录。轮换时保留旧私钥直至对应归档不再需要。

   ```bash
   umask 077
   age-keygen -o "$HOME/rosie-backup-identity.txt"
   age-keygen -y "$HOME/rosie-backup-identity.txt"
   ```

2. 在私库先配置公钥和强制开关，再将本仓库的 `scripts/supabase-backup.mjs`、
   `scripts/lib/supabase-backup-archive.mjs` 与 `.github/workflows/supabase-backup.yml`
   同步到该私库的候选分支，保留现有百度授权和传输模块。工作流在有公钥时安装 age。
   本地手动执行 `node scripts/supabase-backup.mjs backup` 或 `check` 时沿用同名环境变量，
   导出加密归档需要本机安装 age。公钥无效、加密失败或强制加密时缺少公钥均停止执行。
   仅当未配置公钥且未强制加密时，保留旧的明文导出并输出警告。
3. 在私库候选分支依次手动触发 `backup` 和 `check`，下载新归档及回执，在离线设备完成下述校验和隔离恢复。
   确认成功后再切换私库默认分支。避免在两个仓库同时启用定时任务。
   下一轮确认每日任务均成功，保留原有归档直至正常到期。

## 离线校验

下载同名归档和 `.sha256` 回执，保持原文件名。将 `archive` 指向下载的完整路径。
在受保护的离线设备上执行对应命令。校验不连接数据库或网盘，不读取应用配置，也不执行 SQL。

```bash
# 加密归档
node scripts/supabase-backup.mjs verify "$archive" "$HOME/rosie-backup-identity.txt"
# 旧版明文归档
node scripts/supabase-backup.mjs verify "$archive"
```

命令校验外层文件名和摘要，按需解密，核对归档中的普通文件列表、`manifest.json` 及八份 SQL 的长度和摘要。
按输出核对来源项目和 UTC 时间。临时明文会清理，失败时停止恢复。回执用于发现传输损坏，
仍需独立核对备份来源，例如比对私库成功运行日志中的 SHA-256。

## 首次恢复验收

离线校验通过后，在新的受保护空目录中解包。加密归档先执行
`age -d -i "$HOME/rosie-backup-identity.txt" -o restored.tar.gz "$archive"`，
成功后执行 `tar -xzf restored.tar.gz`。旧版归档直接执行 `tar -xzf "$archive"`。
演练使用独立的空白 Supabase 项目，禁用线上回调、定时任务和外部写入。

1. 用 `roles-reference.sql` 还原应用所需的自定义角色。目标项目自身的系统角色及备份导出角色由目标环境配置。
   `auth-schema-reference.sql` 和 `storage-schema-reference.sql` 用于查找需补回的
   自定义对象，目标项目先由 Supabase 创建受管理的基础结构。
2. 以**归档内**的 `schema.sql` 作为该时点的应用基线，按 Supabase 恢复指南导入结构和 `data.sql`。
   托管迁移历史开始于原始基线之后。仓库中的 `supabase/schema.sql` 是历史快照，
   单独重放 `supabase/migrations/` 无法重建整个项目。不要混入 `legacy-migrations/` 或重置生产库。
3. 对照 `migration-history-schema.sql` 恢复缺失的迁移历史结构，核对已有对象后导入
   `migration-history-data.sql`。对照 `supabase_migrations.schema_migrations` 核对版本和内容，
   对齐基线后只应用备份时点之后的缺失迁移。若目标已有不一致的历史，停止并核对来源。
   避免重复执行归档已包含的 SQL，禁止用 `--include-all` 强推。
4. 在演练项目配置 Auth、扩展和其他平台设置。如果 Vault 实际保存了秘密，
   按 Supabase 官方方式迁移根密钥，或用独立保存的值重新设置。
   隔离原有网盘凭据，演练使用独立授权，避免刷新或覆盖线上授权。
5. 记录归档时间、来源、恢复耗时、最新迁移和关键表行数。用测试端验证 Rosie 登录、学习记录与词库读写、
   考试记录和网盘绑定。清理演练明文。只有这一轮通过后，才把自动备份视为可恢复。

官方参考：[自动备份](https://supabase.com/docs/guides/deployment/ci/backups)、
[逻辑恢复](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)。
