/** A late receipt belongs only to the round that submitted it. */
export function createRoundStars(initial = 0, restoredId?: string) {
  let confirmed = Number.isSafeInteger(initial) && initial > 0 ? initial : 0
  let roundId = restoredId
  const pending = new Set<Promise<void>>()
  return {
    // Persist this ID with the quiz so resuming a slot reuses its reward receipt.
    get id() { return roundId ??= crypto.randomUUID() },
    get total() { return confirmed },
    track(amount: number, receipt: Promise<boolean>, onConfirmed?: (total: number) => void) {
      const result = receipt.then(saved => {
        if (!saved) return
        confirmed += amount
        onConfirmed?.(confirmed)
      }, () => undefined)
      pending.add(result)
      void result.then(() => pending.delete(result))
    },
    async settled() {
      await Promise.all(pending)
      return confirmed
    },
  }
}
