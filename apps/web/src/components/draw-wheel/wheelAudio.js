// Web Audio and speech belong to the mounted wheel instance.
export function createWheelAudio(getPreferences) {
  let audioCtx = null;
  let chargeOsc = null;
  let chargeGain = null;
  let activeUtterance = null;

  function ensureAudio(enabling = false) {
    if (!enabling && !getPreferences().soundOn) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        void audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTickSound(speed = 10) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    // Crisp wooden/arcade peg clack
    osc.type = getPreferences().mode === "reward" ? "triangle" : "square";
    const baseFreq = getPreferences().mode === "reward" ? 680 : 480;
    const freq = baseFreq + Math.min(420, speed * 14);
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.042);

    const vol = getPreferences().mode === "reward" ? 0.14 : 0.09;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function playPopSound(freq = 560) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playModeSwitchSound(toMode) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = toMode === "reward" ? [523, 659, 784, 1046] : [440, 392, 330, 587];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = toMode === "reward" ? "triangle" : "sawtooth";
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.08, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.16);
    });
  }

  function startChargeHum() {
    const ctx = ensureAudio();
    if (!ctx || chargeOsc) return;
    const now = ctx.currentTime;
    chargeOsc = ctx.createOscillator();
    chargeGain = ctx.createGain();
    chargeOsc.type = "sawtooth";
    chargeOsc.frequency.setValueAtTime(160, now);
    chargeGain.gain.setValueAtTime(0.001, now);
    chargeGain.gain.linearRampToValueAtTime(0.06, now + 0.15);
    chargeOsc.connect(chargeGain);
    chargeGain.connect(ctx.destination);
    chargeOsc.start(now);
  }

  function updateChargeHum(power) {
    if (!chargeOsc || !audioCtx) return;
    chargeOsc.frequency.setTargetAtTime(160 + power * 520, audioCtx.currentTime, 0.03);
  }

  function stopChargeHum() {
    if (!chargeOsc || !audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      chargeGain.gain.setTargetAtTime(0.0001, now, 0.02);
      chargeOsc.stop(now + 0.06);
    } catch {
      // ignore
    }
    chargeOsc = null;
    chargeGain = null;
  }

  function playLaunchWhoosh(power = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220 + power * 180, now);
    osc.frequency.exponentialRampToValueAtTime(760 + power * 300, now + 0.22);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  function playWinFanfare(mode) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (mode === "reward") {
      // Cheerful major arpeggio fanfare
      const seq = [
        { f: 523.25, t: 0, d: 0.14 },
        { f: 659.25, t: 0.1, d: 0.14 },
        { f: 783.99, t: 0.2, d: 0.14 },
        { f: 1046.5, t: 0.32, d: 0.42 },
        { f: 1318.5, t: 0.44, d: 0.45 }
      ];
      seq.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.16, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      });
    } else {
      // Playful comical cartoon bounce sting
      const seq = [
        { f: 440, t: 0, d: 0.12, type: "square" },
        { f: 587, t: 0.11, d: 0.12, type: "square" },
        { f: 392, t: 0.24, d: 0.14, type: "sawtooth" },
        { f: 523, t: 0.36, d: 0.18, type: "triangle" }
      ];
      seq.forEach(n => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.f, now + n.t);
        if (n.t === 0.36) {
          osc.frequency.exponentialRampToValueAtTime(880, now + n.t + 0.2);
        }
        gain.gain.setValueAtTime(0.11, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.08);
      });
    }
  }

  function speakText(text) {
    if (!getPreferences().voiceOn || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "zh-CN";
      utter.rate = 1.08;
      utter.pitch = 1.25;
      activeUtterance = utter;
      const done = () => { if (activeUtterance === utter) activeUtterance = null; };
      utter.onend = done;
      utter.onerror = done;
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis unsupported
    }
  }


  function cancelSpeech() {
    if (activeUtterance) window.speechSynthesis?.cancel();
    activeUtterance = null;
  }

  function closeAudio() {
    stopChargeHum();
    if (audioCtx && audioCtx.state !== 'closed') void audioCtx.close().catch(() => {});
    audioCtx = null;
    cancelSpeech();
  }

  return { ensureAudio, playTickSound, playPopSound, playModeSwitchSound, startChargeHum, updateChargeHum, stopChargeHum, playLaunchWhoosh, playWinFanfare, speakText, cancelSpeech, closeAudio };
}
