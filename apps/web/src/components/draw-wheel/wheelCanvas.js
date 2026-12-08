// Canvas rendering, animation and pointer geometry for both wheel layouts.
export function createWheelCanvas({ root, wheelStage, wheelCanvas, wheelCtx, confettiCanvas, confettiCtx,
  reducedMotion, getPreferences, getActiveItems, getPalette, playTickSound, updateCharge, onApproach, onFinish }) {
  // =====================================================
  // 6. Confetti & Spark Particles Engine
  // =====================================================
  let confettiParticles = [];
  let wheelSparks = [];

  function resizeConfettiCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = confettiCanvas.getBoundingClientRect();
    confettiCanvas.width = Math.round(width * dpr);
    confettiCanvas.height = Math.round(height * dpr);
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function launchConfetti(originX, originY, count = 110) {
    if (reducedMotion.matches || !confettiCtx) return;
    const rect = confettiCanvas.getBoundingClientRect();
    originX -= rect.left;
    originY -= rect.top;
    const colors = getPreferences().mode === "reward"
      ? ["#ff6b57", "#ffb703", "#06d6a0", "#4cc9f0", "#f72585", "#ffffff"]
      : ["#00f5d4", "#ff4791", "#fee440", "#9b5de5", "#00bbf9", "#ffffff"];
    const emojis = getPreferences().mode === "reward" ? ["⭐", "🎉", "✨", "🎁"] : ["⚡", "😜", "👾", "💥"];

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 11;
      confettiParticles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 6 + Math.random() * 8,
        color: colors[i % colors.length],
        emoji: i % 10 === 0 ? emojis[i % emojis.length] : null,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        life: 1,
        decay: 0.009 + Math.random() * 0.008
      });
    }
  }

  function spawnPegSparks(x, y, count = 5) {
    if (reducedMotion.matches) return;
    const color = getPreferences().mode === "reward" ? "#fff3b0" : "#00f5d4";
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI + Math.random() * Math.PI;
      const spd = 1.5 + Math.random() * 3.5;
      wheelSparks.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.5,
        r: 2 + Math.random() * 2.5,
        color,
        life: 1
      });
    }
  }

  // =====================================================
  // 7. Wheel Canvas Geometry & Physics Engine
  // =====================================================
  const POINTER_ANGLE = -Math.PI / 2; // 12 o'clock
  let wheelLogicalSize = 520;
  let wheelRotation = 0; // Radians, clockwise
  let angularVel = 0;    // Rad/sec
  let spinState = "idle"; // "idle" | "charging" | "spinning"
  let pointerAngle = 0;  // Clacker spring deflection angle
  let pointerVel = 0;
  let chargeStartTime = 0;
  let chargePower = 0;
  let marqueePhase = 0;
  let lastFrameTime = performance.now();
  let frame;
  let fontFamily = 'sans-serif';

  function resizeWheelCanvas() {
    const rect = wheelStage.getBoundingClientRect();
    fontFamily = getComputedStyle(root).fontFamily;
    const size = Math.max(1, Math.round(rect.width));
    wheelLogicalSize = size;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    wheelCanvas.width = size * dpr;
    wheelCanvas.height = size * dpr;
    wheelCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function normalizeAngle(rad) {
    const twoPi = Math.PI * 2;
    return ((rad % twoPi) + twoPi) % twoPi;
  }

  function buildSliceLayout(items) {
    if (!items.length) return [];
    const totalWeight = items.reduce((sum, it) => sum + (Number(it.weight) || 1), 0);
    let cursor = 0;
    return items.map((item, idx) => {
      const w = Number(item.weight) || 1;
      const sweep = (w / totalWeight) * Math.PI * 2;
      const slice = {
        item,
        index: idx,
        start: cursor,
        end: cursor + sweep,
        mid: cursor + sweep / 2,
        sweep,
        pct: ((w / totalWeight) * 100).toFixed(1)
      };
      cursor += sweep;
      return slice;
    });
  }

  function getPegAngles(slices) {
    if (!slices.length) return [];
    const pegs = [];
    if (slices.length === 1) {
      for (let i = 0; i < 8; i++) pegs.push((i / 8) * Math.PI * 2);
      return pegs;
    }
    slices.forEach(s => {
      pegs.push(s.start);
      // Add gentle intermediate studs if slice is super wide (> 75 deg)
      if (s.sweep > Math.PI * 0.42) {
        pegs.push(s.mid);
      }
    });
    return pegs;
  }

  let layout = null;
  function currentLayout() {
    const items = getActiveItems();
    if (layout?.items === items) return layout;
    const slices = buildSliceLayout(items);
    layout = { items, slices, pegs: getPegAngles(slices) };
    return layout;
  }

  function drawWheel() {
    const size = wheelLogicalSize;
    const cx = size / 2;
    const cy = size / 2;
    const bezelR = size * 0.475;
    const rimInnerR = size * 0.425;
    const wheelR = size * 0.415;
    const ctx = wheelCtx;

    ctx.clearRect(0, 0, size, size);

    const { slices, pegs } = currentLayout();
    const isReward = getPreferences().mode === "reward";

    // 1. Outer Arcade Bezel Ring
    ctx.save();
    const bezelGrad = ctx.createLinearGradient(0, cy - bezelR, 0, cy + bezelR);
    if (isReward) {
      bezelGrad.addColorStop(0, "#ff8b60");
      bezelGrad.addColorStop(0.5, "#ff5c47");
      bezelGrad.addColorStop(1, "#d93d2b");
    } else {
      bezelGrad.addColorStop(0, "#8338ec");
      bezelGrad.addColorStop(0.5, "#5a189a");
      bezelGrad.addColorStop(1, "#3c096c");
    }
    ctx.beginPath();
    ctx.arc(cx, cy, bezelR, 0, Math.PI * 2);
    ctx.fillStyle = bezelGrad;
    ctx.fill();

    // Outer Bright Rim Stroke
    ctx.lineWidth = Math.max(4, size * 0.012);
    ctx.strokeStyle = isReward ? "#fff4d9" : "#00f5d4";
    ctx.stroke();

    // Inner Gold / Neon Trim
    ctx.beginPath();
    ctx.arc(cx, cy, rimInnerR, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(3, size * 0.01);
    ctx.strokeStyle = isReward ? "#ffd166" : "#ff4791";
    ctx.stroke();
    ctx.restore();

    // 2. Chasing Marquee LED Bulbs around Bezel
    const bulbCount = 24;
    const bulbOrbit = (bezelR + rimInnerR) / 2;
    const bulbRadius = Math.max(3.5, size * 0.013);
    const phaseStep = Math.floor(marqueePhase);
    for (let i = 0; i < bulbCount; i++) {
      const a = (i / bulbCount) * Math.PI * 2;
      const bx = cx + Math.cos(a) * bulbOrbit;
      const by = cy + Math.sin(a) * bulbOrbit;
      const isLit = (i + phaseStep) % 2 === 0;

      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, bulbRadius, 0, Math.PI * 2);
      if (isLit) {
        ctx.fillStyle = isReward
          ? (i % 4 === 0 ? "#fffbe6" : "#ffd166")
          : (i % 4 === 0 ? "#00f5d4" : "#ff4791");
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 12;
      } else {
        ctx.fillStyle = isReward ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.18)";
      }
      ctx.fill();
      ctx.restore();
    }

    // 3. Draw Slices (or Empty Placeholder)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
    ctx.clip();

    if (!slices.length) {
      ctx.fillStyle = isReward ? "#fff4e6" : "#2d1b54";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = isReward ? "#8a6c66" : "#d7c4ff";
      ctx.font = `900 ${Math.round(size * 0.048)}px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("转盘还是空的哦 ✨", cx, cy - size * 0.14);
      ctx.font = `700 ${Math.round(size * 0.034)}px ${fontFamily}`;
      ctx.fillText("请在右侧添加内容或点“恢复默认”", cx, cy + size * 0.14);
    } else {
      const palette = getPalette();
      slices.forEach((slice, idx) => {
        const startA = slice.start + wheelRotation;
        const endA = slice.end + wheelRotation;
        const midA = slice.mid + wheelRotation;
        const baseColor = slice.item.color || palette[idx % palette.length];

        // Slice Radial Fill
        const grad = ctx.createRadialGradient(cx, cy, wheelR * 0.1, cx, cy, wheelR);
        grad.addColorStop(0, lightenHex(baseColor, 22));
        grad.addColorStop(0.75, baseColor);
        grad.addColorStop(1, darkenHex(baseColor, 14));

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelR + 1, startA, endA);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp Slice Divider
        if (slices.length > 1) {
          ctx.lineWidth = Math.max(2, size * 0.006);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
          ctx.stroke();
        }

        // Slice Content (Emoji + Label)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(midA);

        const isMystery = getPreferences().mysteryMode;
        const displayEmoji = isMystery ? "❓" : (slice.item.emoji || (isReward ? "🎁" : "😜"));
        const displayLabel = isMystery ? (isReward ? "神秘大奖" : "神秘捣蛋") : slice.item.text;

        // Dynamic font size based on slice angle and total wheel size
        const arcWidthAtText = Math.max(22, wheelR * 0.52 * Math.min(slice.sweep, 1.3));
        const emojiSize = Math.round(Math.min(size * 0.06, Math.max(15, arcWidthAtText * 0.44)));
        const textSize = Math.round(Math.min(size * 0.029, Math.max(10, arcWidthAtText * 0.24)));

        // Flip left-hemisphere slices so every label stays upright and readable
        const normMid = normalizeAngle(midA);
        const flipLeft = normMid > Math.PI * 0.5 && normMid < Math.PI * 1.5;
        if (flipLeft) {
          ctx.rotate(Math.PI);
        }
        const dir = flipLeft ? -1 : 1;

        // Emoji near outer edge
        ctx.font = `${emojiSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0,0,0,0.28)";
        ctx.shadowBlur = 4;
        ctx.fillText(displayEmoji, dir * wheelR * 0.84, 0);

        // Text along radius (safely outside center button, up to emoji)
        ctx.font = `900 ${textSize}px "PingFang SC", "Microsoft YaHei UI", sans-serif`;
        ctx.textAlign = flipLeft ? "left" : "right";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(3, textSize * 0.25);
        ctx.strokeStyle = "rgba(25, 12, 42, 0.78)";
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = 3;

        const maxTextWidth = wheelR * 0.41;
        const canTwoLine = arcWidthAtText >= textSize * 2.35;
        const lines = wrapRadialLines(ctx, displayLabel, maxTextWidth, canTwoLine);
        const lineH = textSize * 1.18;
        const startY = lines.length === 2 ? -lineH * 0.5 : 0;
        lines.forEach((ln, li) => {
          const y = startY + li * lineH;
          ctx.strokeText(ln, dir * wheelR * 0.73, y);
          ctx.fillText(ln, dir * wheelR * 0.73, y);
        });
        ctx.restore();
      });

      // Glossy Candy Specular Overlay
      const shine = ctx.createLinearGradient(0, cy - wheelR, 0, cy + wheelR * 0.4);
      shine.addColorStop(0, "rgba(255, 255, 255, 0.26)");
      shine.addColorStop(0.5, "rgba(255, 255, 255, 0.04)");
      shine.addColorStop(1, "rgba(0, 0, 0, 0.08)");
      ctx.fillStyle = shine;
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
      ctx.fill();

      // Speed Motion Lines when spinning fast
      if (angularVel > 8) {
        const alpha = Math.min(0.35, (angularVel - 8) * 0.025);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + wheelRotation * 1.4;
          ctx.beginPath();
          ctx.arc(cx, cy, wheelR * (0.68 + (i % 3) * 0.1), a, a + 0.42);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.restore();

    // 4. Shiny Rim Pegs (Physical Studs)
    const pegRadius = Math.max(4, size * 0.012);
    pegs.forEach(pLocal => {
      const pWorld = pLocal + wheelRotation;
      const px = cx + Math.cos(pWorld) * (wheelR - pegRadius * 0.6);
      const py = cy + Math.sin(pWorld) * (wheelR - pegRadius * 0.6);

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, pegRadius, 0, Math.PI * 2);
      const pGrad = ctx.createRadialGradient(px - 1.5, py - 1.5, 1, px, py, pegRadius);
      pGrad.addColorStop(0, "#ffffff");
      pGrad.addColorStop(0.5, isReward ? "#ffd166" : "#00f5d4");
      pGrad.addColorStop(1, isReward ? "#b56500" : "#5a189a");
      ctx.fillStyle = pGrad;
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 4;
      ctx.fill();
      ctx.restore();
    });

    // 5. Peg Hit Sparks
    wheelSparks.forEach(sp => {
      ctx.save();
      ctx.globalAlpha = sp.life;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 6. Top Spring-Loaded Clacker Pointer (12 o'clock)
    const ptrPivotX = cx;
    const ptrPivotY = cy - bezelR + size * 0.015;
    const ptrLen = size * 0.115;
    const ptrHalfW = size * 0.042;

    ctx.save();
    ctx.translate(ptrPivotX, ptrPivotY);
    ctx.rotate(-pointerAngle); // Deflects realistically when pegs sweep right/clockwise

    ctx.shadowColor = "rgba(0, 0, 0, 0.36)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    ctx.beginPath();
    ctx.moveTo(0, ptrLen);
    ctx.lineTo(-ptrHalfW, 0);
    ctx.quadraticCurveTo(0, -ptrHalfW * 0.75, ptrHalfW, 0);
    ctx.closePath();

    const ptrGrad = ctx.createLinearGradient(0, -10, 0, ptrLen);
    ptrGrad.addColorStop(0, isReward ? "#ffe066" : "#00f5d4");
    ptrGrad.addColorStop(1, isReward ? "#ff4757" : "#ff007f");
    ctx.fillStyle = ptrGrad;
    ctx.fill();

    ctx.lineWidth = Math.max(2.5, size * 0.007);
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Pointer Rivet Cap
    ctx.beginPath();
    ctx.arc(0, 2, ptrHalfW * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }

  function wrapRadialLines(ctx, text, maxWidth, canTwoLine) {
    if (ctx.measureText(text).width <= maxWidth) return [text];
    if (!canTwoLine || text.length <= 4) return [fitText(ctx, text, maxWidth)];
    let splitIdx = Math.ceil(text.length / 2);
    // Prefer splitting on space if one exists near the middle
    const midSpace = text.indexOf(" ", Math.max(1, splitIdx - 2));
    if (midSpace > 0 && midSpace <= text.length - 2) {
      splitIdx = midSpace + 1;
    }
    const line1 = text.slice(0, splitIdx).trim();
    const line2 = text.slice(splitIdx).trim();
    if (!line2) return [fitText(ctx, line1, maxWidth)];
    return [fitText(ctx, line1, maxWidth), fitText(ctx, line2, maxWidth)];
  }

  function fitText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) {
      t = t.slice(0, -1);
    }
    return t + "…";
  }

  function lightenHex(hex, amount) {
    return shiftHex(hex, amount);
  }

  function darkenHex(hex, amount) {
    return shiftHex(hex, -amount);
  }

  function shiftHex(hex, amount) {
    const clean = hex.replace("#", "");
    if (clean.length !== 6) return hex;
    const num = parseInt(clean, 16);
    const r = Math.min(255, Math.max(0, (num >> 16) + amount));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
    const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
    return `rgb(${r}, ${g}, ${b})`;
  }


  let spinStarted = 0, spinDuration = 0, spinFrom = 0, spinTo = 0;
  function animate(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    // Marquee Lights Speed
    const marqueeSpeed = spinState === "spinning" ? 16 : spinState === "charging" ? 22 : 3.2;
    marqueePhase = (marqueePhase + dt * marqueeSpeed) % 24;

    // Charging Power Update
    if (spinState === "charging") {
      const heldMs = now - chargeStartTime;
      if (heldMs > 130) {
        chargePower = Math.min(1, (heldMs - 130) / 1200);
        updateCharge(chargePower);
      }
    }

    // Wheel Spin Physics
    if (spinState === "spinning") {
      const { pegs } = currentLayout();

      const prevRot = wheelRotation;
      const progress = Math.min(1, (now - spinStarted) / spinDuration);
      wheelRotation = spinFrom + (spinTo - spinFrom) * (1 - Math.pow(1 - progress, 4));
      angularVel = Math.max(0, (wheelRotation - prevRot) / Math.max(dt, 0.001));

      // Detect peg collisions across POINTER_ANGLE
      const dRot = wheelRotation - prevRot;
      if (dRot > 0 && pegs.length > 0) {
        const a0 = normalizeAngle(POINTER_ANGLE - prevRot);
        let triggered = false;
        for (const p of pegs) {
          const dist = normalizeAngle(a0 - p);
          if (dist > 0 && dist <= dRot) {
            triggered = true;
            break;
          }
        }
        if (triggered) {
          pointerAngle = Math.min(0.72, Math.max(pointerAngle, 0.28) + Math.min(0.32, angularVel * 0.015));
          playTickSound(angularVel);
          spawnPegSparks(wheelLogicalSize / 2, wheelLogicalSize * 0.08, 4);
        }
      }

      // Suspense Mascot Cue
      if (angularVel < 2.2 && angularVel > 0.15) {
        onApproach();
      }

      // Stop condition
      if (progress >= 1) {
        angularVel = 0;
        spinState = "idle";
        onFinish();
      }
    }

    // Clacker Spring Return Physics
    const springForce = -240 * pointerAngle - 18 * pointerVel;
    pointerVel += springForce * dt;
    pointerAngle += pointerVel * dt;
    if (Math.abs(pointerAngle) < 0.002 && Math.abs(pointerVel) < 0.01) {
      pointerAngle = 0;
      pointerVel = 0;
    }

    // Update Peg Sparks
    wheelSparks = wheelSparks.filter(sp => {
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vy += 0.16;
      sp.life -= 0.05;
      return sp.life > 0;
    });

    // Render Wheel
    drawWheel();

    // Render Fullscreen Confetti
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    if (confettiParticles.length > 0) {
      confettiParticles = confettiParticles.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.25;
        p.vx *= 0.99;
        p.rot += p.vRot;
        p.life -= p.decay;

        confettiCtx.save();
        confettiCtx.globalAlpha = Math.max(0, p.life);
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rot);
        if (p.emoji) {
          confettiCtx.font = `${p.size * 2}px sans-serif`;
          confettiCtx.textAlign = "center";
          confettiCtx.textBaseline = "middle";
          confettiCtx.fillText(p.emoji, 0, 0);
        } else {
          confettiCtx.fillStyle = p.color;
          confettiCtx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        }
        confettiCtx.restore();
        return p.life > 0 && p.y < confettiCanvas.clientHeight + 60;
      });
    }

    if (frame !== undefined) frame = requestAnimationFrame(animate);
  }

  function startCharge() {
    spinState = 'charging';
    chargeStartTime = performance.now();
    chargePower = 0;
  }

  function finishCharge() {
    spinState = 'idle';
    return chargePower;
  }

  function startSpin(entryId, power) {
    const winner = currentLayout().slices.find(slice => slice.item.id === entryId);
    if (!winner) return false;
    spinFrom = wheelRotation;
    const target = normalizeAngle(POINTER_ANGLE - (winner.start + winner.end) / 2);
    const turns = reducedMotion.matches ? 0 : 6 + Math.round(power * 4);
    spinTo = spinFrom + turns * Math.PI * 2 + normalizeAngle(target - normalizeAngle(spinFrom));
    spinDuration = reducedMotion.matches ? 180 : 3800 + power * 1100;
    spinStarted = performance.now();
    angularVel = 25;
    spinState = 'spinning';
    return true;
  }

  function resize() {
    resizeWheelCanvas();
    resizeConfettiCanvas();
  }

  function start() {
    if (frame === undefined) frame = requestAnimationFrame(animate);
  }

  function stop() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  }

  return { start, stop, resize, launchConfetti, startCharge, finishCharge, startSpin, getState: () => spinState };
}
