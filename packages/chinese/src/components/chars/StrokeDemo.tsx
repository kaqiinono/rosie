'use client'

import { useCallback, useEffect, useState } from 'react'
import type { CharacterJson } from 'hanzi-writer'
import { Pause, Play, RotateCw } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { strokeNames } from '../../utils/strokeName'
import { glyphTransform } from '../../utils/strokePlacement'
import MovingStroke from './MovingStroke'
import { WritingGrid } from './WritingLayers'

type DemoProps = {
  char: string
  data: CharacterJson
  size: number
  edgeToEdge: boolean
  startIndex: number
  target?: number
  onFinish?: () => void
}

export default function StrokeDemo(props: DemoProps) {
  return <DemoPlayer key={props.char} {...props} />
}

function DemoPlayer({ char, data, size, edgeToEdge, startIndex, target, onFinish }: DemoProps) {
  const { strokes, medians } = data
  const last = strokes.length - 1
  const [slow, setSlow] = useState(false)
  const [player, setPlayer] = useState(() => {
    const paused = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const ended = target !== undefined && paused
    return { index: ended ? last : startIndex, single: false, ended, run: 0, paused }
  })
  const { index, ended, paused, run } = player
  const displayed = ended && target !== undefined ? target : index
  const name = strokeNames(char, data)[displayed]
  useEffect(() => {
    if (ended) onFinish?.()
  }, [ended, onFinish])

  const advance = useCallback(() => {
    setPlayer(p => p.single || p.index === last
      ? { ...p, ended: true }
      : { ...p, index: p.index + 1 })
  }, [last])

  function play(from: number, single: boolean) {
    setPlayer(p => ({ index: from, single, ended: false, paused: false, run: p.run + 1 }))
  }

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <WritingGrid width={edgeToEdge ? '100%' : size + 24}>
        <svg role="img" aria-label={`${char}的笔顺，第${displayed + 1}笔`} viewBox="0 0 1000 1000"
          className="absolute inset-0 size-full">
          <g transform={glyphTransform}>
            {strokes.map((d, i) => i > index && <path key={i} d={d} fill="var(--gray-5)" />)}
            {strokes.slice(0, index).map((d, i) =>
              <path key={i} d={d} fill="currentColor" className={i === target ? 'text-orange-600' : 'text-orange-900'} />)}
            <path d={strokes[index]} fill="currentColor" className={!ended ? 'text-orange-200'
              : target === undefined || index === target ? 'text-orange-600' : 'text-orange-900'} />
            {!ended && <MovingStroke key={`${run}-${index}`} path={strokes[index]} median={medians[index]}
              drawWithinMs={target === undefined ? undefined : (index === target ? 850 : 310) * (slow ? 2 : 1)}
              paused={paused} slow={slow} onEnd={advance} />}
          </g>
        </svg>
      </WritingGrid>
      <p className="text-sm font-bold tabular-nums text-orange-800">
        第 {displayed + 1} 笔{name && <strong> · {name}</strong>} / 共 {strokes.length} 笔
        {target === displayed && ' · 这一笔'}
      </p>
      <div role="group" aria-label="播放笔顺" className="flex flex-wrap justify-center gap-1.5">
        <Button type="button" size="3" color="orange" disabled={ended && index === last}
          onClick={() => ended ? play(index + 1, false) : setPlayer(p => ({ ...p, paused: !p.paused }))}>
          {paused || ended ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
          {paused || ended ? '继续' : '暂停'}
        </Button>
        <Button type="button" size="3" color="orange" variant={slow ? 'solid' : 'soft'}
          aria-pressed={slow} onClick={() => setSlow(value => !value)}>慢速</Button>
        <Button type="button" size="3" color="orange" variant="soft" onClick={() => play(0, false)}>
          <RotateCw size={16} aria-hidden />重播全字
        </Button>
      </div>
      {target === undefined && <div role="group" aria-label="逐笔演示" className="flex flex-wrap justify-center gap-1.5">
        <Button type="button" size="3" color="orange" variant="soft" disabled={index === 0}
          onClick={() => play(index - 1, true)}>上一笔</Button>
        <Button type="button" size="3" color="orange" variant="soft"
          onClick={() => play(index, true)}>看第 {index + 1} 笔</Button>
        <Button type="button" size="3" color="orange" variant="soft" disabled={index === last}
          onClick={() => play(index + 1, true)}>下一笔</Button>
      </div>}
    </div>
  )
}
