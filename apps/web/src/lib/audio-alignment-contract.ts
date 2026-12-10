import type { AudioMarks } from '@rosie/english/utils/reading-audio-types'
export type { AudioMark, AudioMarks } from '@rosie/english/utils/reading-audio-types'

export type AlignmentChoice = { key: string; label: string; module: string; moduleLabel: string }
export type AlignmentTrack = { slot: string; label: string }
export type AlignmentTarget = { id: string; text: string; group: string; candidateMs?: number }

export type AlignmentDocument = {
  targets: AlignmentTarget[]
  marks: AudioMarks
  signature: string
  audioUrl: string
  sourceChanged: boolean
  canSkip: boolean
}

export function alignmentWorkbenchUrl(key = '') {
  return '/admin/tools/audio-alignment' + (key ? '?' + new URLSearchParams({ key }) : '')
}
