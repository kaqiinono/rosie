/** A late receipt belongs only to the round that submitted it. */
export function createRoundStars(initial = 0) {
  let confirmed = initial
  const pending = new Set<Promise<void>>()
  return {
    get total() { return confirmed },
    track(amount: number, receipt: Promise<boolean>) {
      const result = receipt.then(saved => {
        if (saved) confirmed += amount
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
