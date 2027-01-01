import { projectMediaUrl } from '@rosie/core/project-media-url'

export const WORD_IMAGES_BUCKET = 'word-images'

export function slugWord(word: string): string {
  const core = word.replace(/\([^)]*\)/g, ' ').replace(/[\/]+/g, ' ')
  return core
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'word'
}

export function wordImageStoragePath(
  stage: string,
  unit: string,
  lesson: string,
  word: string,
): string {
  const u = unit.replace(/\s+/g, '_')
  const l = lesson.replace(/\s+/g, '_')
  return `${stage}/${u}/${l}/${slugWord(word)}.jpg`
}

export function getWordImagePublicUrl(imagePath: string): string {
  return projectMediaUrl(WORD_IMAGES_BUCKET, imagePath)
}
