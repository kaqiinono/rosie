export function calculationGrid(rows: number, groups: number, cells: number, split = false) {
  const margin = 4
  const rowStep = 36
  const cellStep = 33
  const groupWidth = cells * cellStep + 3
  const groupStep = groupWidth + 9
  const paths: { d: string; fill: string; stroke: string; dash?: string }[] = []

  for (let row = 0; row < rows; row++) {
    const y = margin + row * rowStep
    for (let group = 0; group < groups; group++) {
      const x = margin + group * groupStep
      paths.push({ d: `M${x} ${y}h${groupWidth}v26h-${groupWidth}Z`, fill: 'none', stroke: '#b85547' })
      for (let cell = 0; cell < cells; cell++) {
        paths.push({
          d: `M${x + 10 + cell * cellStep} ${y + 5}h16v16h-16Z`,
          fill: 'white',
          stroke: '#292321',
        })
      }
    }
  }

  const height = margin * 2 + (rows - 1) * rowStep + 26
  if (split) {
    const center = margin + groupWidth + 4.5
    paths.push({ d: `M${center} 1V${height - 1}`, fill: 'none', stroke: '#b85547', dash: '4 2' })
  }

  return {
    kind: 'svg' as const,
    viewBox: `0 0 ${margin * 2 + groups * groupStep - 9} ${height}`,
    paths,
  }
}
