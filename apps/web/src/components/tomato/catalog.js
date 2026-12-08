export const PRESETS = [
  { id: "chick", label: "🐣 小鸡起步 10分", focus: 10, shortBreak: 3, longBreak: 10 },
  { id: "bunny", label: "🐰 小兔冲刺 15分", focus: 15, shortBreak: 5, longBreak: 12 },
  { id: "classic", label: "🍅 经典番茄 25分", focus: 25, shortBreak: 5, longBreak: 15 },
  { id: "scholar", label: "🚀 学霸挑战 40分", focus: 40, shortBreak: 10, longBreak: 20 }
];

export const TASK_STICKERS = ["📚", "📖", "🎹", "🎨", "🧮", "🧩", "✍️", "🧹"];
export const COUPON_ICONS = ["🍦", "📺", "🏞️", "🎲", "🍕", "🛍️", "🎡", "🎨"];

export const AMBIENT_CHANNELS = [
  { id: "rain", name: "窗边小雨", emoji: "🌧️", desc: "沙沙绵密雨声" },
  { id: "forest", name: "森林微风", emoji: "🌲", desc: "树叶沙沙与鸟鸣" },
  { id: "fire", name: "暖暖壁炉", emoji: "🔥", desc: "噼啪木柴暖意" },
  { id: "ocean", name: "海边小浪", emoji: "🌊", desc: "轻柔舒缓海浪声" },
  { id: "chimes", name: "梦幻风铃", emoji: "🎵", desc: "清脆五音阶风铃" },
  { id: "tick", name: "木头轻滴答", emoji: "🕰️", desc: "专注时柔和报时" }
];

export const WELLNESS_TIPS = [
  "👀 看看窗外远处的绿色树叶 20 秒，让小眼睛放松一下~",
  "🙆 举起双手向天空伸个大懒腰，再轻轻放下吧！",
  "💧 去喝一小口温开水，给大脑加加油！",
  "🌬️ 跟着上面的绿色呼吸球，慢慢深呼吸 3 次~",
  "🦒 轻轻向左向右转一转小脖子，肩膀不要耸起来哦！",
  "🤸 站起来原地小跳 10 下，让身体充满活力！"
];

export const BADGES = [
  { id: "first_tomato", icon: "🌱", name: "初次发芽", desc: "完成第 1 个小番茄", target: 1, metric: "totalTomatoes" },
  { id: "five_tomatoes", icon: "🍅", name: "小小种植园主", desc: "累计收获 5 颗番茄", target: 5, metric: "totalTomatoes" },
  { id: "twenty_tomatoes", icon: "🧺", name: "大丰收篮子", desc: "累计收获 20 颗番茄", target: 20, metric: "totalTomatoes" },
  { id: "first_task", icon: "✅", name: "计划小达人", desc: "完成第 1 个小任务", target: 1, metric: "totalTasksDone" },
  { id: "ten_tasks", icon: "📚", name: "作业清零王", desc: "累计完成 10 个小任务", target: 10, metric: "totalTasksDone" },
  { id: "sixty_mins", icon: "⏱️", name: "专注小超人", desc: "累计专注满 60 分钟", target: 60, metric: "totalMinutes" },
  { id: "three_hundred_mins", icon: "🚀", name: "时间旅行家", desc: "累计专注满 300 分钟", target: 300, metric: "totalMinutes" },
  { id: "streak_3", icon: "🔥", name: "三日好习惯", desc: "连续 3 天完成专注", target: 3, metric: "bestStreak" },
];

export const SAMPLE_TASKS = [
  { title: "完成今天的数学练习", icon: "🧮", est: 2 },
  { title: "大声朗读语文课文或绘本", icon: "📖", est: 1 },
  { title: "整理书包和小书桌", icon: "🧹", est: 1 }
];

export const DEFAULT_COUPONS = [
  { id: "c1", icon: "📺", title: "看 20 分钟喜欢的动画片", cost: 15 },
  { id: "c2", icon: "🍦", title: "吃一个美味小冰淇淋", cost: 20 },
  { id: "c3", icon: "🎲", title: "和爸爸妈妈玩一次桌游", cost: 25 },
  { id: "c4", icon: "🏞️", title: "周末去公园野餐或放风筝", cost: 40 }
];
