export function keywordMatches(text: string, pairs: [string, string][] = []) {
  const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length)
  const matches: { start: number; end: number; cls: string }[] = []

  const lo = text.toLowerCase()
  for (const [phrase, cls] of sorted) {
    const ph = phrase.toLowerCase()
    if (!ph) continue // 空短语会让 indexOf 在每个位置命中、死循环
    let idx = 0
    while ((idx = lo.indexOf(ph, idx)) !== -1) {
      const end = idx + phrase.length
      const overlap = matches.some(m => idx < m.end && end > m.start)
      if (!overlap) matches.push({ start: idx, end, cls })
      idx = end
    }
  }

  return matches.sort((a, b) => a.start - b.start)
}
