import { AMBIENT_CHANNELS, BADGES, COUPON_ICONS, PRESETS, SAMPLE_TASKS, TASK_STICKERS, WELLNESS_TIPS } from "./catalog";
import { createTimerAudio } from "./timerAudio";
import { renderMascotSvg } from "./mascot";
import { computeCurrentRemainingMs, computeStreakMetrics, createDefaultState, formatClock, getBadgeMetrics, getModeDurationMs, loadTimerState, todayKey, uid } from "./timerState";

export function mountTimer(root, { initialState, isDemo, onSave, notify, requestNotification, renderTasks: setTasks, renderRewards: setRewards, renderStats: setStats }) {
  const lifetime = new AbortController();
  const timeouts = new Set();
  const frames = new Set();

  function element(id) {
    return root.querySelector("#" + id);
  }

  function listen(target, type, callback) {
    target.addEventListener(type, callback, { signal: lifetime.signal });
  }

  function later(callback, ms) {
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      callback();
    }, ms);
    timeouts.add(id);
    return id;
  }

  function requestFrame(callback) {
    const id = window.requestAnimationFrame(time => {
      frames.delete(id);
      callback(time);
    });
    frames.add(id);
    return id;
  }

  let state = loadTimerState(initialState, isDemo);
  if (!state.timer.activeTaskId) {
    state.timer.activeTaskId = state.tasks.find(task => !task.completed)?.id ?? null;
  }
  const AUDIO = createTimerAudio(() => state);

  function saveState() {
    if (!isDemo) onSave?.(structuredClone(state));
  }

  /* ==========================================================================
     5. REWARDS, BADGES & STATS COMPUTATION
  ========================================================================== */
  function evaluateBadges() {
    const metrics = getBadgeMetrics(state);
    const newlyUnlocked = [];
    BADGES.forEach((b) => {
      const val = metrics[b.metric] || 0;
      if (val >= b.target && !state.unlockedBadges.includes(b.id)) {
        state.unlockedBadges.push(b.id);
        newlyUnlocked.push(b);
      }
    });
    return newlyUnlocked;
  }

  /* ==========================================================================
     6. CONFETTI & TOAST HELPERS
  ========================================================================== */
  function showToast(icon, message) {
    const stack = element("toast-stack");
    const el = document.createElement("div");
    el.className = "toast-item";
    const iconNode = document.createElement("span");
    iconNode.style.fontSize = "20px";
    iconNode.textContent = icon;
    const messageNode = document.createElement("span");
    messageNode.textContent = message;
    el.append(iconNode, messageNode);
    stack.appendChild(el);
    later(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(20px)";
      el.style.transition = "all 0.25s ease";
      later(() => el.remove(), 260);
    }, 3200);
  }

  function launchConfetti(count = 75) {
    const canvas = element("confetti-canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#FF6B5B", "#FFB703", "#43B97F", "#8B5CF6", "#FF85A1", "#38BDF8"];
    const particles = Array.from({ length: count }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 12,
      vy: -Math.random() * 11 - 4,
      size: 6 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25
    }));

    let frames = 0;
    function draw() {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.36;
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (p.y < canvas.height + 30) alive = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.restore();
      }
      if (alive && frames < 160) {
        requestFrame(draw);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    requestFrame(draw);
  }

  /* ==========================================================================
     7. TIMER ENGINE (Drift-Free Timestamp Sync)
  ========================================================================== */
  let completionHandledForEndTs = null;
  let lastExprRendered = null;
  let currentWellnessIdx = 0;
  let pendingGuardAction = null;
  let pendingParentCallback = null;
  let currentMathExpected = 0;
  let autoBreakTimer;

  function getMascotExpression() {
    if (state.timer.status === "running") {
      return state.timer.mode === "focus" ? "focus" : "break";
    }
    if (state.timer.status === "paused") return "paused";
    return state.timer.mode === "focus" ? "idle" : "break";
  }

  function startTimer() {
    const rem = Math.max(1000, computeCurrentRemainingMs(state.timer));
    state.timer.status = "running";
    state.timer.endTimestamp = Date.now() + rem;
    completionHandledForEndTs = null;
    AUDIO.playStartSound();
    AUDIO.syncAmbient();
    if (state.timer.mode === "focus") {
      AUDIO.speak("开始专注啦，小番茄和你一起加油！");
    }
    saveState();
    updateTimerUI(true);
  }

  function pauseTimer() {
    if (state.timer.status !== "running") return;
    state.timer.remainingMs = computeCurrentRemainingMs(state.timer);
    state.timer.status = "paused";
    state.timer.endTimestamp = null;
    AUDIO.playPop(420);
    AUDIO.syncAmbient();
    saveState();
    updateTimerUI(true);
  }

  function resetTimer() {
    const full = getModeDurationMs(state.settings, state.timer.mode);
    state.timer.status = "idle";
    state.timer.totalMs = full;
    state.timer.remainingMs = full;
    state.timer.endTimestamp = null;
    AUDIO.playPop(380);
    AUDIO.syncAmbient();
    saveState();
    updateTimerUI(true);
  }

  function switchMode(newMode) {
    const full = getModeDurationMs(state.settings, newMode);
    state.timer.mode = newMode;
    state.timer.status = "idle";
    state.timer.totalMs = full;
    state.timer.remainingMs = full;
    state.timer.endTimestamp = null;
    root.setAttribute("data-theme", newMode);
    AUDIO.syncAmbient();
    saveState();
    updateTimerUI(true);
  }

  function addFiveMinutes() {
    const extra = 5 * 60 * 1000;
    const maxMs = 95 * 60 * 1000;
    const currentRem = computeCurrentRemainingMs(state.timer);
    const nextRem = Math.min(maxMs, currentRem + extra);
    const added = nextRem - currentRem;
    state.timer.totalMs += added;
    state.timer.remainingMs = nextRem;
    if (state.timer.status === "running") {
      state.timer.endTimestamp = Date.now() + nextRem;
    }
    AUDIO.playPop(640);
    showToast("➕", "已延长 5 分钟，继续加油哦！");
    saveState();
    updateTimerUI(true);
  }

  function advanceNextMode(autoStart = false) {
    if (autoBreakTimer !== undefined) {
      window.clearTimeout(autoBreakTimer);
      timeouts.delete(autoBreakTimer);
      autoBreakTimer = undefined;
    }
    if (state.timer.mode === "focus") {
      const isLong = state.timer.roundIndex >= state.settings.longBreakInterval;
      const nextMode = isLong ? "longBreak" : "shortBreak";
      if (isLong) state.timer.roundIndex = 1;
      else state.timer.roundIndex += 1;
      switchMode(nextMode);
    } else {
      switchMode("focus");
    }
    if (autoStart) startTimer();
  }

  function sendDesktopNotification(title, body) {
    notify(title, body);
  }

  function handleSessionComplete() {
    const finishedEndTs = state.timer.endTimestamp || Date.now();
    if (completionHandledForEndTs === finishedEndTs) return;
    completionHandledForEndTs = finishedEndTs;

    const completedMode = state.timer.mode;
    const durationMins = Math.max(1, Math.round(state.timer.totalMs / 60000));
    state.timer.status = "idle";
    state.timer.remainingMs = 0;
    state.timer.endTimestamp = null;

    AUDIO.syncAmbient();
    AUDIO.playChime();
    launchConfetti(completedMode === "focus" ? 90 : 45);

    if (isDemo) {
      if (completedMode === "focus") {
        showToast("🍅", "小番茄熟透啦！休息一下吧。");
      } else {
        showToast("🌱", "休息结束，准备开始新一轮专注吧。");
      }
      advanceNextMode();
      return;
    }

    const activeTask = state.tasks.find((t) => t.id === state.timer.activeTaskId);
    const taskLabel = activeTask ? activeTask.title : "自由专注";

    if (completedMode === "focus") {
      const earnedStars = 5;
      const dk = todayKey();
      const nowTime = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

      state.stars += earnedStars;
      if (!state.dailyStats[dk]) state.dailyStats[dk] = { tomatoes: 0, minutes: 0 };
      state.dailyStats[dk].tomatoes += 1;
      state.dailyStats[dk].minutes += durationMins;

      state.history.unshift({
        id: uid("hist"),
        mode: "focus",
        minutes: durationMins,
        taskTitle: taskLabel,
        starsEarned: earnedStars,
        dateKey: dk,
        timeLabel: `${dk.slice(5)} ${nowTime}`
      });
      if (state.history.length > 80) state.history.length = 80;

      if (activeTask && !activeTask.completed) {
        activeTask.doneTomatoes += 1;
      }

      const newBadges = evaluateBadges();
      saveState();
      refreshAllViews();

      AUDIO.speak(`太棒啦！你收获了一颗小番茄，获得 ${earnedStars} 颗小星星！`);
      sendDesktopNotification("🍅 小番茄成熟啦！", `完成 ${durationMins} 分钟【${taskLabel}】，收获小番茄 +${earnedStars}⭐`);

      // Populate Celebration Modal
      element("celeb-mascot").innerHTML = renderMascotSvg("celebrate", 148);
      element("celeb-title").textContent = "🎉 太棒啦！小番茄熟透啦！";
      element("celeb-subtitle").textContent = `你专心完成了 ${durationMins} 分钟的「${taskLabel}」`;
      const badgeHtml = newBadges.length
        ? `<div style="margin-top:10px; padding-top:10px; border-top:1.5px dashed var(--border-soft); font-weight:900; color:#b7791f;">🏅 解锁新勋章：${newBadges.map((b) => `${b.icon} ${b.name}`).join("、")}</div>`
        : "";
      element("celeb-rewards-box").innerHTML = `
        <div style="font-size:17px; font-weight:900; margin-bottom:4px;">🍅 收获一颗小番茄</div>
        <div style="font-size:16px; font-weight:900; color:#b7791f;">⭐ 获得奖励 +${earnedStars} 颗小星星</div>
        ${badgeHtml}
      `;
      const isLongNext = state.timer.roundIndex >= state.settings.longBreakInterval;
      const nextBtn = element("btn-celeb-next");
      nextBtn.textContent = isLongNext ? "🌈 开启大大休息" : "🌱 开启短暂休息";
      openModal("modal-celebration");

      if (state.settings.autoStartBreak) {
        autoBreakTimer = later(() => {
          closeModal("modal-celebration");
          advanceNextMode(true);
        }, 2200);
      }
    } else {
      saveState();
      AUDIO.speak("休息时间结束啦，准备好开始新一轮专注了吗？");
      sendDesktopNotification("🌱 休息结束", "精神满满，回来继续种植小番茄吧！");
      element("celeb-mascot").innerHTML = renderMascotSvg("idle", 148);
      element("celeb-title").textContent = "🌱 休息充能完成！";
      element("celeb-subtitle").textContent = "身体和眼睛都好好休息过啦~";
      element("celeb-rewards-box").innerHTML = `<div style="font-size:15px; font-weight:800;">准备好了就点击下方按钮，继续挑战下一颗小番茄吧！</div>`;
      element("btn-celeb-next").textContent = "🍅 开始专注学习";
      openModal("modal-celebration");
    }
  }

  function tickLoop() {
    if (state.timer.status === "running") {
      const rem = computeCurrentRemainingMs(state.timer);
      state.timer.remainingMs = rem;
      if (rem <= 0) {
        handleSessionComplete();
        return;
      }
      updateTimerUI(false, true);
    }
  }

  /* ==========================================================================
     8. UI RENDERING (Incremental Timer Updates + Clean Tab Views)
  ========================================================================== */
  const RING_CIRCUMFERENCE = 2 * Math.PI * 122;

  function updateTimerUI(forceMascot = false, clockOnly = false) {
    const remMs = computeCurrentRemainingMs(state.timer);
    const totalMs = Math.max(1000, state.timer.totalMs);
    const progress = Math.min(1, Math.max(0, 1 - remMs / totalMs));
    const clockStr = formatClock(remMs / 1000);

    root.setAttribute("data-theme", state.timer.mode);

    // Ring offset
    const ringEl = element("ring-progress");
    ringEl.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
    ringEl.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - progress)}`;

    // The clock also appears in the focus overlay.
    element("countdown-display").textContent = clockStr;
    element("zen-countdown").textContent = clockStr;

    // Growth bar (shown for Focus mode; during breaks shows relax meter)
    const growthBar = element("growth-bar");
    const wellnessBox = element("wellness-box");
    if (state.timer.mode === "focus") {
      growthBar.style.display = "block";
      wellnessBox.style.display = "none";
      element("growth-fill").style.width = `${(progress * 100).toFixed(1)}%`;
      const stageIdx = progress >= 0.95 ? 4 : progress >= 0.7 ? 3 : progress >= 0.45 ? 2 : progress >= 0.2 ? 1 : 0;
      root.querySelectorAll(".growth-step").forEach((el, idx) => {
        el.classList.toggle("reached", idx <= stageIdx);
        el.classList.toggle("current", idx === stageIdx && state.timer.status === "running");
      });
    } else {
      growthBar.style.display = "none";
      wellnessBox.style.display = isDemo ? "none" : "flex";
    }

    // Mascot SVG (re-render only when expression actually changed!)
    const expr = getMascotExpression();
    const mascotKey = expr;
    if (forceMascot || lastExprRendered !== mascotKey) {
      lastExprRendered = mascotKey;
      element("mascot-stage").innerHTML = renderMascotSvg(expr, 184);
      element("zen-mascot-slot").innerHTML = renderMascotSvg(expr, 204);
    }

    // Speech Bubble
    let speech = `元气小番茄准备好陪你一起成长啦！`;
    if (state.timer.mode === "focus") {
      if (state.timer.status === "running") {
        speech = progress > 0.75 ? "快要成熟啦！最后几分钟坚持住~" : "专心致志的时候，小番茄在慢慢变红哦~";
      } else if (state.timer.status === "paused") {
        speech = "先歇一口气，准备好再点继续吧~";
      }
    } else if (state.timer.mode === "shortBreak") {
      speech = "课间休息时间！看看远处，伸伸懒腰吧~";
    } else {
      speech = "哇！完成一整轮啦，快去好好大放松一下！";
    }
    element("mascot-speech").textContent = speech;
    element("zen-speech").textContent = speech;
    if (clockOnly) return;

    // Buttons
    const mainBtn = element("btn-start-pause");
    const zenBtn = element("btn-zen-start-pause");
    if (state.timer.status === "running") {
      mainBtn.textContent = "⏸️ 暂停一下";
      zenBtn.textContent = "⏸️ 暂停一下";
    } else if (state.timer.status === "paused") {
      mainBtn.textContent = "▶️ 继续加油";
      zenBtn.textContent = "▶️ 继续加油";
    } else {
      mainBtn.textContent = state.timer.mode === "focus" ? "▶️ 开始专注" : "▶️ 开始休息";
      zenBtn.textContent = state.timer.mode === "focus" ? "▶️ 开始专注" : "▶️ 开始休息";
    }

    // Mode Tabs & Presets
    root.querySelectorAll(".mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === state.timer.mode);
    });
    renderPresetsStrip();
    renderCycleDots();
    renderActiveTaskBanner();
  }

  function renderPresetsStrip() {
    const container = element("presets-strip");
    container.innerHTML = PRESETS.map((p) => {
      const active = state.settings.focusMinutes === p.focus && state.settings.shortBreakMinutes === p.shortBreak;
      return `<button class="preset-chip ${active ? "active" : ""}" data-preset-id="${p.id}">${p.label}</button>`;
    }).join("") + `<button class="preset-chip" id="btn-preset-custom">🎨 自定义(${state.settings.focusMinutes}分)</button>`;
  }

  function renderCycleDots() {
    const total = state.settings.longBreakInterval;
    element("cycle-label").textContent = `第 ${state.timer.roundIndex} / ${total} 轮`;
    const dots = [];
    for (let i = 1; i <= total; i++) {
      const isDone = i < state.timer.roundIndex;
      const isCurr = i === state.timer.roundIndex;
      dots.push(`<span class="cycle-dot ${isDone ? "done" : ""} ${isCurr ? "current" : ""}">${isDone ? "🍅" : isCurr ? "🌱" : "○"}</span>`);
    }
    element("cycle-dots").innerHTML = dots.join("");
  }

  function renderActiveTaskBanner() {
    const banner = element("active-task-banner");
    const label = element("active-task-label");
    const zenPill = element("zen-task-pill");
    const active = state.tasks.find((t) => t.id === state.timer.activeTaskId && !t.completed);
    if (active) {
      banner.classList.add("has-task");
      label.textContent = `正在做：${active.icon} ${active.title} (${active.doneTomatoes}/${active.est} 🍅)`;
      zenPill.textContent = `正在挑战：${active.icon} ${active.title}`;
    } else {
      banner.classList.remove("has-task");
      label.textContent = "点击右侧选一个小任务，或直接开始专注吧~";
      zenPill.textContent = state.timer.mode === "focus" ? "🍅 沉浸专注中" : "🌱 快乐休息中";
    }
  }

  function renderHeaderStats(pop = false) {
    element("star-count").textContent = state.stars;
    const dk = todayKey();
    const todayT = (state.dailyStats[dk] && state.dailyStats[dk].tomatoes) || 0;
    element("today-tomato-count").textContent = todayT;
    if (pop) {
      const pill = element("header-stars");
      pill.classList.remove("pop");
      void pill.offsetWidth;
      pill.classList.add("pop");
    }
  }

  function renderTasks() {
    setTasks({ tasks: structuredClone(state.tasks), activeTaskId: state.timer.activeTaskId });
  }

  function renderAmbientUI() {
    const quickGrid = element("ambient-quick-grid");
    quickGrid.innerHTML = AMBIENT_CHANNELS.map((c) => {
      const on = Boolean(state.ambientActive[c.id]);
      return `
        <button class="ambient-chip ${on ? "playing" : ""}" data-ambient-toggle="${escapeHtml(c.id)}">
          <span class="amb-emoji">${c.emoji}</span>
          <span>${c.name}</span>
        </button>
      `;
    }).join("");

    const studio = element("sound-studio-list");
    studio.innerHTML = AMBIENT_CHANNELS.map((c) => {
      const on = Boolean(state.ambientActive[c.id]);
      return `
        <div class="coupon-card" style="${on ? "border-style:solid; border-color:var(--secondary); background:var(--secondary-soft);" : ""}">
          <div style="display:flex; align-items:center; gap:10px;">
            <span style="font-size:26px;">${c.emoji}</span>
            <div>
              <div style="font-weight:900;">${c.name}</div>
              <div class="text-sub" style="font-size:12px;">${c.desc}</div>
            </div>
          </div>
          <button class="btn-toy btn-sm ${on ? "btn-green" : ""}" data-ambient-toggle="${escapeHtml(c.id)}">${on ? "🔊 播放中" : "开启"}</button>
        </div>
      `;
    }).join("");

    element("ambient-master-vol").value = state.settings.ambientMasterVol;
    element("ambient-vol-val").textContent = `${state.settings.ambientMasterVol}%`;
  }

  function renderRewardsView() {
    const metrics = getBadgeMetrics(state);
    element("badge-unlocked-count").textContent = `已解锁 ${state.unlockedBadges.length} / ${BADGES.length}`;
    setRewards({
      unlocked: [...state.unlockedBadges],
      badges: BADGES.map(badge => ({
        id: badge.id, icon: badge.icon, name: badge.name, description: badge.desc,
        progress: Math.min(badge.target, metrics[badge.metric] || 0), target: badge.target,
      })),
      coupons: structuredClone(state.coupons),
      redeemed: structuredClone(state.redeemedCoupons),
    });
  }

  function renderStatsView() {
    const today = state.dailyStats[todayKey()] || { tomatoes: 0, minutes: 0 };
    const { current } = computeStreakMetrics(state.dailyStats);
    element("stat-today-tomatoes").textContent = today.tomatoes;
    element("stat-today-minutes").textContent = `${today.minutes} 分`;
    element("stat-streak").textContent = `${current} 天`;
    element("stat-total-tomatoes").textContent = getBadgeMetrics(state).totalTomatoes;
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      return {
        label: index === 6 ? "今天" : `${date.getMonth() + 1}/${date.getDate()}`,
        minutes: state.dailyStats[todayKey(date)]?.minutes || 0,
      };
    });
    setStats({ days, history: structuredClone(state.history) });
  }

  function renderSettingsModal() {
    const s = state.settings;
    element("set-focusMinutes").textContent = s.focusMinutes;
    element("set-shortBreakMinutes").textContent = s.shortBreakMinutes;
    element("set-longBreakMinutes").textContent = s.longBreakMinutes;
    element("set-longBreakInterval").textContent = s.longBreakInterval;
    element("set-chime-style").value = s.chimeStyle;

    const map = {
      "toggle-voice": s.voiceEnabled,
      "toggle-ui-sound": s.uiSoundEnabled,
      "toggle-ambient-focus-only": s.ambientFocusOnly,
      "toggle-auto-break": s.autoStartBreak,
      "toggle-strict-guard": s.strictGuard,
      "toggle-parent-lock": s.parentLock
    };
    Object.entries(map).forEach(([id, val]) => {
      const btn = element(id);
      btn.classList.toggle("on", Boolean(val));
      btn.setAttribute("aria-checked", String(Boolean(val)));
    });
  }

  function refreshAllViews(popStars = false) {
    renderHeaderStats(popStars);
    updateTimerUI(true);
    renderTasks();
    renderAmbientUI();
    renderRewardsView();
    renderStatsView();
    renderSettingsModal();
  }

  /* ==========================================================================
     9. MODALS, GUARD & PARENT MATH GATE
  ========================================================================== */
  function openModal(id) {
    element(id).classList.add("open");
  }
  function closeModal(id) {
    element(id).classList.remove("open");
  }

  function runWithGuardIfNeeded(message, action) {
    const runningFocus = state.timer.mode === "focus" && state.timer.status === "running";
    if (state.settings.strictGuard && runningFocus) {
      pendingGuardAction = action;
      element("guard-msg").textContent = message;
      openModal("modal-guard");
    } else {
      action();
    }
  }

  function runWithParentGate(callback) {
    if (!state.settings.parentLock) {
      callback();
      return;
    }
    const a = 4 + Math.floor(Math.random() * 6);
    const b = 3 + Math.floor(Math.random() * 7);
    currentMathExpected = a * b;
    pendingParentCallback = callback;
    element("parent-math-question").textContent = `${a} × ${b} = ?`;
    element("parent-math-answer").value = "";
    openModal("modal-parent-gate");
    later(() => element("parent-math-answer").focus(), 60);
  }

  /* ==========================================================================
     10. EVENT BINDINGS
  ========================================================================== */
  // Tab Navigation
  root.querySelectorAll(".nav-pill").forEach((pill) => {
    listen(pill, "click", () => {
      AUDIO.playPop(540);
      root.querySelectorAll(".nav-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      const tab = pill.dataset.tab;
      root.querySelectorAll(".view-panel").forEach((v) => v.classList.remove("active"));
      element(`view-${tab}`).classList.add("active");
      if (tab === "rewards") renderRewardsView();
      if (tab === "stats") renderStatsView();
    });
  });

  // Mode Switcher
  root.querySelectorAll(".mode-btn").forEach((btn) => {
    listen(btn, "click", () => {
      const nextMode = btn.dataset.mode;
      if (nextMode === state.timer.mode) return;
      AUDIO.playPop(500);
      runWithGuardIfNeeded("现在切换模式会重置当前正在生长的小番茄哦，确定要切换吗？", () => {
        switchMode(nextMode);
      });
    });
  });

  // Presets Delegation
  listen(element("presets-strip"), "click", (e) => {
    const chip = e.target.closest("[data-preset-id]");
    if (chip) {
      const p = PRESETS.find((x) => x.id === chip.dataset.presetId);
      if (!p) return;
      AUDIO.playPop(600);
      runWithGuardIfNeeded("切换时长预设会重新开始当前倒计时，确定要切换吗？", () => {
        state.settings.focusMinutes = p.focus;
        state.settings.shortBreakMinutes = p.shortBreak;
        state.settings.longBreakMinutes = p.longBreak;
        state.timer.activePresetId = p.id;
        switchMode(state.timer.mode);
        showToast("⏱️", `已切换为「${p.label}」`);
      });
      return;
    }
    if (e.target.closest("#btn-preset-custom")) {
      AUDIO.playPop(560);
      openModal("modal-settings");
    }
  });

  // Primary Timer Controls
  function togglePlayPause() {
    if (state.timer.status === "running") pauseTimer();
    else startTimer();
  }
  listen(element("btn-start-pause"), "click", togglePlayPause);
  listen(element("btn-zen-start-pause"), "click", togglePlayPause);

  if (!isDemo) {
    listen(element("btn-reset"), "click", () => {
      runWithGuardIfNeeded("确定要重置当前专注时间吗？小番茄就得重新种啦~", resetTimer);
    });
    listen(element("btn-zen-reset"), "click", () => {
      runWithGuardIfNeeded("确定要重置当前专注时间吗？", resetTimer);
    });
    listen(element("btn-plus-5"), "click", addFiveMinutes);
    listen(element("btn-skip"), "click", () => {
      AUDIO.playPop(460);
      runWithGuardIfNeeded("跳过这一轮不会收获番茄哦，确定要跳到下一阶段吗？", () => advanceNextMode(false));
    });
  }

  // Mascot Click Easter Egg
  listen(element("mascot-stage"), "click", () => {
    AUDIO.playPop(720);
    const lines = [
      "嘻嘻，痒痒的！一起加油吧~",
      "你认真的样子超级闪耀！✨",
      "再坚持一下下，小番茄就快熟啦！",
      "累了的话记得休息时多眨眨眼睛哦~"
    ];
    element("mascot-speech").textContent = lines[Math.floor(Math.random() * lines.length)];
  });

  // Wellness Tips
  listen(element("btn-next-tip"), "click", () => {
    AUDIO.playPop(580);
    currentWellnessIdx = (currentWellnessIdx + 1) % WELLNESS_TIPS.length;
    element("wellness-tip-text").textContent = WELLNESS_TIPS[currentWellnessIdx];
  });

  // Zen Fullscreen Mode
  function openZen() {
    AUDIO.playPop(620);
    element("zen-overlay").classList.add("open");
    if (root.requestFullscreen) {
      root.requestFullscreen().catch(() => {});
    }
  }
  function closeZen() {
    AUDIO.playPop(460);
    element("zen-overlay").classList.remove("open");
    if (document.fullscreenElement === root && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
  listen(element("btn-zen"), "click", openZen);
  listen(element("btn-exit-zen"), "click", closeZen);

  // Task Form & Pickers
  let selectedSticker = TASK_STICKERS[0];
  let selectedEst = 1;
  element("sticker-picker").innerHTML = TASK_STICKERS.map((s, i) =>
    `<button type="button" class="sticker-btn ${i === 0 ? "selected" : ""}" data-sticker="${s}">${s}</button>`
  ).join("");
  listen(element("sticker-picker"), "click", (e) => {
    const b = e.target.closest("[data-sticker]");
    if (!b) return;
    AUDIO.playPop(600);
    selectedSticker = b.dataset.sticker;
    root.querySelectorAll("#sticker-picker .sticker-btn").forEach((x) => x.classList.toggle("selected", x === b));
  });
  root.querySelectorAll(".est-btn").forEach((b) => {
    listen(b, "click", () => {
      AUDIO.playPop(580);
      selectedEst = Number(b.dataset.est);
      root.querySelectorAll(".est-btn").forEach((x) => x.classList.toggle("selected", x === b));
    });
  });

  listen(element("task-form"), "submit", (e) => {
    e.preventDefault();
    const input = element("task-input");
    const title = input.value.trim();
    if (!title) {
      showToast("💡", "先写上小任务的名字再添加哦~");
      input.focus();
      return;
    }
    const task = { id: uid("task"), title, icon: selectedSticker, est: selectedEst, doneTomatoes: 0, completed: false };
    state.tasks.unshift(task);
    state.timer.activeTaskId = task.id;
    input.value = "";
    AUDIO.playPop(680);
    saveState();
    renderTasks();
    renderActiveTaskBanner();
  });

  listen(element("task-list"), "click", (e) => {
    const toggleBtn = e.target.closest("[data-task-toggle]");
    if (toggleBtn) {
      const id = toggleBtn.dataset.taskToggle;
      const t = state.tasks.find((x) => x.id === id);
      if (!t) return;
      t.completed = !t.completed;
      if (t.completed) {
        state.totalTasksDone += 1;
        state.stars += 2;
        launchConfetti(32);
        AUDIO.playChime("marimba");
        showToast("🎉", `完成「${t.title}」！奖励 +2 ⭐`);
        const newBadges = evaluateBadges();
        newBadges.forEach((b) => showToast(b.icon, `解锁新勋章：${b.name}！`));
        if (state.timer.activeTaskId === id) {
          const nextTask = state.tasks.find((x) => !x.completed);
          state.timer.activeTaskId = nextTask ? nextTask.id : null;
        }
      } else {
        AUDIO.playPop(420);
      }
      saveState();
      refreshAllViews(t.completed);
      return;
    }

    const delBtn = e.target.closest("[data-task-del]");
    if (delBtn) {
      const id = delBtn.dataset.taskDel;
      state.tasks = state.tasks.filter((x) => x.id !== id);
      if (state.timer.activeTaskId === id) {
        const nextTask = state.tasks.find((x) => !x.completed);
        state.timer.activeTaskId = nextTask ? nextTask.id : null;
      }
      AUDIO.playPop(360);
      saveState();
      renderTasks();
      renderActiveTaskBanner();
      return;
    }

    const row = e.target.closest(".task-item");
    if (row) {
      const t = state.tasks.find((x) => x.id === row.dataset.taskId);
      if (t && !t.completed) {
        state.timer.activeTaskId = t.id;
        AUDIO.playPop(620);
        saveState();
        renderTasks();
        renderActiveTaskBanner();
      }
    }
  });

  listen(element("btn-load-sample-tasks"), "click", () => {
    AUDIO.playPop(640);
    SAMPLE_TASKS.forEach((s) => {
      if (!state.tasks.some((t) => t.title === s.title)) {
        state.tasks.push({ id: uid("task"), title: s.title, icon: s.icon, est: s.est, doneTomatoes: 0, completed: false });
      }
    });
    if (!state.timer.activeTaskId) {
      const first = state.tasks.find((t) => !t.completed);
      if (first) state.timer.activeTaskId = first.id;
    }
    saveState();
    renderTasks();
    renderActiveTaskBanner();
    showToast("✨", "已添加放学后推荐学习小计划！");
  });

  listen(element("btn-clear-done-tasks"), "click", () => {
    AUDIO.playPop(420);
    state.tasks = state.tasks.filter((t) => !t.completed);
    saveState();
    renderTasks();
  });

  // Ambient Sound Toggles
  function handleAmbientToggleClick(e) {
    const btn = e.target.closest("[data-ambient-toggle]");
    if (!btn) return;
    const id = btn.dataset.ambientToggle;
    state.ambientActive[id] = !state.ambientActive[id];
    AUDIO.playPop(580);
    AUDIO.syncAmbient();
    if (state.ambientActive[id] && state.settings.ambientFocusOnly && state.timer.status !== "running") {
      showToast("🎧", "已选中白噪音！开始专注计时就会轻轻响起哦~");
    }
    saveState();
    renderAmbientUI();
  }
  listen(element("ambient-quick-grid"), "click", handleAmbientToggleClick);
  listen(element("sound-studio-list"), "click", handleAmbientToggleClick);

  listen(element("btn-mute-all-ambient"), "click", () => {
    AUDIO.playPop(380);
    state.ambientActive = {};
    AUDIO.syncAmbient();
    saveState();
    renderAmbientUI();
  });

  listen(element("ambient-master-vol"), "input", (e) => {
    state.settings.ambientMasterVol = Number(e.target.value);
    element("ambient-vol-val").textContent = `${state.settings.ambientMasterVol}%`;
    AUDIO.syncAmbient();
    saveState();
  });

  // Coupons & Parent Gate
  let selectedCouponIcon = COUPON_ICONS[0];
  element("coupon-icon-picker").innerHTML = COUPON_ICONS.map((ic, i) =>
    `<button type="button" class="sticker-btn ${i === 0 ? "selected" : ""}" data-cicon="${ic}">${ic}</button>`
  ).join("");
  listen(element("coupon-icon-picker"), "click", (e) => {
    const b = e.target.closest("[data-cicon]");
    if (!b) return;
    selectedCouponIcon = b.dataset.cicon;
    root.querySelectorAll("#coupon-icon-picker .sticker-btn").forEach((x) => x.classList.toggle("selected", x === b));
  });

  listen(element("btn-add-coupon"), "click", () => {
    AUDIO.playPop(560);
    runWithParentGate(() => openModal("modal-add-coupon"));
  });

  listen(element("coupon-form"), "submit", (e) => {
    e.preventDefault();
    const title = element("coupon-title-input").value.trim();
    const cost = Math.max(5, Math.min(200, Number(element("coupon-cost-input").value) || 20));
    if (!title) return;
    state.coupons.unshift({ id: uid("cp"), icon: selectedCouponIcon, title, cost });
    element("coupon-title-input").value = "";
    closeModal("modal-add-coupon");
    AUDIO.playPop(680);
    saveState();
    renderRewardsView();
    showToast("🎟️", `已创建新心愿券「${title}」`);
  });

  listen(element("view-rewards"), "click", (e) => {
    const redeem = e.target.closest("[data-redeem-coupon]");
    if (redeem) {
      const c = state.coupons.find((x) => x.id === redeem.dataset.redeemCoupon);
      if (!c) return;
      if (state.stars < c.cost) {
        AUDIO.playPop(300);
        showToast("⭐", `还需要 ${c.cost - state.stars} 颗星星才能兑换「${c.title}」哦~`);
        return;
      }
      state.stars -= c.cost;
      state.redeemedCoupons.unshift({
        id: uid("rc"),
        icon: c.icon,
        title: c.title,
        cost: c.cost,
        redeemedAt: new Date().toLocaleDateString("zh-CN"),
        fulfilled: false
      });
      AUDIO.playChime("twinkle");
      launchConfetti(55);
      showToast(c.icon, `成功兑换心愿券：${c.title}！快给爸爸妈妈看吧~`);
      saveState();
      refreshAllViews(true);
      return;
    }

    const delCoupon = e.target.closest("[data-del-coupon]");
    if (delCoupon) {
      const id = delCoupon.dataset.delCoupon;
      runWithParentGate(() => {
        state.coupons = state.coupons.filter((x) => x.id !== id);
        saveState();
        renderRewardsView();
      });
      return;
    }

    const fulfill = e.target.closest("[data-fulfill-coupon]");
    if (fulfill) {
      const id = fulfill.dataset.fulfillCoupon;
      runWithParentGate(() => {
        const item = state.redeemedCoupons.find((x) => x.id === id);
        if (item) item.fulfilled = true;
        AUDIO.playPop(680);
        saveState();
        renderRewardsView();
        showToast("💖", "爸爸妈妈已兑现心愿啦！");
      });
    }
  });

  // Parent Math Verification
  listen(element("btn-parent-verify"), "click", () => {
    const val = Number(element("parent-math-answer").value.trim());
    if (val === currentMathExpected) {
      AUDIO.playPop(700);
      closeModal("modal-parent-gate");
      if (pendingParentCallback) {
        const cb = pendingParentCallback;
        pendingParentCallback = null;
        cb();
      }
    } else {
      AUDIO.playPop(260);
      showToast("🤔", "答案好像不对哦，请爸爸妈妈再算一下~");
    }
  });

  // Settings Modal Handlers
  listen(element("btn-open-settings"), "click", () => {
    AUDIO.playPop(560);
    renderSettingsModal();
    openModal("modal-settings");
  });
  listen(element("btn-open-sound"), "click", () => {
    AUDIO.playPop(560);
    renderAmbientUI();
    openModal("modal-sound");
  });

  listen(element("modal-settings"), "click", (e) => {
    const stepBtn = e.target.closest("[data-step]");
    if (stepBtn) {
      const key = stepBtn.dataset.step;
      const delta = Number(stepBtn.dataset.delta);
      const limits = {
        focusMinutes: [1, 90],
        shortBreakMinutes: [1, 30],
        longBreakMinutes: [5, 45],
        longBreakInterval: [2, 6]
      };
      const [min, max] = limits[key];
      state.settings[key] = Math.max(min, Math.min(max, state.settings[key] + delta));
      AUDIO.playPop(delta > 0 ? 620 : 480);
      if (state.timer.status === "idle") {
        const full = getModeDurationMs(state.settings, state.timer.mode);
        state.timer.totalMs = full;
        state.timer.remainingMs = full;
      }
      saveState();
      refreshAllViews();
    }
  });

  listen(element("set-chime-style"), "change", (e) => {
    state.settings.chimeStyle = e.target.value;
    saveState();
  });
  listen(element("btn-test-chime"), "click", () => AUDIO.playChime());

  const switchBindings = [
    ["toggle-voice", "voiceEnabled"],
    ["toggle-ui-sound", "uiSoundEnabled"],
    ["toggle-ambient-focus-only", "ambientFocusOnly"],
    ["toggle-auto-break", "autoStartBreak"],
    ["toggle-strict-guard", "strictGuard"],
    ["toggle-parent-lock", "parentLock"]
  ];
  switchBindings.forEach(([id, prop]) => {
    listen(element(id), "click", () => {
      state.settings[prop] = !state.settings[prop];
      AUDIO.playPop(state.settings[prop] ? 640 : 440);
      AUDIO.syncAmbient();
      saveState();
      renderSettingsModal();
    });
  });

  listen(element("btn-request-notif"), "click", () => {
    void requestNotification().then(enabled => {
      if (!lifetime.signal.aborted) showToast("📣", enabled ? "系统提醒已开启！" : "未授予系统通知权限");
    });
  });

  listen(element("btn-reset-all-data"), "click", () => {
    runWithParentGate(() => {
      state = createDefaultState(isDemo);
      saveState();
      AUDIO.syncAmbient();
      closeModal("modal-settings");
      refreshAllViews();
      showToast("🧹", "已恢复初始设置与数据！");
    });
  });

  // Celebration & Guard Modal Actions
  listen(element("btn-celeb-next"), "click", () => {
    closeModal("modal-celebration");
    advanceNextMode(true);
  });
  listen(element("btn-guard-confirm"), "click", () => {
    closeModal("modal-guard");
    if (pendingGuardAction) {
      const act = pendingGuardAction;
      pendingGuardAction = null;
      act();
    }
  });

  // Generic Close Modal Handlers
  root.querySelectorAll("[data-close-modal]").forEach((btn) => {
    listen(btn, "click", () => {
      AUDIO.playPop(440);
      closeModal(btn.dataset.closeModal);
    });
  });
  root.querySelectorAll(".modal-backdrop").forEach((bd) => {
    listen(bd, "click", (e) => {
      if (e.target === bd) bd.classList.remove("open");
    });
  });

  // Export & Import JSON Backup
  listen(element("btn-export-data"), "click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `小番茄乐园备份_${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("💾", "成长日记备份已导出！");
  });

  listen(element("btn-import-data"), "click", () => {
    element("import-file-input").click();
  });
  listen(element("import-file-input"), "change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (lifetime.signal.aborted) return;
      try {
        const imported = JSON.parse(reader.result);
        if (!imported || !imported.settings || !imported.timer) throw new Error("invalid");
        state = loadTimerState(imported, isDemo);
        AUDIO.syncAmbient();
        saveState();
        refreshAllViews();
        showToast("📥", "成长记录已成功恢复！");
      } catch {
        showToast("⚠️", "备份文件格式不正确哦~");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Keyboard Shortcuts (ignored when typing in inputs)
  listen(window, "keydown", (e) => {
    const target = e.target;
    if (e.defaultPrevented || e.repeat || (target instanceof Element && target !== document.body && !root.contains(target))) return;
    if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.code === "Space" && target instanceof Element && target.closest("button, a, [role=button]")) return;
    if (e.code === "Space") {
      if (root.querySelector(".modal-backdrop.open")) return;
      e.preventDefault();
      togglePlayPause();
    } else if (!isDemo && e.key.toLowerCase() === "r") {
      runWithGuardIfNeeded("确定要重置当前专注时间吗？", resetTimer);
    } else if (!isDemo && e.key.toLowerCase() === "s") {
      runWithGuardIfNeeded("跳过这一轮不会收获番茄哦，确定跳过吗？", () => advanceNextMode(false));
    } else if (e.key === "f" || e.key === "F") {
      if (element("zen-overlay").classList.contains("open")) closeZen();
      else openZen();
    } else if (e.key === "Escape") {
      if (element("zen-overlay").classList.contains("open")) closeZen();
      root.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
    }
  });

  // Tab Visibility Sync (handles browser timer throttling cleanly)
  listen(document, "visibilitychange", () => {
    if (!document.hidden && state.timer.status === "running") {
      tickLoop();
    }
  });

  listen(document, "fullscreenchange", () => {
    if (!document.fullscreenElement && root.requestFullscreen && element("zen-overlay").classList.contains("open")) closeZen();
  });

  /* ==========================================================================
     11. BOOTSTRAP
  ========================================================================== */
  // Recover running timer if page was refreshed mid-countdown
  if (state.timer.status === "running" && state.timer.endTimestamp) {
    if (Date.now() >= state.timer.endTimestamp) {
      // Completed while tab was closed: gracefully trigger completion
      later(tickLoop, 180);
    }
  }

  evaluateBadges();
  if (state.timer.status === "idle" && state.timer.remainingMs === 0) advanceNextMode();
  AUDIO.syncAmbient();
  refreshAllViews(false);

  const timerInterval = window.setInterval(tickLoop, 200);
  return () => {
    lifetime.abort();
    window.clearInterval(timerInterval);
    timeouts.forEach(id => window.clearTimeout(id));
    frames.forEach(id => window.cancelAnimationFrame(id));
    AUDIO.dispose();
    if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
  };
}
