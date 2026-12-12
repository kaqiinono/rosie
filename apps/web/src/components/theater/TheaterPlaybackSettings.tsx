'use client'

import { ChevronDown, Ellipsis } from '@rosie/ui'
import { Button, DropdownMenu } from '@rosie/ui/themes'
import type { TheaterLanguage } from '@/lib/theater/types'
import { captionLabels, captionOptions, type CaptionMode } from './TheaterCaptionTracks'
import styles from './TheaterPlayer.module.css'

const audioModes = [
  { value: 'auto', label: '自动（内置优先）' },
  { value: 'internal', label: '内置音轨' },
  { value: 'external', label: '外部音轨' },
] as const
export type AudioMode = (typeof audioModes)[number]['value']
const playbackRates = ['0.5', '0.75', '0.8', '1', '1.25', '1.5', '2']

type Props = {
  languages: readonly TheaterLanguage[]
  caption: CaptionMode
  onCaptionChange: (value: CaptionMode) => void
  rate: string
  onRateChange: (value: string) => void
  hasExternalAudio: boolean
  audioMode: AudioMode
  onAudioModeChange: (value: AudioMode) => void
  externalMuted: boolean | null
  onToggleExternalMute: () => void
}

export default function TheaterPlaybackSettings({
  languages, caption, onCaptionChange, rate, onRateChange,
  hasExternalAudio, audioMode, onAudioModeChange, externalMuted, onToggleExternalMute,
}: Props) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <Button
          type="button"
          size="2"
          variant="soft"
          color="gray"
          data-soft-outline="none"
          aria-label="播放设置"
          title="播放设置"
        >
          <span className={styles.wide}>设置</span>
          <Ellipsis size={19} className={styles.narrow} aria-hidden="true" />
          <ChevronDown size={16} className={styles.wide} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content size="1" align="end">
        <DropdownMenu.Sub>
          <DropdownMenu.SubTrigger>
            画面字幕 · {captionLabels[caption]}
          </DropdownMenu.SubTrigger>
          <DropdownMenu.SubContent>
            <DropdownMenu.RadioGroup
              value={caption}
              onValueChange={(value) => onCaptionChange(value as CaptionMode)}
            >
              {captionOptions(languages).map((value) => (
                <DropdownMenu.RadioItem key={value} value={value}>
                  {captionLabels[value]}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>
        <DropdownMenu.Sub>
          <DropdownMenu.SubTrigger>倍速 · {rate} 倍</DropdownMenu.SubTrigger>
          <DropdownMenu.SubContent>
            <DropdownMenu.RadioGroup value={rate} onValueChange={onRateChange}>
              {playbackRates.map((value) => (
                <DropdownMenu.RadioItem key={value} value={value}>
                  {value} 倍
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>
        {hasExternalAudio && (
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger>音轨</DropdownMenu.SubTrigger>
            <DropdownMenu.SubContent>
              <DropdownMenu.RadioGroup
                value={audioMode}
                onValueChange={(value) => onAudioModeChange(value as AudioMode)}
              >
                {audioModes.map((mode) => (
                  <DropdownMenu.RadioItem key={mode.value} value={mode.value}>
                    {mode.label}
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.SubContent>
          </DropdownMenu.Sub>
        )}
        {externalMuted !== null && (
          <DropdownMenu.Item onSelect={onToggleExternalMute}>
            {externalMuted ? '取消外部音轨静音' : '静音外部音轨'}
          </DropdownMenu.Item>
        )}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  )
}
