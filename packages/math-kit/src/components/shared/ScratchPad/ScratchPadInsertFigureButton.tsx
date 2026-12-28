'use client'

import { useRef, useState } from 'react'
import type { Problem } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { useProblemImageUrl } from '@rosie/math-kit/hooks/useProblemImageUrl'
import VerticalDigitPuzzlePanel from '../VerticalDigitPuzzlePanel'
import {
  copyPaperFigure,
  findSvgInHosts,
  loadHtmlImage,
  pickExportDomElement,
  rasterizeDomElement,
  rasterizeSvgElement,
} from './scratch-pad-figure'

type ScratchPadInsertFigureButtonProps = {
  problem: Problem
  onInsertFigure: (src: string, naturalW: number, naturalH: number) => void
  /** 题面图已渲染在页面上时传入，用于 SVG 栅格化 */
  figureHostRef?: React.RefObject<HTMLElement | null>
  /** 答题区自定义组件容器（竖式 grid / figure 包裹层） */
  answerExportRef?: React.RefObject<HTMLElement | null>
  className?: string
  compact?: boolean
  /** 顶栏紧凑样式（草稿浮层标题行） */
  header?: boolean
}

export default function ScratchPadInsertFigureButton({
  problem,
  onInsertFigure,
  figureHostRef,
  answerExportRef,
  className = '',
  compact = false,
  header = false,
}: ScratchPadInsertFigureButtonProps) {
  const [inserting, setInserting] = useState(false)
  const [failed, setFailed] = useState(false)
  const hiddenHostRef = useRef<HTMLDivElement>(null)
  const figureUrl = useProblemImageUrl(problem, 'figure')
  const hasFigure = Boolean(figureUrl || problem.figureNode)
  const hasAnswerExport = Boolean(problem.verticalPuzzle)
  const canInsert = hasFigure || hasAnswerExport

  const handleInsert = async () => {
    if (inserting) return
    setInserting(true)
    setFailed(false)
    try {
      if (figureUrl) {
        const img = await loadHtmlImage(figureUrl)
        onInsertFigure(figureUrl, img.naturalWidth, img.naturalHeight)
        return
      }

      const figure = figureHostRef?.current ?? hiddenHostRef.current
      // A composite figure may have several SVGs, labels or an embedded table.
      // Copy their layout together, before falling back to a single drawing.
      if (figure && problem.figureNode && figure.offsetWidth && figure.offsetHeight) {
        const img = await copyPaperFigure(figure).catch(()=>null)
        if (img) {
          onInsertFigure(img.src,figure.offsetWidth,figure.offsetHeight)
          return
        }
      }
      const hosts = [figure, answerExportRef?.current]

      const svg = findSvgInHosts(hosts)
      if (svg) {
        const raster = await rasterizeSvgElement(svg)
        if (raster) {
          onInsertFigure(raster.src, raster.width, raster.height)
          return
        }
      }

      const domTarget = pickExportDomElement(hosts)
      if (domTarget) {
        const raster = await rasterizeDomElement(domTarget)
        if (raster) {
          onInsertFigure(raster.src, raster.width, raster.height)
          return
        }
      }

      setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setInserting(false)
    }
  }

  if (!canInsert) return null

  const label = inserting ? '复制中' : failed ? '重试复制' : '复制题图'

  const buttonProps = header
    ? ({ size: '1', variant: 'soft' } as const)
    : compact
      ? ({ size: '1', variant: 'outline' } as const)
      : ({ size: '2', variant: 'soft' } as const)
  const layoutClass = header || compact ? 'shrink-0' : 'mt-2.5 w-full'

  return (
    <>
      {!figureUrl && !figureHostRef && !answerExportRef && (
        <div
          className="pointer-events-none fixed top-0 -left-[9999px] w-[420px] opacity-0"
          aria-hidden
          inert
        >
          {problem.figureNode ? <div ref={hiddenHostRef}>{problem.figureNode}</div> :
            problem.verticalPuzzle && <VerticalDigitPuzzlePanel spec={problem.verticalPuzzle} embedded
              disabled exportGridRef={hiddenHostRef} onSubmit={()=>{}}/>}
        </div>
      )}
      <Button
        type="button"
        {...buttonProps}
        radius="full"
        color={failed ? 'ruby' : 'indigo'}
        className={className || layoutClass}
        disabled={inserting}
        onClick={() => void handleInsert()}
      >
        {label}
      </Button>
    </>
  )
}
