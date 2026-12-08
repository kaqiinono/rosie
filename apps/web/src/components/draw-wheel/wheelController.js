import { REWARD_PALETTE, PUNISHMENT_PALETTE, PRESET_POOL, EMOJI_CHOICES, KEYWORD_EMOJIS } from './presets';
import { createWheelAudio } from './wheelAudio';
import { createWheelCanvas } from './wheelCanvas';

// Canvas and arcade interaction state stay local to the mounted React view.
export function mountWheel(root, { variant, request, confirmAction, onHome, onReady, onError, onCatalog, onSpinFinished: reportSpinFinished }) {
  const treeEmbed = variant === 'tree';
  const controller = new AbortController();
  const { signal } = controller;
  const part = name => root.querySelector(`[data-wheel-part="${name}"]`);
  const timers = new Set();
  const schedule = (callback, delay) => {
    const timer = setTimeout(() => { timers.delete(timer); if (!signal.aborted) callback(); }, delay);
    timers.add(timer);
    return timer;
  };
  const listen = (target, event, handler) => target.addEventListener(event, handler, { signal });
  let state = { mode:'reward', soundOn:true, voiceOn:false, mysteryMode:false, noRepeatMode:false, rewards:[], punishments:[], history:[] };
  let revision = 0;
  let busy = false;
  let animationItems = null;
  let activeItems = [];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function getCurrentList() { return state.mode === 'reward' ? state.rewards : state.punishments; }
  function getActiveItems() { return animationItems || activeItems; }
  function getPalette() { return state.mode === 'reward' ? REWARD_PALETTE : PUNISHMENT_PALETTE; }
  const { ensureAudio, playTickSound, playPopSound, playModeSwitchSound, startChargeHum, updateChargeHum, stopChargeHum, playLaunchWhoosh, playWinFanfare, speakText, cancelSpeech, closeAudio } = createWheelAudio(() => state);

  // =====================================================
  // 4. DOM References
  // =====================================================
  const ambientLayer = part("ambient-layer");
  const wheelStage = part("wheel-stage");
  const wheelCanvas = part("wheel-canvas");
  const wheelCtx = wheelCanvas.getContext("2d");
  const confettiCanvas = part("confetti-canvas");
  const confettiCtx = confettiCanvas.getContext("2d");
  if (!wheelCtx || !confettiCtx) {
    onError('当前浏览器无法绘制转盘。');
    return () => controller.abort();
  }

  const mascotAvatar = part("mascot-avatar");
  const mascotSpeech = part("mascot-speech");
  const capEmoji = part("cap-emoji");
  const capLabel = part("cap-label");
  const centerBtn = part("wheel-center-btn");

  const btnModeReward = part("btn-mode-reward");
  const btnModePunishment = part("btn-mode-punishment");
  const btnSound = part("btn-sound");
  const soundIcon = part("sound-icon");
  const soundText = part("sound-text");
  const btnVoice = part("btn-voice");
  const btnMainSpin = part("btn-main-spin");
  const btnMainSpinText = part("btn-main-spin-text");
  const btnMysteryToggle = part("btn-mystery-toggle");
  const btnNorepeatToggle = part("btn-norepeat-toggle");

  const powerFill = part("power-fill");
  const powerPct = part("power-pct");
  const powerStatusText = part("power-status-text");

  const tabEdit = part("tab-edit");
  const tabHistory = part("tab-history");
  const viewEdit = part("view-edit");
  const viewHistory = part("view-history");
  const activeSliceBadge = part("active-slice-badge");
  const historyCountBadge = part("history-count-badge");

  const addItemForm = part("add-item-form");
  const addBoxHeading = part("add-box-heading");
  const inputItemName = part("input-item-name");
  const btnEmojiPick = part("btn-emoji-pick");
  const emojiPopover = part("emoji-popover");
  const emojiGrid = part("emoji-grid");
  const btnCloseEmoji = part("btn-close-emoji");
  const presetChips = part("preset-chips");
  const presetsTitle = part("presets-title");
  const btnRefreshPresets = part("btn-refresh-presets");

  const listStats = part("list-stats");
  const btnShuffle = part("btn-shuffle");
  const btnEnableAll = part("btn-enable-all");
  const btnResetDefault = part("btn-reset-default");

  const statTotalSpins = part("stat-total-spins");
  const statTotalRewards = part("stat-total-rewards");
  const statTotalPunishments = part("stat-total-punishments");
  const btnClearHistory = part("btn-clear-history");

  const resultModal = part("result-modal");
  const modalBadge = part("modal-badge");
  const modalEmoji = part("modal-emoji");
  const modalTitle = part("modal-title");
  const modalDesc = part("modal-desc");
  const modalMeta = part("modal-meta");
  const modalBtnDone = part("modal-btn-done");
  const modalBtnDoneText = part("modal-btn-done-text");
  const modalBtnAgain = part("modal-btn-again");

  const toastBox = part("toast-box");
  const toastIcon = part("toast-icon");
  const toastText = part("toast-text");

  let selectedEmoji = "🎁";
  let selectedWeight = 1;
  let presetSeed = 0;
  let editingId = null;
  let editDraft = '';
  let toastTimer = null;
  let lastHistoryEntryId = null;

  function showToast(icon, text) {
    toastIcon.textContent = icon;
    toastText.textContent = text;
    toastBox.classList.add("show");
    clearTimeout(toastTimer);
    timers.delete(toastTimer);
    toastTimer = schedule(() => toastBox.classList.remove("show"), 2600);
  }

  // =====================================================
  // 5. Mascot SVGs & Ambient Decor
  // =====================================================
  function renderMascot(mood = "idle") {
    if (state.mode === "reward") {
      const eyes = mood === "win"
        ? `<text x="34" y="51" font-size="12" text-anchor="middle">⭐</text><text x="66" y="51" font-size="12" text-anchor="middle">⭐</text>`
        : mood === "spin"
        ? `<circle cx="36" cy="48" r="5" fill="#3d243b"/><circle cx="64" cy="48" r="5" fill="#3d243b"/><circle cx="38" cy="46" r="2" fill="#fff"/><circle cx="66" cy="46" r="2" fill="#fff"/>`
        : `<circle cx="36" cy="48" r="4.5" fill="#3d243b"/><circle cx="64" cy="48" r="4.5" fill="#3d243b"/><circle cx="37.5" cy="46.5" r="1.8" fill="#fff"/><circle cx="65.5" cy="46.5" r="1.8" fill="#fff"/>`;
      mascotAvatar.innerHTML = `
        <svg viewBox="0 0 100 100" width="100%" height="100%">
          <!-- Bunny Ears -->
          <ellipse cx="33" cy="22" rx="10" ry="20" transform="rotate(-12 33 22)" fill="#fff" stroke="#ff7a59" stroke-width="3.5"/>
          <ellipse cx="33" cy="23" rx="5" ry="13" transform="rotate(-12 33 23)" fill="#ffb5c2"/>
          <ellipse cx="67" cy="22" rx="10" ry="20" transform="rotate(12 67 22)" fill="#fff" stroke="#ff7a59" stroke-width="3.5"/>
          <ellipse cx="67" cy="23" rx="5" ry="13" transform="rotate(12 67 23)" fill="#ffb5c2"/>
          <!-- Mini Crown -->
          <polygon points="40,26 45,14 50,22 55,14 60,26" fill="#ffb703" stroke="#d98d00" stroke-width="2"/>
          <!-- Face -->
          <circle cx="50" cy="56" r="32" fill="#ffffff" stroke="#ff7a59" stroke-width="3.5"/>
          <!-- Cheeks -->
          <ellipse cx="28" cy="58" rx="6" ry="3.8" fill="#ffb5c2" opacity="0.85"/>
          <ellipse cx="72" cy="58" rx="6" ry="3.8" fill="#ffb5c2" opacity="0.85"/>
          ${eyes}
          <!-- Cute Nose & Smile -->
          <ellipse cx="50" cy="54" rx="3.5" ry="2.5" fill="#ff6b57"/>
          <path d="M43 60 Q50 67 57 60" fill="none" stroke="#3d243b" stroke-width="3" stroke-linecap="round"/>
        </svg>`;
    } else {
      // Cute Mischievous Monster
      const mouth = mood === "win"
        ? `<path d="M35 60 Q50 74 65 60 Z" fill="#ff4791" stroke="#fff" stroke-width="2"/>`
        : `<path d="M37 61 Q50 70 63 61" fill="none" stroke="#00f5d4" stroke-width="3.5" stroke-linecap="round"/>
           <polygon points="41,62 44,68 47,62" fill="#fff"/>
           <polygon points="53,62 56,68 59,62" fill="#fff"/>`;
      mascotAvatar.innerHTML = `
        <svg viewBox="0 0 100 100" width="100%" height="100%">
          <!-- Cute Monster Horns -->
          <path d="M26 36 Q18 14 36 22" fill="#00f5d4" stroke="#1e123b" stroke-width="3"/>
          <path d="M74 36 Q82 14 64 22" fill="#00f5d4" stroke="#1e123b" stroke-width="3"/>
          <!-- Body/Head -->
          <rect x="18" y="24" width="64" height="62" rx="28" fill="#8338ec" stroke="#00f5d4" stroke-width="3.5"/>
          <!-- Eyes -->
          <circle cx="37" cy="48" r="8.5" fill="#fff"/>
          <circle cx="63" cy="48" r="8.5" fill="#fff"/>
          <circle cx="39" cy="48" r="4.5" fill="#1e123b"/>
          <circle cx="61" cy="48" r="4.5" fill="#1e123b"/>
          <circle cx="40.5" cy="46.5" r="1.8" fill="#fff"/>
          <circle cx="62.5" cy="46.5" r="1.8" fill="#fff"/>
          <!-- Cheeks -->
          <circle cx="27" cy="58" r="4.5" fill="#ff4791" opacity="0.7"/>
          <circle cx="73" cy="58" r="4.5" fill="#ff4791" opacity="0.7"/>
          ${mouth}
        </svg>`;
    }
  }

  function populateAmbientDecor() {
    ambientLayer.replaceChildren();
    const icons = state.mode === "reward"
      ? ["⭐", "✨", "🎈", "🍬", "🌈", "☁️", "🎁", "🍀"]
      : ["⚡", "👾", "💥", "🌟", "🎪", "🌀", "✨", "🔮"];
    for (let i = 0; i < 14; i++) {
      const el = root.ownerDocument.createElement("div");
      el.className = "float-shape";
      el.textContent = icons[i % icons.length];
      el.style.left = `${(i * 7.3 + Math.random() * 4) % 96}%`;
      el.style.fontSize = `${18 + (i % 4) * 7}px`;
      el.style.animationDuration = `${14 + (i % 5) * 4}s`;
      el.style.animationDelay = `${-(i * 2.3)}s`;
      ambientLayer.appendChild(el);
    }
  }

  function updatePowerUI(power) {
    const pct = Math.round(power * 100);
    powerFill.style.width = `${pct}%`;
    powerPct.textContent = `${pct}%`;
    if (pct === 0) {
      powerStatusText.textContent = "⚡ 蓄力发射槽（直接点转盘即可开转，按住可蓄力加速）";
    } else if (pct < 45) {
      powerStatusText.textContent = "🔥 能量充能中...";
    } else if (pct < 85) {
      powerStatusText.textContent = "🌪️ 超级旋风蓄力！";
    } else {
      powerStatusText.textContent = "💥 宇宙极速满格！！松手起飞！";
    }
  }

  function getRandomCheer(mode) {
    const list = mode === "reward"
      ? [
          "太棒啦！快把这个好消息分享给爸爸妈妈，马上兑现吧！",
          "手气爆棚！今天你就是最幸运的小冠军！",
          "哇哦！梦想成真的时刻到啦，开心转圈圈！"
        ]
      : [
          "哈哈别害羞！大方表演出来，大家都会为你鼓掌哦！",
          "勇敢的小勇士从不认输，快开始你的搞笑大挑战吧！",
          "这局太有节目效果了！准备好迎接全场的笑声了吗？"
        ];
    return list[Math.floor(Math.random() * list.length)];
  }

  function setMascotDialogue(text, mood = "idle") {
    mascotSpeech.textContent = text;
    if (!treeEmbed) renderMascot(mood);
    if (mood === "win" || mood === "spin") {
      mascotAvatar.classList.add("bounce");
    } else {
      mascotAvatar.classList.remove("bounce");
    }
  }

  function applyModeUI(withFlip = false) {
    const isReward = state.mode === "reward";
    root.setAttribute("data-mode", state.mode);
    if (treeEmbed) return;

    btnModeReward.classList.toggle("active", isReward);
    btnModePunishment.classList.toggle("active", !isReward);
    btnModeReward.setAttribute('aria-pressed',String(isReward));
    btnModePunishment.setAttribute('aria-pressed',String(!isReward));

    capEmoji.textContent = isReward ? "🎁" : "😜";
    capLabel.textContent = "点我抽奖";
    btnMainSpinText.textContent = isReward ? "立即抽取奖励！" : "立即抽取惩罚！";
    addBoxHeading.textContent = isReward ? "✨ 添加新奖励到转盘" : "😈 添加新惩罚到转盘";
    inputItemName.placeholder = isReward
      ? "输入奖励，例如：吃一个冰淇淋..."
      : "输入惩罚，例如：学小青蛙跳5下...";
    presetsTitle.textContent = isReward
      ? "💡 趣味奖励灵感（点一下就进转盘）"
      : "💡 爆笑惩罚灵感（点一下就进转盘）";

    selectedEmoji = isReward ? "🎁" : "😜";
    btnEmojiPick.textContent = selectedEmoji;
    editingId = null;

    if (withFlip) {
      wheelStage.classList.remove("flip-switch");
      void wheelStage.offsetWidth;
      wheelStage.classList.add("flip-switch");
      playModeSwitchSound(state.mode);
    }

    populateAmbientDecor();
    renderEmojiGrid();
    renderPresetChips();
    renderItemsList();
    setMascotDialogue(
      isReward
        ? "欢迎来到幸运奖励乐园！点击转盘就能抽奖，长按还能蓄力发射哦！✨"
        : "欢迎来到捣蛋冒险转盘！纯属娱乐，快看看谁会中搞笑挑战吧！👾",
      "idle"
    );
  }

  function syncTogglesUI() {
    if (treeEmbed) return;
    btnSound.classList.toggle("on", state.soundOn);
    soundIcon.textContent = state.soundOn ? "🔊" : "🔇";
    soundText.textContent = state.soundOn ? "音效开" : "音效关";
    btnVoice.classList.toggle("on", state.voiceOn);
    for (const [button,key] of [[btnSound,'soundOn'],[btnVoice,'voiceOn'],[btnMysteryToggle,'mysteryMode'],[btnNorepeatToggle,'noRepeatMode']]) button.setAttribute('aria-pressed',String(state[key]));
    btnMysteryToggle.classList.toggle("active-flag", state.mysteryMode);
    btnNorepeatToggle.classList.toggle("active-flag", state.noRepeatMode);
  }

  function renderEmojiGrid() {
    const list = EMOJI_CHOICES[state.mode];
    emojiGrid.replaceChildren();
    list.forEach(em => {
      const btn = root.ownerDocument.createElement("button");
      btn.type = "button";
      btn.className = "emoji-opt";
      btn.textContent = em;
      btn.addEventListener("click", () => {
        selectedEmoji = em;
        btnEmojiPick.textContent = em;
        emojiPopover.classList.remove("open");
        playPopSound(700);
      });
      emojiGrid.appendChild(btn);
    });
  }

  const saveIndicator = part('save-indicator');
  const recovery = part('recovery');
  const recoveryText = part('recovery-text');
  const reloadButton = part('reload');
  let needsReload = false;
  let initialized = false;
  let spinReceipt = null;
  let spinSnapshot = null;

  const canvas = createWheelCanvas({
    root, wheelStage, wheelCanvas, wheelCtx, confettiCanvas, confettiCtx, reducedMotion,
    getPreferences: () => state, getActiveItems, getPalette, playTickSound,
    updateCharge(power) {
      wheelStage.classList.add('charging');
      startChargeHum();
      updateChargeHum(power);
      updatePowerUI(power);
      if (!treeEmbed) setMascotDialogue(power > 0.65
        ? '哇哦！宇宙超级能量蓄满啦！快松手发射！！🚀'
        : '正在蓄力中…按得越久转得越飞快哦！⚡', 'spin');
    },
    onApproach() {
      if (!treeEmbed) setMascotDialogue('屏住呼吸……马上就要停下来啦！👀', 'spin');
    },
    onFinish() {
      centerBtn.classList.remove('spinning');
      btnMainSpin.disabled = false;
      updatePowerUI(0);
      onSpinFinished();
    },
  });

  function setBusy(value, text = '正在保存…') {
    if (signal.aborted) return;
    busy = value;
    root.querySelector('.app-shell').inert = value || resultModal.classList.contains('open');
    root.querySelector('.app-shell').setAttribute('aria-busy', String(value));
    modalBtnDone.disabled = value;
    modalBtnAgain.disabled = value;
    saveIndicator.textContent = text;
    saveIndicator.hidden = !value;
  }
  function showFailure(error) {
    if (signal.aborted) return;
    needsReload = true;
    if (resultModal.classList.contains('open')) {
      resultModal.classList.remove('open');
      root.querySelector('.app-shell').inert=false;
      animationItems=null;
    }
    recoveryText.textContent = error instanceof Error ? error.message : '操作未完成，请重新读取。';
    recovery.hidden = false;
    // No success feedback or optimistic catalog writes on failure.
  }
  function applySnapshot(snapshot) {
    revision = snapshot.revision;
    const previousMode = state.mode;
    state = {
      ...snapshot.preferences,
      rewards: snapshot.entries.filter(item => item.kind === 'reward'),
      punishments: snapshot.entries.filter(item => item.kind === 'penalty'),
      history: snapshot.history.map(entry => ({ ...entry, time: new Date(entry.createdAt).toLocaleString('zh-CN', { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' }) })),
    };
    activeItems = getCurrentList().filter(item => item.enabled && !item.reserved);
    if (state.mode !== previousMode) applyModeUI(true);
    syncTogglesUI();
    renderItemsList();
    renderHistory();
  }
  async function refresh() {
    if (signal.aborted || busy || canvas.getState() !== 'idle') return;
    setBusy(true, '正在读取奖池…');
    try {
      const response = await request({ action:'read', refresh:true });
      if (signal.aborted) return;
      applySnapshot(response.snapshot);
      needsReload = false;
      recovery.hidden = true;
    } catch (error) { showFailure(error); }
    finally { setBusy(false); }
  }
  listen(reloadButton, 'click', refresh);
  async function mutate(action, payload = {}) {
    if (signal.aborted || busy || canvas.getState() !== 'idle') return null;
    if (needsReload) { showToast('⚠️', '请先重新读取奖池，确认上次操作结果。'); return null; }
    setBusy(true);
    try {
      const response = await request({ action, kind:state.mode === 'reward' ? 'reward' : 'penalty', payload, revision, operation:crypto.randomUUID() });
      if (signal.aborted) return null;
      applySnapshot(response.snapshot);
      return response;
    } catch (error) { showFailure(error); return null; }
    finally { setBusy(false); }
  }

  async function launchSpin(power = 0) {
    if (signal.aborted || busy || canvas.getState() !== 'idle' || needsReload) return;
    if (!getActiveItems().length) { showToast('⚠️', '当前没有可抽取的格子，请添加或启用条目。'); return; }
    ensureAudio();
    setBusy(true, '正在抽取…');
    try {
      const response = await request({ action:'draw', kind:state.mode === 'reward' ? 'reward' : 'penalty', payload:{}, revision, operation:crypto.randomUUID() });
      if (signal.aborted) return;
      if (!response.result) throw new Error('抽取已记录，请重新读取战绩。');
      spinReceipt = response.result;
      spinSnapshot = response.snapshot;
      animationItems = response.result.items;
      if (!canvas.startSpin(spinReceipt.entryId, power)) throw new Error('抽取已记录，请重新读取战绩。');
      wheelStage.classList.remove('charging');
      centerBtn.classList.add('spinning');
      saveIndicator.textContent = '转盘旋转中…';
      playLaunchWhoosh(power);
      setMascotDialogue(state.mode === 'reward' ? '呼呼呼！大奖正在飞速转动中，会停在哪一格呢？🎉' : '哇哈哈！捣蛋转盘起飞啦！😜', 'spin');
    } catch (error) {
      if (treeEmbed && spinReceipt && !signal.aborted) reportSpinFinished(spinReceipt.id);
      animationItems = null;
      spinReceipt = null;
      spinSnapshot = null;
      setBusy(false);
      showFailure(error);
    }
  }
  function onSpinFinished() {
    if (!spinReceipt) { setBusy(false); return; }
    const receipt = spinReceipt;
    const noRepeat = state.noRepeatMode;
    // Keep the frozen winning wheel visible behind its result until the dialog closes.
    applySnapshot(spinSnapshot);
    lastHistoryEntryId = receipt.id;
    setBusy(false);
    const isReward = receipt.mode === 'reward';
    playWinFanfare(receipt.mode);
    const rect = wheelStage.getBoundingClientRect();
    canvas.launchConfetti(rect.left+rect.width/2, rect.top+rect.height/2, 130);
    setMascotDialogue(isReward ? `哇塞！！恭喜抽中【${receipt.emoji} ${receipt.text}】！🌟` : `哈哈哈！！抽中【${receipt.emoji} ${receipt.text}】！勇敢挑战吧！😜`, 'win');
    speakText(`${isReward ? '恭喜抽中奖励' : '抽中趣味惩罚'}：${receipt.text}`);
    if (treeEmbed) {
      spinReceipt = null;
      spinSnapshot = null;
      reportSpinFinished(receipt.id);
      return;
    }
    modalBadge.textContent = isReward ? '🎁 幸运奖励大爆发！' : '😜 欢乐挑战降临！';
    modalEmoji.textContent = receipt.emoji;
    modalTitle.textContent = receipt.text;
    modalDesc.textContent = getRandomCheer(receipt.mode);
    modalMeta.textContent = `抽中概率 ${receipt.pct}% · 已记入战绩小本本${noRepeat ? ' · 已自动移出本轮转盘' : ''}`;
    modalBtnDoneText.textContent = isReward ? '收下并打卡！' : '我已完成挑战！';
    resultModal.classList.add('open');
    root.querySelector('.app-shell').inert = true;
    modalBtnDone.focus();
    spinReceipt = null;
    spinSnapshot = null;
  }
  function closeResult() {
    if (signal.aborted || busy) return;
    resultModal.classList.remove('open');
    root.querySelector('.app-shell').inert = false;
    animationItems = null;
    wheelStage.focus();
  }

  let pointerDownActive = false;
  listen(wheelStage, 'pointerdown', event => {
    if (busy || needsReload || canvas.getState() !== 'idle' || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    ensureAudio();
    wheelStage.setPointerCapture(event.pointerId);
    pointerDownActive = true;
    canvas.startCharge();
  });
  function finishCharge(cancelled = false) {
    if (!pointerDownActive) return;
    pointerDownActive = false;
    stopChargeHum();
    wheelStage.classList.remove('charging');
    const power = canvas.finishCharge();
    updatePowerUI(0);
    if (!cancelled) void launchSpin(power);
  }
  listen(wheelStage, 'pointerup', () => finishCharge());
  listen(wheelStage, 'pointercancel', () => finishCharge(true));
  listen(wheelStage, 'lostpointercapture', () => finishCharge(true));
  listen(window, 'blur', () => finishCharge(true));
  listen(btnMainSpin, 'click', () => launchSpin(0.25));
  function handleKey(event) {
    if (!initialized || event.isComposing || busy) return;
    if (event.key === 'Escape') {
      if (resultModal.classList.contains('open') || emojiPopover.classList.contains('open')) event.stopPropagation();
      if (resultModal.classList.contains('open')) closeResult();
      emojiPopover.classList.remove('open');
      return;
    }
    if (resultModal.classList.contains('open')) {
      if (event.key === 'Tab') {
        const first=modalBtnDone, last=modalBtnAgain;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      return;
    }
    if ((event.code === 'Space' || event.code === 'Enter') && document.activeElement === wheelStage) {
      event.preventDefault(); if (!event.repeat) launchSpin(0.2);
    } else if (!treeEmbed && event.code === 'Space' && (document.activeElement === root || document.activeElement === document.body)) {
      event.preventDefault(); if (!event.repeat) launchSpin(0.2);
    }
  }
  listen(root, 'keydown', handleKey);
  if (!treeEmbed) listen(window, 'keydown', event => {
    // The full page also supports Space before the user has focused the stage.
    if (event.target === document.body) handleKey(event);
  });
  listen(modalBtnDone, 'click', async () => {
    if (await mutate('stamp', { id:lastHistoryEntryId, done:true })) { closeResult(); showToast('🏅', '打卡成功！已盖上闪亮印章！'); }
  });
  listen(modalBtnAgain, 'click', () => { closeResult(); launchSpin(0.25); });
  listen(resultModal, 'click', event => { if (event.target === resultModal) closeResult(); });

  async function switchMode(mode) {
    if (mode === state.mode) return;
    if (await mutate('preferences', { mode })) { /* applySnapshot owns the flip. */ }
  }
  listen(btnModeReward, 'click', () => switchMode('reward'));
  listen(btnModePunishment, 'click', () => switchMode('punishment'));
  listen(part('btn-home'), 'click', () => onHome());
  listen(mascotAvatar, 'click', () => {
    playPopSound(640);
    const lines = state.mode === 'reward'
      ? ['点转盘就能转起来！按住不放还可以蓄力超级加速哦！🚀', '今天你想抽到什么超级大奖呢？快把喜欢的加进去吧！🍦', '打开盲盒模式，转完再揭晓！🙈']
      : ['安全又爆笑的趣味挑战，大家一起来玩吧！😜', '担心重复？打开抽后移出试试看！🎯', '完成挑战后，别忘了去战绩小本本盖章打卡哦！✅'];
    setMascotDialogue(lines[Math.floor(Math.random()*lines.length)], 'win');
    schedule(() => mascotAvatar.classList.remove('bounce'), 1200);
  });
  listen(mascotAvatar, 'keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); mascotAvatar.click(); } });
  for (const [button, key] of [[btnSound,'soundOn'], [btnVoice,'voiceOn'], [btnMysteryToggle,'mysteryMode'], [btnNorepeatToggle,'noRepeatMode']]) {
    listen(button, 'click', async () => {
      // Prime audio during the gesture, before the authenticated request yields.
      if (key === 'soundOn' && !state.soundOn) { state.soundOn=true; ensureAudio(); state.soundOn=false; }
      if (!(await mutate('preferences', { [key]:!state[key] }))) return;
      syncTogglesUI();
      button.setAttribute('aria-pressed', String(state[key]));
      playPopSound(660);
      if (key === 'voiceOn') {
        if (state.voiceOn) speakText('语音播报已开启');
        else cancelSpeech();
      }
      showToast('✨', state[key] ? '已开启' : '已关闭');
    });
  }
  function switchTab(tab) {
    const edit = tab === 'edit';
    tabEdit.classList.toggle('active', edit);
    tabHistory.classList.toggle('active', !edit);
    tabEdit.setAttribute('aria-pressed', String(edit));
    tabHistory.setAttribute('aria-pressed', String(!edit));
    viewEdit.classList.toggle('hidden', !edit);
    viewHistory.classList.toggle('hidden', edit);
    playPopSound(540);
  }
  listen(tabEdit, 'click', () => switchTab('edit'));
  listen(tabHistory, 'click', () => switchTab('history'));
  listen(btnEmojiPick, 'click', () => emojiPopover.classList.toggle('open'));
  listen(btnCloseEmoji, 'click', () => { emojiPopover.classList.remove('open'); btnEmojiPick.focus(); });
  listen(inputItemName, 'input', () => {
    const rule = KEYWORD_EMOJIS.find(rule => rule.keys.some(key => inputItemName.value.toLowerCase().includes(key)));
    if (rule) { selectedEmoji=rule.emoji; btnEmojiPick.textContent=rule.emoji; }
  });
  root.querySelectorAll('.w-pill').forEach(button => listen(button, 'click', () => {
    selectedWeight=Number(button.dataset.weight);
    root.querySelectorAll('.w-pill').forEach(item => { item.classList.toggle('active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
    playPopSound(520+selectedWeight*60);
  }));
  async function addItem(text, emoji, weight=1) {
    if (!text.trim()) { showToast('✏️', '请先输入内容。'); inputItemName.focus(); return false; }
    const palette=getPalette();
    const response=await mutate('add', { text:text.trim(), emoji, weight, color:palette[getCurrentList().length % palette.length] });
    if (response) { playPopSound(780); showToast('🎉', `已添加「${text.trim()}」`); }
    return !!response;
  }
  listen(addItemForm, 'submit', async event => {
    event.preventDefault();
    if (await addItem(inputItemName.value, selectedEmoji, selectedWeight)) {
      inputItemName.value=''; selectedEmoji=state.mode === 'reward' ? '🎁' : '😜'; btnEmojiPick.textContent=selectedEmoji;
      inputItemName.focus();
    }
  });
  function renderPresetChips() {
    const pool=PRESET_POOL[state.mode];
    presetChips.replaceChildren();
    for (let index=0;index<6;index++) {
      const item=pool[(presetSeed+index)%pool.length];
      const chip=root.ownerDocument.createElement('button');
      chip.type='button'; chip.className='preset-chip'; chip.textContent=`${item.emoji} ${item.text} +`;
      chip.addEventListener('click', () => addItem(item.text,item.emoji));
      presetChips.appendChild(chip);
    }
  }
  listen(btnRefreshPresets, 'click', () => { presetSeed+=6; renderPresetChips(); playPopSound(600); });
  function renderItemsList() {
    if (treeEmbed || signal.aborted) return;
    const entries = getCurrentList();
    const activeCount = entries.filter(item => item.enabled && !item.reserved).length;
    activeSliceBadge.textContent = activeCount;
    listStats.textContent = `当前转盘共 ${activeCount} 个有效格（总计 ${entries.length} 项）`;
    onCatalog({ entries, history: state.history, editingId, editDraft,
      changeEntry, beginEdit, changeDraft: value => { editDraft = value; },
      submitEdit, cancelEdit, deleteEntry, stampHistory });
  }

  function changeEntry(item, change) {
    let values;
    switch (change) {
      case 'color': {
        const palette = getPalette();
        values = { color: palette[(palette.indexOf(item.color) + 1) % palette.length] };
        break;
      }
      case 'emoji': {
        const choices = EMOJI_CHOICES[state.mode];
        values = { emoji: choices[(choices.indexOf(item.emoji) + 1) % choices.length] };
        break;
      }
      case 'weight': values = { weight: item.weight % 3 + 1 }; break;
      case 'enabled': values = { enabled: !item.enabled }; break;
    }
    if (values) void mutate('edit', { id: item.id, ...values });
  }

  function beginEdit(item) {
    editingId = item.id;
    editDraft = item.text;
    renderItemsList();
  }

  async function submitEdit(item, value) {
    if (await mutate('edit', { id: item.id, text: value })) {
      cancelEdit();
      playPopSound(680);
    }
  }

  function cancelEdit() {
    editingId = null;
    renderItemsList();
  }

  async function deleteEntry(item) {
    if (await confirmAction('delete', item.text) && await mutate('delete', { id: item.id })) {
      showToast('🗑️', `已删除「${item.text}」`);
    }
  }

  async function stampHistory(entry, x, y) {
    if (await mutate('stamp', { id: entry.id, done: !entry.done })) {
      if (!entry.done) {
        playWinFanfare('reward');
        canvas.launchConfetti(x, y, 35);
      }
      showToast('🏅', entry.done ? '已撤销打卡' : '打卡成功！');
    }
  }

  listen(btnShuffle, 'click', async () => { if (await mutate('shuffle')) showToast('🔀','转盘格子已重新洗牌！'); });
  listen(btnEnableAll, 'click', async () => { if (await mutate('enableAll')) showToast('👀','可用条目已全部点亮！'); });
  listen(btnResetDefault, 'click', async () => {
    if (await confirmAction('reset')) { if (await mutate('reset')) { editingId=null; renderItemsList(); showToast('♻️','已恢复默认趣味列表！'); } }
  });
  function renderHistory() {
    if (treeEmbed) return;
    historyCountBadge.textContent=state.history.length;
    statTotalSpins.textContent=state.history.length;
    statTotalRewards.textContent=state.history.filter(entry => entry.mode === 'reward').length;
    statTotalPunishments.textContent=state.history.filter(entry => entry.mode === 'punishment' && entry.done).length;
  }
  listen(btnClearHistory, 'click', async () => {
    if (state.history.length && await confirmAction('clearHistory')) { if (await mutate('clearHistory')) showToast('🧹','战绩记录已清空'); }
  });
  const resize = canvas.resize;
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(wheelStage);
  resizeObserver?.observe(root);
  listen(window, 'resize', resize);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) { finishCharge(true); cancelSpeech(); }
    else if (initialized && !busy && !resultModal.classList.contains('open') && !editingId && !inputItemName.value) void refresh();
  });
  listen(window, 'pagehide', () => { finishCharge(true); closeAudio(); });

  async function start() {
    // React development strict mode can dispose the first effect before mounting it again.
    await Promise.resolve();
    if (signal.aborted) return;
    try {
      const response = await request({ action: 'read' });
      if (signal.aborted) return;
      applySnapshot(response.snapshot);
      applyModeUI(false);
      syncTogglesUI();
      root.style.removeProperty('visibility');
      initialized = true;
      resize();
      onReady(response.snapshot);
      canvas.start();
      if (treeEmbed && response.startSpin) void launchSpin();
    } catch (error) {
      if (!signal.aborted) onError(error instanceof Error ? error.message : '读取奖池失败。');
    }
  }
  void start();

  return () => {
    controller.abort();
    resizeObserver?.disconnect();
    canvas.stop();
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    closeAudio();
    root.style.visibility = 'hidden';
    root.querySelector('.app-shell').inert = false;
    resultModal.classList.remove('open');
    recovery.hidden = true;
    saveIndicator.hidden = true;
  };
}
