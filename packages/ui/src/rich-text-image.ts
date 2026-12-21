export const RICH_INLINE_IMG_CLASS = 'rich-inline-img'

/** Allowed width presets (percent of container). */
export const RICH_IMG_WIDTH_PCTS = [40, 60, 80, 100] as const

export type RichImgWidthPct = (typeof RICH_IMG_WIDTH_PCTS)[number]

export const DEFAULT_RICH_IMG_WIDTH_PCT: RichImgWidthPct = 80

export const RICH_IMG_WIDTH_PCT_LABELS: Record<RichImgWidthPct, string> = {
  40: '40%',
  60: '60%',
  80: '80%',
  100: '100%',
}

/** Legacy size class → width percent (migration). */
const LEGACY_SIZE_TO_PCT: Record<string, RichImgWidthPct> = {
  'rich-img-sm': 40,
  'rich-img-md': 60,
  'rich-img-lg': 80,
  'rich-img-full': 100,
}

export function richImgPctClass(pct: number): string {
  return `rich-img-pct-${clampRichImgWidthPct(pct)}`
}

export function clampRichImgWidthPct(pct: number): RichImgWidthPct {
  const allowed = RICH_IMG_WIDTH_PCTS as readonly number[]
  if (allowed.includes(pct)) return pct as RichImgWidthPct
  let nearest: RichImgWidthPct = DEFAULT_RICH_IMG_WIDTH_PCT
  let minDiff = Infinity
  for (const p of RICH_IMG_WIDTH_PCTS) {
    const diff = Math.abs(p - pct)
    if (diff < minDiff) {
      minDiff = diff
      nearest = p
    }
  }
  return nearest
}

export function parseRichImgWidthPct(className: string): RichImgWidthPct {
  const match = className.match(/rich-img-pct-(\d+)/)
  if (match) return clampRichImgWidthPct(parseInt(match[1]!, 10))
  for (const [legacy, pct] of Object.entries(LEGACY_SIZE_TO_PCT)) {
    if (className.includes(legacy)) return pct
  }
  return DEFAULT_RICH_IMG_WIDTH_PCT
}

/** Min width floor (px) paired with each width preset. */
export const RICH_IMG_MIN_WIDTH_PX: Record<RichImgWidthPct, number> = {
  40: 300,
  60: 500,
  80: 600,
  100: 800,
}

export function richImgMinWidth(pct: RichImgWidthPct): string {
  return `${RICH_IMG_MIN_WIDTH_PX[pct]}px`
}

export const RICH_IMG_ALIGN_CLASSES = {
  block: 'rich-img-block',
  left: 'rich-img-left',
  right: 'rich-img-right',
} as const

export type RichImgAlign = (typeof RICH_IMG_ALIGN_CLASSES)[keyof typeof RICH_IMG_ALIGN_CLASSES]

export const RICH_IMG_ALIGN_VALUES: RichImgAlign[] = Object.values(RICH_IMG_ALIGN_CLASSES)

export const DEFAULT_RICH_IMG_ALIGN: RichImgAlign = RICH_IMG_ALIGN_CLASSES.block

export const RICH_IMG_ALIGN_LABELS: Record<RichImgAlign, string> = {
  [RICH_IMG_ALIGN_CLASSES.block]: '独占',
  [RICH_IMG_ALIGN_CLASSES.left]: '左图',
  [RICH_IMG_ALIGN_CLASSES.right]: '右图',
}

export function parseRichImgAlign(className: string): RichImgAlign {
  const tokens = className.split(/\s+/).filter(Boolean)
  for (const align of RICH_IMG_ALIGN_VALUES) {
    if (tokens.includes(align)) return align
  }
  return DEFAULT_RICH_IMG_ALIGN
}

export function richImgClassAttr(
  widthPct: RichImgWidthPct = DEFAULT_RICH_IMG_WIDTH_PCT,
  align: RichImgAlign = DEFAULT_RICH_IMG_ALIGN,
): string {
  return `${RICH_INLINE_IMG_CLASS} ${richImgPctClass(widthPct)} ${align}`
}
