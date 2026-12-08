import type { ReactNode } from 'react'
import { BookOpen, Play, RotateCw, X } from '@rosie/ui'
import { IconButton, Tooltip } from '@rosie/ui/themes'

export type ReadingCardLayout = {
  expanded: boolean
  disabled?: boolean
  expand: () => void
  render: (actions: ReactNode, body: ReactNode) => ReactNode
}

export default function ReadingResourceActions({ onPlay, onReadFull, active, replay, disabled }: {
  onPlay?: () => void
  onReadFull?: () => void
  active: boolean
  replay?: boolean
  disabled?: boolean
}) {
  const label = active ? replay ? '重播音频' : '关闭朗读' : '播放音频'
  const PlaybackIcon = active ? replay ? RotateCw : X : Play
  return <>
    {onPlay && <Tooltip content={label}>
      <IconButton type="button" variant={active ? 'soft' : 'ghost'} color="orange" aria-label={label}
        disabled={disabled} onClick={onPlay}><PlaybackIcon size={18} aria-hidden="true" /></IconButton>
    </Tooltip>}
    {onReadFull && <Tooltip content="查看全文">
      <IconButton type="button" variant="ghost" color="gray" aria-label="查看全文" aria-haspopup="dialog"
        disabled={disabled} onClick={onReadFull}><BookOpen size={18} aria-hidden="true" /></IconButton>
    </Tooltip>}
  </>
}
