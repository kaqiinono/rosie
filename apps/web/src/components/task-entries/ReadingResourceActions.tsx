import type { ReactNode } from 'react'
import { BookOpen, Play, RotateCw, X } from '@rosie/ui'
import { Button, IconButton, Tooltip } from '@rosie/ui/themes'

export type ReadingCardLayout = {
  expanded: boolean
  disabled?: boolean
  expand: () => void
  render: (actions: ReactNode, body: ReactNode) => ReactNode
}

export function ReadOriginalButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return <Button type="button" size="2" variant="soft" aria-haspopup="dialog" disabled={disabled} onClick={onClick}>
    <BookOpen size={16} aria-hidden="true" />查看全文
  </Button>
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
    {onReadFull && <ReadOriginalButton onClick={onReadFull} disabled={disabled} />}
  </>
}
