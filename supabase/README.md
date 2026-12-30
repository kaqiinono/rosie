# Supabase database migrations

- `20261230012620_english_level_practice.sql` 已应用至 rosie-tokyo。回读确认迁移记录与结算函数正文一致，登录用户可调用，匿名不可调用。轮次回执表已启用 RLS，登录用户不能直接写入。Auto 复用计划规则，手动选级按原等级最多升一级且不降级。另按确认范围补录 2026-12-29 日计划 5A U6L1 的 21 个缺失等级为 Lv2，回读范围外新增 0 条，不补写作答或奖励。

- `20261229144306_english_plan_level_zero.sql` 已应用至 rosie-tokyo。回读确认等级范围为 Lv0～Lv5，Lv5 即达标。日计划、多日计划和五箱共用的结算函数与迁移一致，两个触发器均启用。原有 162 条等级保留（Lv1 为 8 条，Lv2 为 3 条，Lv3 为 151 条）。

- `20261229133700_restart_workbook_section.sql` 已应用至 rosie-tokyo。回读确认迁移记录、归档表 RLS 和重练函数执行权限。登录用户可调用，匿名用户不可调用。原 34 条练习册进度保留，归档表初始为空。

- `20261228122025_practice_companion_receipts.sql` 已应用至 rosie-tokyo。回读确认登录用户可读取本人练习回执并结算语文计划，匿名角色不可执行。数学练习册保存计奖仅服务端可调用，按上海日期和原题号去重的私有表已启用 RLS，迁移后无历史补发。

- `20261228085222_spirit_energy_recovery.sql` 已应用至 rosie-tokyo。已回读迁移、16 份灵宠档案、首次学习加 10、按经验恢复灵力、零灵力满 3 天暂退一级及状态返回字段。4 个相关函数的客户端执行权限仍关闭。切换当天已练习的伙伴计入首次奖励，旧的未练习天数清零。核对期间新增的 3.33 EXP 来自迁移前的一次番茄结算。

- `20261227071931_adaptive_shared_english_levels.sql` 已应用至 rosie-tokyo。已回读迁移版本、按账号读取的 `read_adaptive_plan_progress` 和主线日志触发器，匿名不可调用，登录用户不能直接执行结算触发函数。保留 22 条原等级，按可匹配的历史主线首次拼写补入 119 条（Lv3 共 111 条，Lv1 共 8 条），无新增达标。保留 5,386 条计划进度和 841 条日志。Boss、补练和推算记录不参与补入。

- `20261227065307_map_shared_vocabulary_senses.sql` 已应用至 rosie-tokyo。回读确认 6,940 个有效词条全部绑定已审核练习义项和拼写组，新增 52 个拼写组，跨教材共享等级 1,686 组。KET 共 1,366 个词条，英文释义和例句无缺失，原教材中文保留。22 条等级均已改用共享键且仍为 Lv3，106 条原始作答、221 条技能进度保留。已核对自动关联触发器和客户端执行权限。

- `20261227063426_shared_english_plan_levels.sql` 已应用至 rosie-tokyo。已回读迁移、等级表、按账号隔离的只读权限和 `weekly_plans` 结算触发器。日计划和多日计划按已确认词义与拼写组共享等级，映射不完整时按词条独立保存。原 106 条作答保留，22 个词条最近一次独立 C6 均正确，已从 Lv3 起步，均未标为达标。

- `20261226102008_english_plan_spelling_results.sql` 已应用至 rosie-tokyo。已回读迁移、独立拼写索引、账号约束和执行权限。登录用户可通过只读函数查询自己的最新独立拼写结果，不能读取底表，匿名角色不可执行。未修改历史作答。

- `20261226100925_spirit_english_moon_experience.sql` 已应用至 rosie-tokyo。回读确认 `spirit_private.practice_base` 的英语分支按月亮数除以 10，80 个月亮折算 8 点，150 个月亮当日折算 12.5 点，每日上限仍为 15 点。私有函数权限不变，未重算历史回执。

- `20261226080706_spirit_challenge_question_rewards.sql` 已应用至 rosie-tokyo。已回读迁移记录、进行中题单的唯一索引、每题到账及原因列、逐题计奖与最新一轮查询、成长轮次归并和私有函数权限。历史挑战不补发或回算。

- `20261226072338_spirit_challenge_scopes.sql` 已应用至 rosie-tokyo。已回读迁移版本、挑战设置与收藏表的列、RLS 和权限、服务端作答历史函数权限，以及 `spirit_activity` 的范围版本判断。已锁定题单继续按原快照作答。

- `20261226072240_chinese_question_favorites.sql` 已应用至 rosie-tokyo。已回读迁移记录、收藏表、按账号隔离的查询和增删策略、登录用户结算函数权限。匿名角色无权访问，初始收藏为空。

- `20261226070536_spirit_calc_star_experience.sql` 已应用至 rosie-tokyo。回读确认 `spirit_private.practice_base` 的口算分支为星星数除以 15，匿名和登录角色不可执行。每日上限和升级门槛保留，迁移前后档案经验合计 1004.21，口算星星合计 11516。

- `20261225152824_restore_spirit_strawberry_and_cream_cake.sql` 已应用至 rosie-tokyo。新版小铺返回九款食物，旧版保留七款兼容目录。已核对草莓及蛋糕订单剩余量、库存总量、钱包金额、历史回执与两个读取函数的访问权限。

- `20261225152025_spirit_daily_growth.sql` 已应用至 rosie-tokyo。已核对 11 份档案的等级与本阶进度、每日额度、灵力、食物数值和函数权限。迁移未重发学习奖励、扣款或新增成长回执。

- `20261224144008_chinese_parent_reviews.sql` 已应用至 rosie-tokyo。已回读迁移记录、原稿表、RLS、服务端权限和练习册批改触发器 `chinese_reading_review_result`。批改表初始为空，已有 2 页阅读进度保留。

- `20261224140109_chinese_picture_works.sql` 已应用至 rosie-tokyo。回读确认作品表初始为空、RLS 已启用、匿名和登录角色均不能直接读取，服务端可保存作品并更新反馈。原有语文进度表未改动。

- `20261224134536_spirit_wardrobe_guardian_memories_teaching.sql` 已应用至 rosie-tokyo。远端已回读装扮和守护字段、14 件装扮、3 个相册触发器及启用 RLS 的 memories 和 teaching 表。灵宠、钱包、相册和教学共 6 个 RPC 仅服务端可执行。迁移前后元素、奖券与番茄摘要一致，灵宠档案和币账户均为空。未写入演示数据。

`supabase/migrations/` follows the hosted project's
`supabase_migrations.schema_migrations` history. The files through
`20261018032420_prevent_calc_revision_retry_storm.sql` were recovered from
the SQL stored in that history. A newer file in this directory is pending until
its version appears in the hosted history.

`supabase/legacy-migrations/` preserves the repository's earlier migration
files verbatim. Those files used a separate `public.schema_migrations` table,
and some share a name with hosted migrations while having different SQL or
version numbers. **Never move them back into `supabase/migrations/` or run
them with `supabase db push`.** The old custom runner has been retired.

`supabase/schema.sql` is a historical schema snapshot, not a current export.
The hosted migration history starts after the original database baseline, so
`supabase db reset` cannot yet recreate this project from the canonical
migration files alone. A fresh database needs a separately verified baseline
or a current schema dump. Do not use production as a reset target.
For a current baseline, use a verified export and the [isolated restore procedure](backup.md#首次恢复验收).
The backup job runs in a separate private repository. Its encryption rollout is documented in
[切换到加密备份](backup.md#切换到加密备份).

## Forward migrations

- `20261227034430_chinese_special_workbooks.sql`、`20261227034902_chinese_special_workbook_drills.sql` 已应用至 rosie-tokyo。回读确认两条迁移、专项与加练题单字段、版本化保存函数和账号 RLS。登录用户可执行，匿名不可执行。原 454 条手写记录、2 份自测进度的版本和两组待练题单长度保持不变，新字段初始为空对象。

- `20261226071526_chinese_question_cloud_rewards.sql` 已应用至 rosie-tokyo。已回读语文结算和自测 RPC、专项与练习册及家长批改触发器、青龙分段经验和白泽分享。私有奖励表启用 RLS，客户端不能直接写入。原 453 条专项、5 份练习册进度和 1 条语文流水保留，未补发历史奖励。

- `20261225070952_spirit_timed_homework_growth.sql` 已应用至 rosie-tokyo。已回读触发器、队列 RLS 和权限。55 条原有番茄记录保留，新队列为空。计时作业按 step_id 去重，在服务端同步灵宠时按实际番茄数结算。
- `20261225065841_spirit_learning_care_relics.sql` 已应用至 rosie-tokyo。已回读 6 个结算与练习触发器、服务端权限、35 件灵宝、7 种食物和第二版汇率。6 份档案从满饱腹开始，原币余额合计 81、食物库存合计 5，迁移时无已购旧装扮。旧版元素投喂和番茄扣款入口已停用，需同步更新 Web。

- `20261224140338_spirit_learning_companions_and_celebrations.sql` 已应用至 rosie-tokyo。回读已确认迁移版本、`feed_evolution` 和 `activity_evolution` 触发器。私有表 `companion_settings`、`celebration_receipts` 均启用 RLS，`spirit_celebration`、`spirit_pet_state` 仅服务端可执行。初始庆祝回执为 0，四元素、番茄、奖券、ROSIE 币和成长数据摘要与迁移前一致。

- `20261224132611_rosie_coin_wallet_and_food_shop.sql` 已应用至 rosie-tokyo。回读确认 7 张私有表已启用 RLS，5 件商品已登记，`rosie_shop_state`、`change_rosie_shop` 仅服务端可执行。迁移前后按账号生成的四元素收支、番茄钱包、个人档案经验与历史奖券状态及价格摘要一致。未预建币账户或回填历史收入。换币支出由新版 `spirit_private.wallet` 和前端分页读取共同识别。

- `20261224131027_spirit_companions_focus_and_challenges.sql`、`20261224131539_spirit_activity_sources.sql`、`20261224131914_spirit_independent_review.sql` 已按顺序应用至 rosie-tokyo。回读确认四科作答触发器、专注和挑战服务端函数、错题独立复测日期字段。初始导入 105 条未订正记录，成长事件为零。迁移前后按账号汇总的番茄钱包摘要一致，336 条原收支和 17 张奖券保持原数量。学习回执写入私有队列，读取灵宠状态或开始活动时按账号结算。首答锁科以北京时间为准。

- `20261224125401_spirit_pets_four_element_wallet.sql` 已应用至 rosie-tokyo。回读确认四元素字段、消费流水的 RLS、奖券核销列权限和灵宠服务端函数权限。切换前后 336 条收支按账号和来源汇总一致，17 张历史奖券的价格及免费状态一致。云朵、投喂流水及档案初始为空。旧版语文结算入口转交 v2，旧回执按原来源读取。正式前端须使用新发奖、消费和兑券函数，客户端不可直接写账。

- `20261224125059_admin_switch_tickets.sql` 已应用至 rosie-tokyo。回读确认管理员切换凭据表已启用 RLS，只有服务角色可读写并调用验证函数。凭据绑定家长 PIN 版本，使用成功或连续输错五次后失效。
- `20261223113534_chinese_continuous_review.sql` 已应用至 rosie-tokyo。回读确认两份续练题单各限 1 MiB，已练标记、分开计数和练习版本已就绪。新增函数按登录账号和版本推进，匿名不可调用。原题单和结果保留。
- `20261223075149_chinese_picture_review_queue.sql` 已应用至 rosie-tokyo。回读确认看图写话独立题单、长度约束和调用者权限保存函数。账号隔离策略仍启用，匿名用户不可调用，原自测题单和结果保留。
- `20261222131225_chinese_final_review.sql` 已应用至 rosie-tokyo。回读确认二上期末自测进度表、账号隔离策略及版本化保存函数。匿名用户不可读写，登录用户可保存自己的结果和续练题单。

- `20261221140347_chinese_special_writing_drafts.sql` 已应用至 rosie-tokyo。已核对专项作答的可空草稿列、约束、服务端权限及提交清理触发器。临时表验证了过期版本拒写、提交清除及提交后拒写。

- `20261219074418_workbook_practice.sql` 已应用至 rosie-tokyo。回读确认个人练习与排期、全局审核三表启用 RLS、四条策略，匿名不可读且不可执行保存函数，登录用户可调用版本化保存。

以下迁移已应用至 `rosie-tokyo`，本地文件名与远端记录一致。

- `20261216143223_correct_vocabulary_session_keys.sql` 同步续练题单中的词键。回读确认原学习阶段和位置保留，题单与计划词类映射一致，关联计划和进度没有旧词键。
- `20261216142812_correct_vocabulary_positions.sql` 支持管理员纠正词头并同步计划。已核对迁移、函数权限和京版 G2 听写词库，Unit 3、Unit 4 的 Lesson 1 各有一条 `jump rope`，原两条已归档。见[后台纠错](../packages/english/SHARED-VOCABULARY.md#后台纠错)。
- `20261216124010_unify_chinese_radical_names.sql` 统一阝、水、勹、丬、彡的 30 条名称。已回读两次迁移和三册在用字档，1,483 个不同汉字跨册归部一致。
- `20261216123429_align_chinese_radicals.sql` 更新三册认写字档的部首与名称。已回读迁移和 1,700 条在用字档，94 条调整部首、94 条仅统一名称。范围和差异见[部首核对记录](../packages/chinese/RADICALS.md)。
- `20261216115325_chinese_special_character_choices.sql` 已回读迁移记录和专项计划题型约束。二上支持会写字部首、笔顺，最多 8 种题型。一下、二下仍为 5 种。原有 1 条计划保留。
- `20261213095157_reserve_writing_coach_evaluation.sql` 按管理员、模拟习作编号和版本原子预留试评。已回读迁移记录、进行中唯一索引、中断结果约束、RLS 和函数定义。仅服务角色可调用预留函数，试评记录仍为 0 条。
- `20261213093358_writing_coach_upper_samples.sql` 保留 A01–B28 编号并允许 C、D、E、F 各 01–06。已回读迁移记录和通过验证的编号约束，未运行模型或写入评阅。
- `20261213092843_english_writing_materials_and_book.sql` 保存个人写作素材和一份带版本的作品册目录。已回读迁移、字段、RLS 和权限。匿名用户无权访问，登录用户可增删自己的素材，目录只能引用自己已收录的作品。
- `20261213085056_english_writing_weekly_plans.sql` 按账号和上海自然周的周一保存英语写作年级、七天的目标课数和版本。已回读迁移记录、主键、约束、RLS 和权限。登录用户只能读取、新建自己的计划及更新年级、目标和版本，匿名用户无权访问。迁移后 0 条计划，打卡沿用作品中的课次日期。
- `20261213074925_writing_coach_evaluations.sql` 保存管理员模拟习作评估与人工评阅。已回读迁移版本、表结构、RLS、历史索引、按账号和样本取最近一次结果的视图与权限。客户端和匿名角色均无直接权限，服务端可记录结果及审核，不能覆盖样本快照。迁移后记录为 0，未导入学生作文。
- `20261213065145_english_writing_works.sql` 保存英语作文草稿与定稿。已回读迁移记录、表结构、按账号隔离的 RLS、保存函数的版本判断和执行权限。登录用户只能读取自己的作品，通过保存函数写入。匿名用户无权读取或保存。
- `20261212193144_chinese_book_review_batches.sql` 支持跨单元审核与听写归档。已回读审核表的决定约束和 RLS、仅服务角色可调用的批量保存函数、登录用户可读的暂停键函数。保留原有 3 条审核记录。
- `20261212190934_practice_answer_times.sql` 区分作答时间与入库时间。已回读三列可空的 `answered_at`、数学新旧补传接口、英语各写入函数、三个答对触发器和执行权限。旧记录不回填，原有操作编号及无时间的请求哈希继续有效。
- `20261212190609_exam_report_context.sql` 在数据库汇总历史题目、接触材料、未完成场次、分组最近练习及报告期内的批改。已回读四个索引和 `read_exam_report_context` 定义，应用端仅服务角色可调用。
- `20261212184436_record_calc_session_reward.sql` 为关闭统一结算时的口算备用流程提供场次与星星事务写入。已回读函数定义和登录用户调用权限。
- `20261212184103_record_special_submission_time.sql` 记录语文专项首次提交时间。已回读触发器和服务端专用的最近提交时间函数。85 条既有作答未补造提交时间。
- `20261212183646_student_profile_and_correct_evidence.sql` 汇总用户画像并记录新增答对证据。已回读三个触发器、证据表 RLS、客户端只读权限和画像函数执行权限。
- `20261212183245_settle_chinese_practice.sql` 在同一事务写入语文回执、课次、计划进度和奖励。已回读回执表 RLS 以及登录用户调用权限。
- `20261212182851_protect_practice_snapshots.sql` 拒绝旧草稿覆盖，离线数学作答独立入库。已回读版本保护触发器和结算函数定义。

`20261212170441_story_netdisk_catalog.sql` 已应用至 `rosie-tokyo`。已回读迁移版本、`story_series` 和 `story_volumes` 的列、RLS 和服务端权限。首份百度网盘备份索引包含 27 个系列、112 册（106 册可读）和 3,243 条章节目录。112 个文件 ID 和压缩版本均已核对。两表按共享网盘账号隔离，未写入正文、拼音、词表或时间轴。阅读使用随部署发布的压缩副本。

`20261212165753_chinese_special_word_scope_and_skip.sql` 已应用至 `rosie-tokyo`。已回读二上拓展词题型约束、`skip_practiced` 默认开启及登录用户读写权限、复习索引和三个仅供服务端调用的函数。原有二上计划默认跳过已练，练习记录 116 条，其中本轮已提交 85 条，与迁移前一致。

`20261212143017_sync_current_chinese_textbook.sql` 已应用至 `rosie-tokyo`。回读二上 35 组课次的全部认写字位及课内音，与新版字表逐项一致。会认 482 个字位，会写 250 个字位。5 个新增字档含笔顺，7 个字档优先列常用组词。保留老师来源、停用的旧字档及学习记录。

`20261212105358_chinese_special_kind_progress.sql` 已应用至 `rosie-tokyo`。已核对迁移版本、仅服务端可执行的计数和预取提交函数。两组现有账号与教材的本轮已交题位置及数量均与原始作答记录相符。迁移保留原总数和历史记录。

`20261212073905_add_calc_carry_assist.sql` 已应用至 `rosie-tokyo`。已核对迁移记录和 `calc_settings.carry_assist_enabled` 非空布尔列，默认值及既有策略均为开启。保留原有 RLS，登录用户可读写该列，匿名用户不可读。

`20261212065621_chinese_unit_reviews.sql` 与 `20261212065734_restore_g2a_lesson_recall.sql` 已应用至 `rosie-tokyo`。已回读审核表的 RLS、服务端写权限、登录用户可读的暂停键函数和二上 6 课共 40 条课后积累。审核意见仅经管理员接口读取。未改动学生的答题记录。

`20261212064422_correct_g1b_ji_character_structure.sql` 已应用至 `rosie-tokyo`。一下「己」字档已回读为独体、三画、认写两用。

`20261212063615_correct_g2a_shi_snapshot_hints.sql` 已应用至 `rosie-tokyo`。按完整词境回读到「那里有许许多多的知□」和「见识」各一条旧题，现提示为 `shi` 和 `jiàn shi`。未改动答案、笔迹或批改状态。

`20261212063251_correct_chinese_textbook_readings_and_phrases.sql` 已应用至 `rosie-tokyo`。回读确认三册 61 个课次读音、60 份字档读音、一下「己／已」的课次与认写分类、4 处字卡组词及二上《我是什么》的 4 组回顾词。课次认写总数仍为 2,064。保留历史学习记录。

`20261212003325_correct_chinese_lesson_context_pinyin.sql` 已应用至 `rosie-tokyo`。更正一年级下册「当然」「北斗星」「高兴」和二年级下册「茄子」的课内读音。远端核对到 4 条字库和 8 条课内认读或会写记录已更新。

`20261212002341_correct_g2a_du_pinyin_prompt.sql` 已应用至 `rosie-tokyo`。二上《植物妈妈有办法》以「肚子」为语境的专项题快照已更正为四声，核对到一条修正记录。

`20261212001152_unify_chinese_plan_activation.sql` 已应用至 `rosie-tokyo`。核对了跨日常与专项的启用互斥、计划归档、账号隔离、专项续练和本轮提交计数。

`20261211235354_chinese_special_plan_lesson_scope.sql` 已应用至 `rosie-tokyo`。已核对课次范围的可空列和约束、计划所有者的读取和创建权限，以及匿名角色不可读取的权限边界。既有计划继续使用整单元范围。

`20261211232706_chinese_special_plans.sql` 已应用至 `rosie-tokyo`。已核对迁移记录、专项计划的所有者 RLS 以及登录角色的读取、创建和归档权限。

`20261210132226_chinese_special_next_preview.sql` 已应用至 `rosie-tokyo`。已核对只读预取函数、提交时加锁确认下题的函数及两者的服务角色执行权限。本次迁移未修改已有练习记录。

`20261210125740_ordered_chinese_special_practice.sql` 已应用至 `rosie-tokyo`。远端已核对专项练习按候选顺序取题、重开一轮从首题开始，以及本轮计数只包含已提交题目。取题和计数函数仅向服务角色开放。

`20261210052859_math_random_plans.sql` 已应用到应用配置指向的 `rosie-tokyo`（`ypiapdlbtwbvtpnwlvbx`）。远端已核对同日多计划、每人一个启用的随机计划、RLS 和作答函数权限。迁移保留了 3 个既有计划的日期入口与离线绑定。


`20261210035622_chinese_special_practice.sql` is applied to `rosie-tokyo`. Remote read-back confirmed the migration record, attempt RLS, service-only question reservation and history view. The application API owns submission, pending outcomes and parent grading.

`20261209064300_unify_english_word_plans.sql` is applied to `rosie-tokyo`.
`weekly_plans.plan_kind` distinguishes daily and multi-day plans. The unique key is
`(user_id, week_start, plan_kind)`. Read-back confirmed all 13 existing multi-day plans,
the date and type constraints, row-level security and authenticated offline settlement.
The empty daily table from `20261209063459_english_daily_plans.sql` is archived in
`private` with application access revoked. Use the updated Web release, which writes and
deletes plans by ID. Refresh open plan-management tabs after deployment.

`20261208112948_custom_homework_single_window.sql` is applied to `rosie-tokyo`. Remote history and the validated homework completion-mode and schedule constraints were confirmed. Editing a legacy custom template opts it into the single-window format.

`20261208124108_task_homework_weekend_schedule.sql` is applied to `rosie-tokyo`. The remote migration record, nullable boolean column and existing row-level security were confirmed. A null setting preserves the existing template's schedule.

`20261208163733_time_tree_gem_exchange.sql` is applied to `rosie-tokyo`. Read-back confirmed the migration record and service-role-only commit function. It records the gem deduction and reward wallet entries in the same transaction.

Agents apply and verify migrations required by the current task under the standing
authorization in [AGENTS.md](../AGENTS.md#数据迁移执行偏好). Confirm the target project
and remote history first. When using the connected migration API, send only the intended
migration and use its recorded version for the local filename.

Create a new timestamped SQL file with `supabase migration new <name>`.
The direct database endpoint resets connections from this environment. Use
`scripts/supabase-migrations.mjs`, which routes the CLI through the linked
IPv4 session pooler without putting the password in the connection URL.
Enter the existing database password without showing it or saving it in
shell history:

```bash
read -rs 'SUPABASE_DB_PASSWORD?Supabase database password: '; echo
export SUPABASE_DB_PASSWORD
node scripts/supabase-migrations.mjs list
node scripts/supabase-migrations.mjs dry-run
# When the dry run contains only the intended migration:
node scripts/supabase-migrations.mjs push
unset SUPABASE_DB_PASSWORD
```

The dry run should show only the intended pending migration. Never use
`--include-all` to force historical files through.

The CLI's default direct connection returns `ECONNRESET` here even with the
correct password. The passwordless `cli_login_postgres` flow has also failed.
The session pooler connection succeeds. The password is not visible in the
Dashboard after creation; resetting it can interrupt clients using the old
password. Keep credentials out of Git and command output.

If a migration is applied through Supabase's migration API, use the version
recorded by that API for the local filename, and keep its SQL in this
directory. Do not also run it through the retired custom runner.

The legacy files and snapshot are retained for audit and recovery. Existing
references to old file paths should point to `legacy-migrations/`.

## Theater film bindings

`20261211064644_theater_harry_potter_film_series.sql` is applied to `rosie-tokyo`.
Remote read-back confirmed that the six published Harry Potter films retained their original
IDs, titles and four progress records, and occupy positions 1–6 in the published film series.

`20261205072741_theater_film_binding_management.sql` is applied to `rosie-tokyo`.
Read-back confirmed the archive column and publication constraint, the unique active
video binding index, the rebind trigger and service-role-only subtitle revision RPC.

`20261207072254_theater_collections.sql` is applied to `rosie-tokyo`. The collection
and season tables are service-role-only. Films retain their IDs and can optionally belong
to a season with a unique episode number. The publication RPC releases the collection
and its validated episodes in one transaction.

## Story sentence difficult words

`20261204144407_story_sentence_difficult_words.sql` is applied to `rosie-tokyo`.
Authenticated readers can read and add their own word or phrase marks by series,
volume, chapter and exact sentence. Read-back confirmed the migration record,
the owner policies and the grants for authenticated and anonymous roles.

`20261205082630_story_sentence_difficult_words_remove_own.sql` is applied to `rosie-tokyo`.
Read-back confirmed the migration record, the owner-scoped delete policy, enabled row-level
security, and the absence of an anonymous delete grant.

## English reading hard words

`20261212182931_english_hard_word_definitions.sql` is applied to `rosie-tokyo`.
Read-back confirmed the definition fields, enabled row-level security,
owner-only select, insert and update policies, and no anonymous access.
Dictionary entries are stored separately from practice history.

`20261212180654_english_hard_word_reviews.sql` is applied to `rosie-tokyo`.
Read-back confirmed the migration, review columns, owner-only read/insert/update
policies, enabled row-level security and authenticated execution of the invoker
RPC. Anonymous clients have no access to the table or RPC.

`20261205080806_english_reading_hard_words.sql` is applied to `rosie-tokyo`.
Read-back confirmed the migration record, owner-scoped read and insert
policies, and the absence of anonymous read and authenticated update grants.

## Course subjects

`20261208055141_task_course_aesthetic_education.sql` is applied to `rosie-tokyo`. Read-back confirmed that two existing courses were recategorized as 美育 and that the course-subject constraint accepts the new category.

## Homework board history

`20261208090903_time_tree_homework_board_schedule_history.sql` is applied to `rosie-tokyo`.
History includes occurrences by the plan dates saved on their board units. Read-back confirmed the
migration, the additional date lookup, and service-role-only execution of the existing history RPC.

## Course travel times

`20261201074606_task_course_travel_times.sql` is applied to `rosie-tokyo`. It adds per-course outbound and return travel in minutes and keeps timetable saves, travel-only edits and semester copies owner-scoped. The regular courses 厚海英语, 纳约 and 舞蹈 were initialized to 15/15, 30/30 and 30/30 minutes respectively on the daily learning account.

## Audio alignment

`20261125083627_audio_alignment.sql` was applied to `rosie-tokyo` on 2026-11-25
through the Supabase migration API. Read-back confirmed the migration record, RLS on
`audio_alignments`, service-role access for the timing RPCs, and the existing
whole-book narration binding for Winnie in Space.

## Vocabulary assessment

`20261118103008_vocabulary_assessments.sql` was applied to the hosted project on
2026-11-18. The version matches the Supabase migration API record. Both tables
have RLS enabled and are accessible through the service role. Reviewed banks
are published separately with the [assessment workflow](../packages/english/SHARED-VOCABULARY.md#词汇量测评).

Hosted migration `20261119033956_vocabulary_assessment_open_versions.sql` allows one
open attempt per user and model version. Remote read-back confirmed the partial unique
index is valid and the former user-only index has been removed.

## Exam migrations

The seven exam migrations were applied on 2026-11-13 after explicit user authorization,
using the connected Supabase migration API for project `yvukypevtqblhjdhkatb`.
Local filenames now match its recorded versions (`20261113092029` through
`20261113092155`); see [environment record](../docs/exams-environment-status.md).
The initial media migration failed transactionally and was corrected before successful
application. Do not rerun the superseded local version numbers.

The private recording bucket is created. Two full papers and two Trainer training bundles
are imported as drafts with private solutions. Media remains unbound, nothing is published, and no
application build/test suite has been run. `exams_private` must remain outside the exposed
Data API schemas. Browser roles have no direct access to exam tables/RPCs; application
requests use the independently authenticated service adapters.

The image workbench subsequently applied `20261113100647_exams_image_crop_jobs.sql`
and `20261113101051_exams_image_source_storage_boundary.sql`. Fourteen temporary original
pages are uploaded to private `exam-image-sources`; no finished crop is pre-approved by
this setup. Task deletion preserves electronic questions and finished media bindings.
See [image workbench](../docs/exams-image-workbench.md) for cleanup and manual acceptance.

`20261113111944_exams_image_task_reviews.sql` is also applied. It adds service-only human
review marks for image task cards, scoped to the exact bound file and guarded against
concurrent replacement/review edits. Automated crop preparation and these visual-review
marks remain separate from formal paper review/publication.

The permission SQL files under `supabase/tests/` remain manual test definitions;
metadata reads after migration do not substitute for their full behavioral assertions.

`20261113163105_exams_sentence_annotations.sql` is applied. The original unapplied
20261113153000 file was moved to this CLI-generated forward version. The existing
migration script ran from an isolated directory containing only applied history
and this migration; dry-run and push included only this file, without `--include-all`.
Remote history and `exam_sentence_annotations_ready() = true` were confirmed by
read-only queries. Unrelated pending migration 20261018040000 was not applied.
No application build or tests were run during the annotation migration; formal handwriting status follows below.

`20261113170244_exams_handwriting_assessment.sql` is an **applied** forward
migration for approved formal handwriting. It adds private append-only assessment
history, a bounded-stroke trigger and service-only grading/readiness RPCs. The app
keeps keyboard-only input until `exam_handwriting_ready()` is available. Do not push
unrelated pending migrations together; inspect the list/dry-run before application.

The user explicitly authorized this handwriting migration. The existing script's
dry-run and push ran from an isolated directory with only applied history plus
20261113170244; no `--include-all`, seeds or roles were used. Remote history and
`exam_handwriting_ready() = true` were read back successfully. Pending migration
20261018040000 remains unapplied. Receipt: `output/exams/rendering-upgrade/handwriting-migration-receipt.json`.
The demo route is preserved. Application build/tests and browser acceptance were not run.

`20261119121511_exam_listening_directory.sql` was applied to the hosted project on
2026-11-19 via the connected migration API. Read-back confirmed the draft directory column,
foreign keys for audio bookmarks, RLS on the private references table, and service-role
execution of `save_exam_listening_directory`.


`20261121173749_exam_live_edits.sql` was applied to `rosie-tokyo` on 2026-11-22
(Asia/Shanghai) through the Supabase migration API. Read-back confirmed the
publication guard, the private receipt table with RLS, and service-only exam
RPC access.

`20261202074936_exam_shared_resources.sql` and
`20261202075152_exam_default_whole_track_playback.sql` were applied to `rosie-tokyo`
on 2026-12-02. Current files are shared by content set, slot ID, audience and
purpose. New attempts pin immutable per-revision snapshots. Full listening
tracks without an authored program play once as recorded. Read-back confirmed
five playable listening bindings and passing database media readiness for both
Test 1 revisions, RLS on the shared file table, and service-only resource access.
Test 1 revision 1 is published, and revision 2 is a draft.

`20261202083058_repair_draft_exam_audio_durations.sql` was applied to `rosie-tokyo`
on 2026-12-02. It records the measured durations and readability of 19 existing
Baidu audio bindings for KET Test 2–4 and PET Test 1. Read-back confirmed all four
drafts pass the database media check. Their oral assessment guidance stays a
separate publication requirement.

## Lucky wheel workshop

`20261114122234_draw_wheel_workshop.sql` was applied via the connected Supabase
migration API to project `yvukypevtqblhjdhkatb` after explicit user authorization.
The local filename matches the recorded remote version. Only this migration was
applied; unrelated pending migrations were not included. Remote history and the
service-only workshop RPC permissions were read back. No application build/tests ran.

The user also authorized automatic execution of future task-required data migrations;
see the standing migration preference in root AGENTS.md. Inspect the exact scope and
remote history, apply the task's migration, and verify it without delegating execution
back to the user.

## Homework migration reconciliation (2026-11-15)

Applied through the connected migration API to `yvukypevtqblhjdhkatb`:
- `20261115104319_task_homework_include_weekends.sql`: preserves existing rows as true, defaults new rows to false.
- `20261115104405_apply_task_practice_presets.sql`: installs the missing owner-scoped, security-invoker preset function.

Local filenames match remote history; both migrations notify PostgREST to reload its schema.
Read-back confirmed the non-null boolean/default and authenticated-only preset execution.
Progression mode, quantity and grouped snapshots use existing JSON fields and need no further migration.
The unrelated historical `20261018040000_fold_calc_report_into_settlement.sql` remains pending.
No application build or tests were run.

`20261119140300_task_homework_zero_minutes.sql` was applied to the hosted project on
2026-11-19 via the connected migration API. Read-back confirmed the migration version and
the validated `task_homework_estimated_minutes_check` constraint allowing 0–120 minutes.

## Course priority

`20261125035931_task_course_priority.sql` was applied to `rosie-tokyo` on 2026-11-25
via the connected migration API. Read-back confirmed the P2 default, the validated
P0–P4 constraint, authenticated access to the owner-checked priority RPC, and
priority handling in the course save and semester copy functions.

## Life-tree tomato wallet and diary

`20261120012236_time_tree_shared_reward_wheel.sql` was applied to the hosted project on
2026-11-20. The life-tree box draw uses the shared enabled reward pool and stores the
frozen wheel in the prize receipt. Read-back confirmed the migration and service-only
execution of `read_time_tree_box_wheel`, including an empty pool response.

Applied in order via the connected migration API to `yvukypevtqblhjdhkatb` on
2026-11-18 (Asia/Shanghai). Local filenames match the remote history:

- `20261117204418_time_tree_tomato_wallet.sql` charges a tomato blind-box draw in the prize-reservation transaction.
- `20261117204428_time_tree_tomato_diary.sql` records the draw in the tomato diary in that transaction.

Read-back confirmed both versions and that the updated `commit_time_tree` retains service-role-only execution.

`20261117210030_time_tree_tomato_prices.sql` is also applied. The draw reads the active
blind-box price from the garden rules in the same transaction. Read-back confirmed the
price lookup, spending record and service-role-only execution.

## Shared English vocabulary

Applied via the connected migration API on 2026-11-18 (Asia/Shanghai):

- `20261118045218_shared_english_vocabulary.sql`
- `20261118045414_shared_english_vocabulary_progress.sql`

Read-back confirmed the original 6,032 position IDs, 6,029 active positions,
4,013 canonical headwords, and all 486 legacy mastery rows. Replay examined
841 adaptive word logs and produced 477 answer receipts and 119 spelling
progress rows. The current Web release retains its existing RLS-governed
catalog insert/update grants until the Web cutover. The FCE import and
application build/runtime acceptance remain separate. See
[the migration and import guide](../packages/english/SHARED-VOCABULARY.md).

## Database backups

The scheduled backup exports the hosted database and verifies its compressed
archive in Baidu Netdisk. See [backup setup and recovery](backup.md).

## Project files

The project media cutover moves project assets and private recordings to Baidu Netdisk.
See [project file storage](../docs/project-file-storage.md) for the source
inventory, resumable copy, and production cleanup steps.

## 电影剧场

`20261124064230_english_theater.sql` 已应用到 Rosie Web 使用的 `rosie-tokyo`
项目。迁移记录、三张表的行级安全和进度保存 RPC 已核对。影片和字幕继续存于
百度网盘，Supabase 保存文件绑定和个人学习记录。

`20261124084211_theater_video_formats.sql` 已应用到 `rosie-tokyo`。绑定记录接受
MP4、MKV 和 RMVB，播放副本可记录文件 ID、名称及指纹。迁移历史与三个约束均已核对，
实际网盘转码与浏览器播放待手动验收。

`20261124091000_theater_media_directories.sql` 已应用到 `rosie-tokyo`。按共享百度
账号保存剧场媒体目录，使用授权目录 ID 和并发版本。已核对迁移记录、行级安全、
仅服务端的读写权限，以及授权目录删除后级联清理设置的外键。

`20261124095602_theater_subtitle_revisions.sql` 已应用到 `rosie-tokyo`。远端已核对迁移记录、
待同步批次唯一索引、历史索引、行级安全以及服务角色的表和同步确认函数权限。
同步完成后将字幕绑定更新和修订归档写入同一事务。

`20261125105801_theater_external_audio.sql` 于 2026-11-25 通过 Supabase 迁移 API
应用到 `rosie-tokyo`。远端已核对迁移记录、四个可空音轨字段、已验证的外置音轨约束、
片库行级安全及服务角色读取权限。片库字段查询已恢复，浏览器播放待手动验收。

## 离线学习结算

`20261124070850_offline_learning_settlement.sql` 已应用到 `rosie-tokyo`。
数学练习和英语周计划通过账号内唯一的操作编号补传，提交与回执在同一事务保存。
远端已核对迁移记录、私有回执表的行级安全，以及两个结算 RPC 的登录角色权限。
匿名角色没有结算权限，浏览器角色不能读取回执表。

`20261124072851_theater_subtitle_jobs.sql` 已应用到 `rosie-tokyo`。迁移记录、
任务表的行级安全、仅服务端读取权限、任务领取函数和 Cron 注册已核对。
电影剧场找不到可用字幕时排入百炼原声转写，完成后把 SRT 保存至影片所在网盘目录。

已部署的服务通过 `THEATER_SUBTITLE_WORKER_ORIGIN`、`NEXT_PUBLIC_APP_URL`
或 Vercel 生产域名取得公开 HTTPS 地址，首次排队时由服务端登记后台地址。
异步转写复用百炼配置，也可用 `THEATER_ASR_BASE_URL` 和
`THEATER_ASR_API_KEY` 单独配置。实际影片转写待验收。

## 周期作业完成方式

迁移 `20261128004743_periodic_homework_completion.sql` 已应用到 `rosie-tokyo`。
已核对远端版本、允许空值的 `task_homework.completion_mode`、生效的排期约束，以及周期历史和每日统计涉及的五个数据库函数。
旧记录的空值保留原有排期。新模式的完成次数独立于周窗口天数。

## 数学专题随机卷

迁移 `20261129080213_math_topic_worksheets.sql` 已应用到 `rosie-tokyo`。已核对远端版本、账号／专题／卷号联合主键、自动题数列和行级安全策略。登录用户可读取和新增自己的试卷快照，重复保存沿用首次记录。

迁移 `20261202122710_math_extra_practice_papers.sql` 已应用到 `rosie-tokyo`。已核对迁移版本、行级安全、浏览器角色无读取权限、服务角色的读写权限以及约束和索引。课外题 API 按账号读取冻结试卷，并通过修订版本处理并发暂存和交卷。

## 数学题图按讲次存储

迁移 `20261204060003_math_lesson_image_paths.sql` 已应用到 `rosie-tokyo`（`ypiapdlbtwbvtpnwlvbx`）。管理员可绑定 `lessons/` 下按讲次存放的题面图和题解图，原有 `figures/`、`analysis/` 和 `summaries/` 路径继续可用。试点已核对 10 个新绑定和 2 个原绑定。
