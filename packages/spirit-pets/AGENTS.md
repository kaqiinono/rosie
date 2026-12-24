# 灵宠图鉴与成长

- `SpiritEvolution` 和 `SpiritCompanion` 只负责呈现。升级以累计经验为准，角色选择的旧形态不改变等级。每笔成长最多自动庆祝一次，跨级展示全部解锁形态。相册和演示直接传入事件，回放不请求扣款、领奖或回执。
- Web 的 `Celebrations.tsx` 通过 `/api/spirit-pets/celebration` 领取待播事件。学科只使用 UI 插槽，答题信号随练习结束而清除。偏好入口为 `/setting/spirit-pets`。默认安静，关闭学习陪伴后仍可手动投喂，自动进化独立设置。
- `PlanCompanion` 复用今日计划的四科学习卡。北京时间当日才可保存一张纪念卡，手动打卡与实际练习分别标记。计划快照不作为发奖依据。指定教学题目时服务端仍需从已学候选中匹配，找不到时不自动换题。

`@rosie/spirit-pets` 通过 `@rosie/ui` 提供图鉴、动画、成长条、投喂选择器和故事。包内用相对路径。数据、路由、账号和背包持久化由 Web 处理。

- `src/catalog.ts` 和 `catalog.json` 维护七只灵宠的图鉴、八阶形态、故事和题目。`src/media.ts` 指向 `apps/web/public/pets/spirits/v1/`，素材来自 Rosie-Spirit-Pets 2.1.0。场景使用 MP4，透明挂件使用 WebP，减少动态效果或节流时展示静态图。
- `src/growth.ts` 复用 `@rosie/core/spirit-feeding` 的四元素兑换比例，以累计经验计算等级。每 100 点进化一次，700 点达到 Lv.8。元素须整组消耗，单次可跨级，超过满级的选择不可确认。实际扣款和升级以服务端返回为准。
- `SpiritGallery` 默认只能回看已解锁形态。正式路由 `/spirit-pets` 在 `apps/web/src/components/spirit-pets/SpiritHome.tsx` 组装档案，通过 `useSpiritPets` 获取真实进度。白泽接受四种元素，青龙、玄武、独角兽和狻猊接受各自学科元素。九尾狐按每颗番茄 5 EXP 培养，和生命树共用余额。貔貅通过订正、巩固和挑战成长，首次获得经验时自动领养。
- `ExchangePanel`、`FoodShop`、`FoodBag` 和 `FoodInteraction` 由正式小铺与模拟背包共用，数据和动作由 Web 传入。七宠均可吃食物，满级也可互动。单宠喂食和聚餐均消耗一份库存，不增加经验。正式互动根据服务器回执展示参与伙伴。食物插图使用 JSX，动效在 `food.css` 中维护。
- 正式页的 `PixiuPanel` 展示四科错题、知识宝石和当日进度。`ActivitySession` 承载挑战及巩固，首答锁科、逐题保存、判题和奖励去重均由服务端控制。首页、今日计划和错题本读取同一份状态。
- `SpiritEntry` 和 `SpiritFeedingHost` 复用 `SpiritFeedDrawer`。练习结算只负责提供投喂入口。练习奖励限制的可选数量传给 `FeedPanel.allowance`，实际余额始终传给 `wallet`。显式确认后才提交，使用投喂前的累计经验防止过期请求。
- 正式首页默认呈现七宠总览。带 pet 参数的地址仍打开成长图鉴。装扮由 `Outfit.tsx` 按形态定位，挂件、聚餐和生命树复用相同图层。变更原图时保留旧照片所用素材。守护位仅允许 Lv.8，独立于随行位。
- 成长相册从 `/api/spirit-pets/album` 分页读取。拍照与穿戴由 `change_spirit_pet` 保存。教学复用已练题库和手写板，`/api/spirit-pets/teach` 只提交到独立教学表，不写学科成绩或貔貅奖励。
- `/demos` 进入 `/dev-preview/spirit-pets` 后由 `SpiritPreview` 显式启用 `previewAll`。模拟背包、模拟投喂、貔貅练习和透明场景试放都留在 Web 预览组件中。预览不访问个人灵宠接口，不持久化进度。
