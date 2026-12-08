import { AMBIENT_CHANNELS } from "./catalog"

export function createTimerAudio(getState) {
  let ctx = null;
  let utterance = null;
  let noiseBuffer = null;
  let brownBuffer = null;
  const activeNodes = {};

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      // 3-second pink-ish filtered buffer
      const len = ctx.sampleRate * 3;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
    }
    if (!brownBuffer && ctx) {
      const len = ctx.sampleRate * 3;
      brownBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = brownBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 0.8;
      }
    }
    return ctx;
  }

  function playTone(freq, startOffset, duration, type = "sine", peakGain = 0.14) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + startOffset;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playPop(pitch = 560) {
    if (!getState().settings.uiSoundEnabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, now + 0.065);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playStartSound() {
    playTone(523.25, 0, 0.18, "triangle", 0.13);
    playTone(659.25, 0.09, 0.22, "triangle", 0.14);
    playTone(783.99, 0.18, 0.3, "sine", 0.15);
  }

  function playChime(style = getState().settings.chimeStyle) {
    if (style === "musicbox") {
      const notes = [659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
      notes.forEach((n, i) => playTone(n, i * 0.15, 0.55, "sine", 0.13));
    } else if (style === "twinkle") {
      const notes = [523.25, 523.25, 783.99, 783.99, 880, 880, 783.99];
      notes.forEach((n, i) => playTone(n, i * 0.18, 0.38, "triangle", 0.13));
    } else if (style === "bell") {
      [587.33, 880, 1174.66].forEach((n, i) => playTone(n, i * 0.22, 0.85, "sine", 0.14));
    } else {
      // marimba default
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => playTone(n, i * 0.11, 0.42, "triangle", 0.16));
    }
  }

  function speak(text) {
    if (!getState().settings.voiceEnabled) return;
    if (!("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utterance = utter;
      utter.lang = "zh-CN";
      utter.rate = 1.03;
      utter.pitch = 1.18;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech errors silently
    }
  }

  function shouldAmbientPlay() {
    if (!getState().settings.ambientFocusOnly) return true;
    return getState().timer.mode === "focus" && getState().timer.status === "running";
  }

  function stopChannel(id) {
    const entry = activeNodes[id];
    if (!entry) return;
    if (entry.timer) clearInterval(entry.timer);
    try { entry.src?.stop(); } catch {}
    try { entry.lfo?.stop(); } catch {}
    try { entry.gain?.disconnect(); } catch {}
    delete activeNodes[id];
  }

  function startChannel(id) {
    if (activeNodes[id]) return;
    const ac = ensureCtx();
    if (!ac) return;
    const masterVol = (getState().settings.ambientMasterVol / 100) * 0.55;
    const gain = ac.createGain();
    gain.gain.value = masterVol;
    gain.connect(ac.destination);

    if (id === "rain") {
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 950;
      filter.Q.value = 0.55;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      activeNodes[id] = { src, gain, baseScale: 1.0 };
    } else if (id === "forest") {
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 520;
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(gain);
      src.start();
      lfo.start();
      const timer = setInterval(() => {
        if (Math.random() < 0.45 && getState().ambientActive.forest && shouldAmbientPlay()) {
          const base = 1900 + Math.random() * 700;
          playTone(base, 0, 0.08, "sine", 0.025 * (getState().settings.ambientMasterVol / 50));
          playTone(base * 1.25, 0.09, 0.1, "sine", 0.022 * (getState().settings.ambientMasterVol / 50));
        }
      }, 3200);
      activeNodes[id] = { src, lfo, gain, timer, baseScale: 0.9 };
    } else if (id === "fire") {
      const src = ac.createBufferSource();
      src.buffer = brownBuffer;
      src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 280;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      const timer = setInterval(() => {
        if (Math.random() < 0.55 && getState().ambientActive.fire && shouldAmbientPlay()) {
          playTone(120 + Math.random() * 240, 0, 0.04, "triangle", 0.03 * (getState().settings.ambientMasterVol / 50));
        }
      }, 520);
      activeNodes[id] = { src, gain, timer, baseScale: 1.1 };
    } else if (id === "ocean") {
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 600;
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 340;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(gain);
      src.start();
      lfo.start();
      activeNodes[id] = { src, lfo, gain, baseScale: 1.05 };
    } else if (id === "chimes") {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const timer = setInterval(() => {
        if (getState().ambientActive.chimes && shouldAmbientPlay()) {
          const f = scale[Math.floor(Math.random() * scale.length)];
          playTone(f, 0, 1.3, "sine", 0.05 * (getState().settings.ambientMasterVol / 50));
        }
      }, 2400);
      activeNodes[id] = { gain, timer, baseScale: 1.0 };
    } else if (id === "tick") {
      const timer = setInterval(() => {
        if (getState().ambientActive.tick && getState().timer.status === "running") {
          playTone(860, 0, 0.025, "triangle", 0.04 * (getState().settings.ambientMasterVol / 50));
        }
      }, 1000);
      activeNodes[id] = { gain, timer, baseScale: 1.0 };
    }
  }

  function syncAmbient() {
    const canPlay = shouldAmbientPlay();
    AMBIENT_CHANNELS.forEach((ch) => {
      const want = Boolean(getState().ambientActive[ch.id]);
      if (want && canPlay) {
        startChannel(ch.id);
        if (activeNodes[ch.id] && activeNodes[ch.id].gain && ctx) {
          const vol = (getState().settings.ambientMasterVol / 100) * 0.55 * (activeNodes[ch.id].baseScale || 1);
          activeNodes[ch.id].gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.08);
        }
      } else {
        stopChannel(ch.id);
      }
    });
  }

  function dispose() {
    Object.keys(activeNodes).forEach(stopChannel);
    if (utterance && window.speechSynthesis?.speaking) window.speechSynthesis.cancel();
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }

  return { playPop, playStartSound, playChime, speak, syncAmbient, dispose };
}
