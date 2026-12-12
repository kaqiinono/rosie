/** Old versions persisted the full duration on natural completion. */
export function resumeSeconds(savedMs: number, duration: number, explicitMs?: number) {
  if (explicitMs === undefined && savedMs >= Math.round(duration * 1000)) return 0
  return Math.min((explicitMs ?? savedMs) / 1000, Math.max(0, duration - 0.1))
}

export function shouldSavePosition(next: number, saved: number) {
  return next === 0 ? saved !== 0 : Math.abs(next - saved) >= 500
}
