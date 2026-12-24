import type { PetId, Stage } from './growth'
export function asset(id: PetId, stage: Stage) {
  const dir = '/pets/spirits/v1/' + id
  const prefix = dir + '/0' + stage
  return {
    loop: prefix + '-loop.webp',
    still: prefix + '-still.webp',
    video: prefix + '.mp4',
    poster: prefix + '-poster.webp',
    art: prefix + '-art.webp',
    thumb: prefix + '-thumb.webp',
    story: dir + '/story.webp',
  }
}
