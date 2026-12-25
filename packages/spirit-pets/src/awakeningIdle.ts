export const awakeningSeconds = 6
const easeSeconds = 1.2
const wakeAt = awakeningSeconds - easeSeconds
const handoff = .12
const fps = 30

// The 1280 × 720 clips already include the sky. Only the middle of the
// ceremony uses a transparent portrait and particles over the separate sky.
export function prepareAwakening(stage: HTMLDivElement, opening: HTMLVideoElement,
  arrival: HTMLVideoElement, drawParticles: (t: number) => void) {
  let phase: 'opening' | 'particles' | 'arrival' | undefined
  let openingFrame = 0
  let openingStart: number | undefined
  let playing = false
  let ramp = 0

  function reveal() {
    if (!playing || arrival.paused) return
    arrival.style.opacity = '1'
    if (ramp || arrival.playbackRate >= 1) return
    const start = performance.now()
    const initial = arrival.playbackRate
    const accelerate = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / (easeSeconds * 1000))
      const rate = initial + (1 - initial) * t
      if (t === 1 || rate - arrival.playbackRate >= .05) arrival.playbackRate = rate
      ramp = t < 1 ? requestAnimationFrame(accelerate) : 0
    }
    ramp = requestAnimationFrame(accelerate)
  }

  function pause() {
    playing = false
    cancelAnimationFrame(ramp)
    ramp = 0
    if (!arrival.paused) arrival.pause()
  }

  function fallback() {
    pause()
    arrival.style.opacity = '0'
  }

  arrival.addEventListener('playing', reveal)
  arrival.addEventListener('error', fallback)

  function draw(seconds: number, hidden: boolean) {
    const next = seconds < easeSeconds ? 'opening' : seconds < wakeAt ? 'particles' : 'arrival'
    if (phase !== next) {
      phase = next
      stage.dataset.phase = phase
      opening.style.opacity = '0'
      if (phase === 'opening') {
        fallback()
        if (arrival.currentTime) arrival.currentTime = 0
        openingStart = undefined
        openingFrame = 0
        if (opening.currentTime) opening.currentTime = 0
      }
      if (phase === 'arrival') arrival.playbackRate = .25
    }
    if (hidden) {
      pause()
      return
    }

    if (phase === 'opening') {
      // Sample just the first 0.3s forwards and back. Keep frame zero still
      // during both handoffs and never blend neighbouring animation frames.
      if (opening.error) {
        opening.style.opacity = '0'
        return
      }
      if (openingStart === undefined) {
        if (seconds > handoff || opening.readyState < 2 || opening.seeking) return
        openingStart = seconds
      }
      const u = Math.min(1, Math.max(0, (seconds - handoff) / (easeSeconds - 2 * handoff)))
      const frame = Math.round(4.5 * (1 - Math.cos(2 * Math.PI * u)))
      if (frame !== openingFrame && !opening.seeking) {
        opening.currentTime = frame ? (frame + .5) / fps : 0
        openingFrame = frame
      }
      opening.style.opacity = String(Math.min(1, (seconds - openingStart) / handoff, (easeSeconds - seconds) / handoff))
    } else if (phase === 'particles') {
      const t = (seconds - easeSeconds) / (wakeAt - easeSeconds)
      drawParticles(t + .03 * Math.sin(2 * Math.PI * t))
    } else if (!playing && !arrival.error) {
      // Keep the original art visible until the browser presents a real frame.
      playing = true
      void arrival.play().catch(() => {
        if (playing && arrival.paused) arrival.style.opacity = '0'
      })
    }
  }

  return {
    draw,
    dispose() {
      arrival.removeEventListener('playing', reveal)
      arrival.removeEventListener('error', fallback)
      fallback()
      opening.style.opacity = '0'
      delete stage.dataset.phase
    },
  }
}
