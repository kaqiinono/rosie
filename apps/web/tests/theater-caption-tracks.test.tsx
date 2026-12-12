import { fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TheaterCaptionTracks, {
  buildCaptionVtt,
  captionOptions,
} from '../src/components/theater/TheaterCaptionTracks'

afterEach(() => { vi.unstubAllGlobals() })

describe('电影剧场字幕', () => {
  it('按语言显示选项，始终可以关闭字幕', () => {
    expect(captionOptions([])).toEqual(['off'])
    expect(captionOptions(['zh'])).toEqual(['zh', 'off'])
    expect(captionOptions(['zh', 'en'])).toEqual(['both', 'en', 'zh', 'off'])
  })

  it('双语轨保留单语台词、时间和转义文本，缺少内容的轨道不输出', () => {
    const cue = { id: 'a', startMs: 1100, endMs: 2500, en: 'A & B\n\n<C>', zh: '你好' }
    const zh = { id: 'b', startMs: 3200, endMs: 3600, zh: '再见' }
    const captions = buildCaptionVtt([cue, zh], true)
    const first = 'WEBVTT\n\n00:00:01.100 --> 00:00:02.500\nA &amp; B\n&lt;C&gt;'
    expect(captions.en).toBe(first)
    expect(captions.both).toBe(first + '\n你好\n\n00:00:03.200 --> 00:00:03.600\n再见')
    expect(buildCaptionVtt([zh], false)).toEqual({ zh: 'WEBVTT\n\n00:00:03.200 --> 00:00:03.600\n再见' })
  })

  it('切换显示语言时保留轨道，修改字幕和卸载时释放原地址', () => {
    let id = 0
    const createObjectURL = vi.fn(() => 'blob:caption-' + ++id)
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
    const onLoad = vi.fn()
    const tracks = (caption: 'en' | 'off', en: string) => (
      <video>
        <TheaterCaptionTracks captions={{ en }} caption={caption} onLoad={onLoad} />
      </video>
    )
    const { container, rerender, unmount } = render(tracks('en', 'first'))
    const track = container.querySelector('track')!
    expect(track.parentElement?.tagName).toBe('VIDEO')
    expect(track.getAttribute('label')).toBe('英文')
    expect(track.hasAttribute('default')).toBe(true)
    fireEvent.load(track)
    expect(onLoad).toHaveBeenCalledOnce()
    rerender(tracks('off', 'first'))
    expect(track.hasAttribute('default')).toBe(false)
    expect(createObjectURL).toHaveBeenCalledOnce()
    rerender(tracks('off', 'second'))
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:caption-1')
    unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:caption-2')
  })
})
