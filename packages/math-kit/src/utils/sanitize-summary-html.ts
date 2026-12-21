import { MATH_IMAGES_BUCKET } from '../constants'
import { isNoteBodyEmpty } from './sanitize-note-html'
import { DEFAULT_RICH_IMG_WIDTH_PCT, RICH_CONTENT_IMG_TW, richImgClassAttr } from '../components/shared/rich-text-image'
import { isAllowedRichImageSrc as allowedImage, sanitizeRichHtml as sanitize } from '@rosie/ui/rich-text'

export { RICH_INLINE_IMG_CLASS, RICH_CONTENT_IMG_TW } from '../components/shared/rich-text-image'

export function isAllowedRichImageSrc(src: string) {
  return allowedImage(src, MATH_IMAGES_BUCKET)
}

export function sanitizeRichHtml(html: string) {
  return sanitize(html, MATH_IMAGES_BUCKET)
}

/** @deprecated Use sanitizeRichHtml */
export const sanitizeSummaryHtml = sanitizeRichHtml

/** True when body has no visible text and no images. */
export function isRichBodyEmpty(html: string): boolean {
  const clean = sanitizeRichHtml(html)
  if (/<img\b/i.test(clean)) return false
  return isNoteBodyEmpty(clean)
}

/** @deprecated Use isRichBodyEmpty */
export const isSummaryBodyEmpty = isRichBodyEmpty

/** @deprecated Use isAllowedRichImageSrc */
export const isAllowedSummaryImageSrc = isAllowedRichImageSrc

/** Single inline image paragraph for note/summary bodies (PDF slice or editor upload). */
export function richInlineImageHtml(url: string): string {
  return `<p><img src="${url}" alt="" class="${richImgClassAttr(DEFAULT_RICH_IMG_WIDTH_PCT)}" /></p>`
}

/** Append an inline image to existing rich HTML (creates new paragraph). */
export function appendRichInlineImage(html: string, url: string): string {
  const img = richInlineImageHtml(url)
  if (isRichBodyEmpty(html)) return img
  return `${html}${img}`
}

export const RICH_CONTENT_IMG_TW_COMPACT = RICH_CONTENT_IMG_TW
