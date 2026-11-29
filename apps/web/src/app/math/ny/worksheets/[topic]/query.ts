export type PageQuery = Record<string, string | string[] | undefined>

export function optionQuery(values: PageQuery) {
  const options = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if ((key === 'mode' || key === 'source' || key === 'fixed' || key.startsWith('g-')) && typeof value === 'string') options.set(key, value)
  }
  return options.toString()
}
