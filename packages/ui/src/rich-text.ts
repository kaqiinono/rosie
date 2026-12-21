import DOMPurify from 'dompurify'
import { migrateProjectMediaUrl, projectMediaUrl } from '@rosie/core/project-media-url'
import { normalizeAllowedColor, normalizeRichColorMarks, sanitizeRichInlineStyle } from './rich-text-colors'
import {
  RICH_IMG_ALIGN_VALUES, richImgClassAttr, parseRichImgWidthPct, parseRichImgAlign,
  clampRichImgWidthPct, type RichImgAlign,
} from './rich-text-image'

export * from './rich-text-colors'
export * from './rich-text-image'

/**
 * Allowed tags for math problem text.
 * Math problems use basic formatting plus sup/sub for exponents/fractions.
 */
const ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'b', 'i', 'u', 'sup', 'sub', 'span', 'ul', 'ol', 'li']
// No 'style': problem text (all static content) uses zero inline styles, and
// the attribute only widens the attack surface (e.g. layout-overriding CSS).
const ALLOWED_ATTR = ['class']

/** Sanitize math problem text HTML to prevent XSS. */
export function sanitizeProblemText(html: string): string {
  if (typeof window === 'undefined') return ''
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false })
}

const RICH_ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'img', 'span', 'mark']
const RICH_ALLOWED_ATTR = ['src', 'alt', 'class', 'style', 'data-img-align', 'data-img-width-pct', 'data-color']

// Keep note-specific styles isolated from every other DOMPurify consumer.
let notePurifier: typeof DOMPurify | undefined
function getNotePurifier() {
  if (notePurifier) return notePurifier
  notePurifier = DOMPurify(window)
  notePurifier.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName === 'style' && typeof data.attrValue === 'string') {
      const safe = sanitizeRichInlineStyle(data.attrValue)
      if (safe) data.attrValue = safe
      else data.keepAttr = false
      return
    }
    if (data.attrName === 'data-color' && typeof data.attrValue === 'string') {
      const safe = normalizeAllowedColor(data.attrValue)
      if (safe) data.attrValue = safe
      else data.keepAttr = false
    }
  })
  return notePurifier
}

/** Images uploaded to project media summaries/ or notes/ paths. */
export function isAllowedRichImageSrc(src: string, bucket: string): boolean {
  const normalized = migrateProjectMediaUrl(src, bucket)
  if (!normalized.startsWith(projectMediaUrl(bucket, ''))) return false
  try {
    const { pathname } = new URL(normalized, 'https://rosie.invalid')
    return ['summaries', 'notes'].some(folder =>
      pathname.startsWith(projectMediaUrl(bucket, folder) + '/'))
  } catch {
    return false
  }
}

function normalizeImages(root: HTMLElement, bucket: string) {
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') ?? ''
    if (!isAllowedRichImageSrc(src, bucket)) img.remove()
    else {
      img.setAttribute('src', migrateProjectMediaUrl(src, bucket))
      const className = img.getAttribute('class') ?? ''
      const widthPct = img.getAttribute('data-img-width-pct')
        ? clampRichImgWidthPct(parseInt(img.getAttribute('data-img-width-pct')!, 10))
        : parseRichImgWidthPct(className)
      const dataAlign = img.getAttribute('data-img-align')
      const align: RichImgAlign =
        dataAlign && RICH_IMG_ALIGN_VALUES.includes(dataAlign as RichImgAlign)
          ? (dataAlign as RichImgAlign)
          : parseRichImgAlign(className)
      img.setAttribute('class', richImgClassAttr(widthPct, align))
      img.setAttribute('data-img-width-pct', String(widthPct))
      img.setAttribute('data-img-align', align)
    }
  })
}

/** Rich note/summary body: text formatting + inline images from our storage bucket. */
export function sanitizeRichHtml(html: string, bucket: string): string {
  if (typeof window === 'undefined') return ''
  const root = getNotePurifier().sanitize(html, {
    RETURN_DOM: true,
    ALLOWED_TAGS: RICH_ALLOWED_TAGS,
    ALLOWED_ATTR: RICH_ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  })
  if (!(root instanceof HTMLElement)) return ''
  normalizeImages(root, bucket)
  normalizeRichColorMarks(root)
  return root.innerHTML
}
