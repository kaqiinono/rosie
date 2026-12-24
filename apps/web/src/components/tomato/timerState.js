import { AMBIENT_CHANNELS, BADGES, DEFAULT_COUPONS } from "./catalog"
import { dayOf, shift } from "@/lib/time-tree/types"
import { FOCUS_HISTORY_LIMIT } from "@/lib/time-tree/focusHistory"

export function todayKey(date = new Date()) {
  return dayOf(date);
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultState(isDemo) {
  const focusMinutes = isDemo ? 10 : 25;
  return {
    version: 1,
    settings: {
      focusMinutes,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakInterval: 4,
      chimeStyle: "marimba",
      voiceEnabled: true,
      uiSoundEnabled: true,
      ambientFocusOnly: true,
      autoStartBreak: false,
      strictGuard: true,
      parentLock: true,
      ambientMasterVol: 45
    },
    timer: {
      mode: "focus",          // focus | shortBreak | longBreak
      status: "idle",         // idle | running | paused
      roundIndex: 1,
      totalMs: focusMinutes * 60 * 1000,
      remainingMs: focusMinutes * 60 * 1000,
      endTimestamp: null,
      activeTaskId: null,
      activePresetId: isDemo ? null : "classic"
    },
    stars: 12,                // Welcome starter stars so kids can try the shop!
    totalTasksDone: 0,
    unlockedBadges: [],
    tasks: isDemo ? [] : [
      { id: "t_demo_1", title: "专心写完第一页作业", icon: "📚", est: 2, doneTomatoes: 0, completed: false },
      { id: "t_demo_2", title: "读 15 分钟趣味绘本", icon: "📖", est: 1, doneTomatoes: 0, completed: false }
    ],
    history: [],              // { id, mode, minutes, taskTitle, starsEarned, dateKey, timeLabel }
    dailyStats: {},           // { [dateKey]: { tomatoes, minutes } }
    coupons: DEFAULT_COUPONS.map((c) => ({ ...c })),
    redeemedCoupons: [],      // { id, icon, title, cost, redeemedAt, fulfilled }
    ambientActive: {}         // { rain: false, ... }
  };
}

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function text(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function number(value, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function boolean(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function list(value, fallback, map) {
  return Array.isArray(value) ? value.filter(item => typeof record(item).id === "string").map(map) : fallback;
}

function coupon(value) {
  return { id: value.id, title: text(value.title), icon: text(value.icon), cost: number(value.cost, 20, 5, 200) };
}

/** Normalizes the original v1 save format at both the server and file-import boundary. */
export function loadTimerState(input, isDemo) {
  const raw = record(input);
  const defaults = createDefaultState(isDemo);
  const settings = record(raw.settings);
  const timer = record(raw.timer);
  const defaultSettings = defaults.settings;
  const focusMinutes = number(settings.focusMinutes, defaultSettings.focusMinutes, 1, 90);
  const mode = ["focus", "shortBreak", "longBreak"].includes(timer.mode) ? timer.mode : "focus";
  const endTimestamp = typeof timer.endTimestamp === "number" && Number.isFinite(timer.endTimestamp) && timer.endTimestamp > 0 ? timer.endTimestamp : null;
  const status = timer.status === "running" && endTimestamp !== null ? "running" : timer.status === "paused" ? "paused" : "idle";
  const totalMs = number(timer.totalMs, focusMinutes * 60_000, 1_000, 95 * 60_000);
  const dailyStats = Object.fromEntries(Object.entries(record(raw.dailyStats))
    .filter(([key]) => /^\d{4}-\d{2}-\d{2}$/u.test(key))
    .map(([key, value]) => {
      const day = record(value);
      return [key, { tomatoes: number(day.tomatoes, 0), minutes: number(day.minutes, 0) }];
    }));

  return {
    version: 1,
    settings: {
      focusMinutes,
      shortBreakMinutes: number(settings.shortBreakMinutes, defaultSettings.shortBreakMinutes, 1, 30),
      longBreakMinutes: number(settings.longBreakMinutes, defaultSettings.longBreakMinutes, 5, 45),
      longBreakInterval: Math.trunc(number(settings.longBreakInterval, defaultSettings.longBreakInterval, 2, 6)),
      chimeStyle: ["marimba", "musicbox", "twinkle", "bell"].includes(settings.chimeStyle) ? settings.chimeStyle : defaultSettings.chimeStyle,
      voiceEnabled: boolean(settings.voiceEnabled, defaultSettings.voiceEnabled),
      uiSoundEnabled: boolean(settings.uiSoundEnabled, defaultSettings.uiSoundEnabled),
      ambientFocusOnly: boolean(settings.ambientFocusOnly, defaultSettings.ambientFocusOnly),
      autoStartBreak: boolean(settings.autoStartBreak, defaultSettings.autoStartBreak),
      strictGuard: boolean(settings.strictGuard, defaultSettings.strictGuard),
      parentLock: boolean(settings.parentLock, defaultSettings.parentLock),
      ambientMasterVol: number(settings.ambientMasterVol, defaultSettings.ambientMasterVol, 0, 100),
    },
    timer: {
      mode,
      status,
      focusRound: status !== "idle" && mode === "focus" && typeof timer.focusRound === "string"
        && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(timer.focusRound) ? timer.focusRound : undefined,
      roundIndex: Math.trunc(number(timer.roundIndex, defaults.timer.roundIndex, 1, 6)),
      totalMs,
      remainingMs: number(timer.remainingMs, totalMs, 0, totalMs),
      endTimestamp: status === "running" ? endTimestamp : null,
      activeTaskId: typeof timer.activeTaskId === "string" ? timer.activeTaskId : null,
      activePresetId: timer.activePresetId === null ? null : text(timer.activePresetId, defaults.timer.activePresetId),
    },
    stars: number(raw.stars, defaults.stars),
    totalTasksDone: number(raw.totalTasksDone, defaults.totalTasksDone),
    unlockedBadges: Array.isArray(raw.unlockedBadges)
      ? [...new Set(raw.unlockedBadges.filter(id => BADGES.some(badge => badge.id === id)))]
      : [],
    tasks: list(raw.tasks, defaults.tasks, task => ({
      id: task.id, title: text(task.title), icon: text(task.icon, "📚"), est: Math.trunc(number(task.est, 1, 1, 9)),
      doneTomatoes: Math.trunc(number(task.doneTomatoes, 0)), completed: boolean(task.completed, false),
    })),
    history: list(raw.history, defaults.history, entry => ({
      id: entry.id, mode: text(entry.mode, "focus"), minutes: number(entry.minutes, 0),
      taskTitle: text(entry.taskTitle), starsEarned: number(entry.starsEarned, 0), dateKey: text(entry.dateKey),
      timeLabel: text(entry.timeLabel), ...(typeof entry.varietyEmoji === "string" ? { varietyEmoji: entry.varietyEmoji } : {}),
    })).slice(0, FOCUS_HISTORY_LIMIT),
    dailyStats,
    coupons: list(raw.coupons, defaults.coupons, coupon),
    redeemedCoupons: list(raw.redeemedCoupons, defaults.redeemedCoupons, entry => ({
      ...coupon(entry), fulfilled: boolean(entry.fulfilled, false), redeemedAt: text(entry.redeemedAt),
    })),
    ambientActive: Object.fromEntries(AMBIENT_CHANNELS
      .filter(channel => record(raw.ambientActive)[channel.id] === true).map(channel => [channel.id, true])),
  };
}

// Count unique Beijing dates. Yesterday's streak stays visible until today ends.
export function currentStreak(activeDates, today) {
  let cursor = activeDates.has(today) ? today : shift(today, -1);
  let count = 0;
  while (activeDates.has(cursor)) {
    count++;
    cursor = shift(cursor, -1);
  }
  return count;
}

export function computeStreakMetrics(days, now = new Date()) {
  const activeDates = Object.keys(days)
    .filter((k) => (days[k].tomatoes || 0) > 0)
    .sort();
  if (activeDates.length === 0) return { current: 0, best: 0 };

  const current = currentStreak(new Set(activeDates), todayKey(now));

  // Best streak
  let best = 0;
  let run = 0;
  let prevTime = null;
  for (const k of activeDates) {
    const [y, m, d] = k.split("-").map(Number);
    const t = new Date(y, m - 1, d).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prevTime = t;
  }
  return { current, best };
}

export function getBadgeMetrics(state) {
  const totalTomatoes = Object.values(state.dailyStats).reduce((sum, day) => sum + (day.tomatoes || 0), 0);
  const totalMinutes = Object.values(state.dailyStats).reduce((s, d) => s + (d.minutes || 0), 0);
  const { current, best } = computeStreakMetrics(state.dailyStats);
  return {
    totalTomatoes,
    totalMinutes,
    totalTasksDone: state.totalTasksDone,
    currentStreak: current,
    bestStreak: Math.max(best, current),
  };
}

export function getModeDurationMs(settings, mode) {
  if (mode === "shortBreak") return settings.shortBreakMinutes * 60 * 1000;
  if (mode === "longBreak") return settings.longBreakMinutes * 60 * 1000;
  return settings.focusMinutes * 60 * 1000;
}

export function computeCurrentRemainingMs(timer, now = Date.now()) {
  if (timer.status === "running" && timer.endTimestamp) {
    return Math.max(0, timer.endTimestamp - now);
  }
  return Math.max(0, timer.remainingMs);
}
