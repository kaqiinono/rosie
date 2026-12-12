import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type HanziWriter from 'hanzi-writer'
import type { CharacterJson, StrokeData } from 'hanzi-writer'
import { gridPoint, missedCrossing, type strokePlacement } from '../../utils/strokePlacement'

type Stroke = { x: number; y: number }[]

function inkPoints({ drawnPath }: StrokeData): Stroke {
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(1000, n)))
  return drawnPath.points.map(point => {
    const { x, y } = gridPoint(point)
    return { x: clamp(x), y: clamp(y) }
  })
}

type Options = {
  char: string
  data: CharacterJson
  placement?: ReturnType<typeof strokePlacement>
  enabled: boolean
  outline: boolean
  nextStroke: number
  onCorrect: (index: number, points: Stroke) => void
  onMistake: (points: Stroke, missed?: number) => void
  onError: () => void
}

// Hanzi Writer renders only the moving pen. WritingLayers owns every mark after
// release, including the reference, so the engine never snaps ink into place.
export function useWritingQuiz(options: Options) {
  const { char, enabled, outline } = options
  const model = options.placement?.data ?? options.data
  const callbacks = useRef(options)
  useLayoutEffect(() => { callbacks.current = options }, [options])
  const target = useRef<HTMLDivElement>(null)
  const loaded = useRef<CharacterJson | undefined>(undefined)
  const [writer, setWriter] = useState<HanziWriter>()
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const element = target.current
    if (!element) return
    let cancelled = false
    let engine: HanziWriter | undefined
    const transparent = 'rgba(0,0,0,0)'
    void import('hanzi-writer').then(({ default: Writer }) => {
      if (cancelled) return
      engine = new Writer(element, {
        width: 1000, height: 1000, padding: 50,
        showCharacter: false, showOutline: false,
        strokeColor: transparent, outlineColor: transparent,
        drawingColor: '#1e40af', drawingWidth: 16 * 1024 / 900,
        drawingFadeDuration: 0, strokeFadeDuration: 0,
        showHintAfterMisses: false, highlightOnComplete: false,
        charDataLoader: () => callbacks.current.placement?.data ?? callbacks.current.data,
      })
      // Hanzi Writer maps mouse and touch through the SVG screen CTM. Keep
      // both SVGs in identical coordinates even when the grid is resized.
      const svg = element.querySelector('svg')!
      svg.setAttribute('viewBox', '0 0 1000 1000')
      svg.setAttribute('width', '100%')
      svg.setAttribute('height', '100%')
      setWriter(engine)
    }).catch(() => { if (!cancelled) callbacks.current.onError() })
    return () => {
      cancelled = true
      loaded.current = undefined
      engine?.cancelQuiz()
      element.replaceChildren()
    }
  }, [char])

  useEffect(() => {
    if (!writer || !enabled) return
    let active = true
    const recordStroke = (event: StrokeData, matched: boolean) => {
      if (!active) return
      const current = callbacks.current
      const points = inkPoints(event)
      const missed = missedCrossing(points, current.placement?.crossings ?? [])
      if (matched && missed === undefined) {
        current.onCorrect(event.strokeNum, points)
        return
      }
      current.onMistake(points, missed)
      if (matched) {
        // Hanzi Writer advances unconditionally after its success callback.
        // Reopen this stroke without committing it, even on the final stroke.
        active = false
        setRevision(value => value + 1)
      }
    }

    // Reload the local scoring geometry only when a crossing shifts the target.
    // Keep the same writer and the same pointer coordinates throughout the quiz.
    const begin = async () => {
      if (loaded.current !== model) {
        loaded.current = undefined
        await writer.setCharacter(char)
        if (!active) return
        loaded.current = model
      }
      if (outline) await writer.showOutline({ duration: 0 })
      else await writer.hideOutline({ duration: 0 })
      if (!active) return
      await writer.quiz({
        quizStartStrokeNum: callbacks.current.nextStroke,
        onCorrectStroke: event => recordStroke(event, true),
        onMistake: event => recordStroke(event, false),
      })
    }
    void begin().catch(() => { if (active) callbacks.current.onError() })
    return () => {
      active = false
      writer.cancelQuiz()
    }
  }, [char, enabled, model, outline, revision, writer])

  return {
    target,
    restart: () => setRevision(value => value + 1),
  }
}
