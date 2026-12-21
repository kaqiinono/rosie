type ConfettiListener = (count: number) => void
const listeners = new Set<ConfettiListener>()

export function subscribeConfetti(listener: ConfettiListener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function launchConfetti(count = 30) {
  for (const listener of listeners) listener(count)
}

export function pickDifferent<T>(arr: T[], exclude: T): T {
  const choices = arr.filter(v => v !== exclude)
  return choices[Math.floor(Math.random() * choices.length)]
}
