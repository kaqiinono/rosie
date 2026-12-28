'use client'

import { useCallback, useEffect, useImperativeHandle, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Problem } from '@rosie/core'
import type { ScratchSessionMode } from '@rosie/math-kit/hooks/math-scratch-types'
import ScratchPadQuestionFloat from './ScratchPadQuestionFloat'
import PlanScratchWorkspace from './PlanScratchWorkspace'
import ScratchPadSelectionActions from './ScratchPadSelectionActions'
import ScratchPadInsertFigureButton from './ScratchPadInsertFigureButton'
import ScratchPadToolbar from './ScratchPadToolbar'
import ScratchPadEdgeNav from './ScratchPadEdgeNav'
import type { ScratchObject } from './scratch-pad-types'
import { useScratchPad } from './useScratchPad'
import './scratch-pad.css'
import { Button, Theme } from '@rosie/ui/themes'

type EdgeNavConfig = {
  hasPrev: boolean
  hasNext: boolean
  positionLabel: string
  onPrev: () => void
  onNext: () => void
}

type ScratchPadOverlayProps = {
  /** A caller-owned panel uses the paper and tools without creating a practice attempt. */
  problem: Problem | { id: string; title: string; scratchContent: React.ReactNode }
  initialObjects?: ScratchObject[]
  showCanvas?: boolean
  questionExpandedDefault?: boolean
  mode?: ScratchSessionMode
  section?: string
  attemptRefreshKey?: number
  answerDraft?: unknown
  mistakeHint?: string
  embedded?: boolean
  planPractice?: boolean
  closeRef?: React.RefObject<(() => void) | null>
  onDontKnow?: (objects: ScratchObject[]) => Promise<void>
  closeLabel?: string
  onObjectsChange?: (objects: ScratchObject[]) => void
  onAnswerDraftChange?: (snapshot: unknown) => void
  onSubmitResult?: (
    correct: boolean,
    snapshot: unknown,
    objects: ScratchObject[],
  ) => void | Promise<void>
  onClose: (objects?: ScratchObject[]) => void
  edgeNav?: EdgeNavConfig
  readOnly?: boolean
}

export default function ScratchPadOverlay({
  problem,
  initialObjects,
  showCanvas = true,
  questionExpandedDefault = true,
  mode = 'practice',
  section = '',
  attemptRefreshKey = 0,
  answerDraft,
  mistakeHint,
  embedded = false,
  planPractice = false,
  closeRef,
  onDontKnow,
  closeLabel = '完成',
  onClose,
  onObjectsChange,
  onAnswerDraftChange,
  onSubmitResult,
  edgeNav,
  readOnly = mode === 'readonly',
}: ScratchPadOverlayProps) {
  const planWorkspace = 'scratchContent' in problem || (planPractice && embedded && showCanvas && !readOnly && mode === 'practice')
  const {
    canvasRef,
    containerRef,
    tool,
    setTool,
    colorId,
    pickColor,
    highlightColorId,
    pickHighlightColor,
    strokeWidth,
    setStrokeWidth,
    highlightWidth,
    setHighlightWidth,
    shapeFillEnabled,
    setShapeFillEnabled,
    triangleVariant,
    setTriangleVariant,
    eraserWidth,
    setEraserWidth,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleLostPointerCapture,
    handlePointerLeave,
    canUndo,
    undo,
    canRedo,
    redo,
    hasSelection,
    selectionCount,
    selectionBoundsRect,
    surfaceSize,
    deleteSelected,
    clearSelection,
    duplicateSelected,
    clearAll,
    insertImage,
    getObjects,
  } = useScratchPad(problem.id, {
    initialObjects,
    onObjectsChange,
    scrollableSurface: showCanvas,
    paperBackground: planWorkspace,
  })
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  useEffect(() => {
    if (!showCanvas) return
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      setContainerSize({ width: rect.width, height: rect.height })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [containerRef, showCanvas])

  useEffect(() => {
    if (readOnly) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!showCanvas || e.defaultPrevented) return
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest('input, textarea, select, [data-scratch-question], [data-number-pad]'))
      ) return
      if (planWorkspace && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
        e.preventDefault()
        duplicateSelected()
        return
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        deleteSelected()
        return
      }
      if (e.key === 'Escape') {
        clearSelection()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleteSelected, clearSelection, duplicateSelected, readOnly, showCanvas, planWorkspace, redo, undo])

  const handleClose = useCallback(() => {
    onClose(getObjects())
  }, [getObjects, onClose])
  useImperativeHandle(closeRef, () => handleClose, [handleClose])

  const handleAnswerSubmit = useCallback(
    (correct: boolean, snapshot: unknown) => {
      if (!onSubmitResult) return
      return onSubmitResult(correct, snapshot, getObjects())
    },
    [getObjects, onSubmitResult],
  )

  const answerMode = mode === 'quiz' ? 'quiz' : 'practice'
  const showAnswerPanel = mode === 'practice'
  const canvasW = surfaceSize.width > 0 ? surfaceSize.width : '100%'
  const canvasH = surfaceSize.height > 0 ? surfaceSize.height : '100%'
  const selectionW = surfaceSize.width > 0 ? surfaceSize.width : containerSize.width
  const selectionH = surfaceSize.height > 0 ? surfaceSize.height : containerSize.height

  const surface = showCanvas && (
    <div
      ref={containerRef}
      className={`scratch-pad-draw-surface absolute inset-0 overflow-auto overscroll-contain select-none${tool !== 'pan' ? 'touch-none' : ''}`}
    >
      <div
        className="scratch-pad-draw-surface relative select-none"
        style={{
          width: canvasW,
          height: canvasH,
          minWidth: '100%',
          minHeight: '100%',
        }}
      >
        <canvas
          ref={canvasRef}
          className={`block touch-none select-none${readOnly ? 'pointer-events-none' : ''}${tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : ''}`}
          onPointerDown={readOnly ? undefined : handlePointerDown}
          onPointerMove={readOnly ? undefined : handlePointerMove}
          onPointerUp={readOnly ? undefined : handlePointerUp}
          onPointerCancel={readOnly ? undefined : handlePointerUp}
          onLostPointerCapture={readOnly ? undefined : handleLostPointerCapture}
          onPointerLeave={readOnly ? undefined : handlePointerLeave}
        />
        {!readOnly && hasSelection && selectionBoundsRect && selectionW > 0 && (
          <ScratchPadSelectionActions
            bounds={selectionBoundsRect}
            count={selectionCount}
            containerWidth={selectionW}
            containerHeight={selectionH}
            activeColorId={colorId}
            onRecolor={(_hex, id) => pickColor(id)}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            onClearSelection={clearSelection}
          />
        )}
      </div>
    </div>
  )

  const toolbar = (
    <ScratchPadToolbar
      tool={tool}
      onToolChange={setTool}
      colorId={colorId}
      onColorChange={pickColor}
      highlightColorId={highlightColorId}
      onHighlightColorChange={pickHighlightColor}
      strokeWidth={strokeWidth}
      onStrokeWidthChange={setStrokeWidth}
      highlightWidth={highlightWidth}
      onHighlightWidthChange={setHighlightWidth}
      shapeFillEnabled={shapeFillEnabled}
      onShapeFillChange={setShapeFillEnabled}
      triangleVariant={triangleVariant}
      onTriangleVariantChange={setTriangleVariant}
      eraserWidth={eraserWidth}
      onEraserWidthChange={setEraserWidth}
      canUndo={canUndo}
      onUndo={undo}
      planPractice={planWorkspace}
      canRedo={canRedo}
      onRedo={redo}
      hasSelection={hasSelection}
      onClear={clearAll}
      onClose={handleClose}
      closeLabel={closeLabel}
    />
  )

  const question = 'scratchContent' in problem ? problem.scratchContent : !readOnly && showCanvas && (
    <ScratchPadQuestionFloat
      problem={problem}
      planPractice={planWorkspace}
      onDontKnow={onDontKnow ? () => onDontKnow(getObjects()) : undefined}
      onOpenDetails={handleClose}
      onInsertFigure={insertImage}
      expandedDefault={questionExpandedDefault}
      mistakeHint={mistakeHint}
      section={section}
      attemptRefreshKey={attemptRefreshKey}
      showAnswerPanel={showAnswerPanel}
      answerMode={answerMode}
      initialAnswer={answerDraft}
      onAnswerDraftChange={onAnswerDraftChange}
      onSubmitResult={handleAnswerSubmit}
    />
  )

  if (planWorkspace) {
    return (
      <PlanScratchWorkspace
        title={problem.title}
        collapsedAction={!('scratchContent' in problem) && !readOnly &&
          <ScratchPadInsertFigureButton key={problem.id} problem={problem} onInsertFigure={insertImage} header/>}
        surface={surface}
        toolbar={toolbar}
        onClear={clearAll}
      >
        {question}
      </PlanScratchWorkspace>
    )
  }

  const shell = (
    <div
      className={
        embedded
          ? 'absolute inset-0 z-0 flex flex-col bg-[#fafafa]'
          : 'fixed inset-0 z-[100] flex flex-col bg-[#fafafa]'
      }
    >
      <div
        className={`relative min-h-0 flex-1 ${showCanvas ? '' : 'flex items-start justify-center pt-4'}`}
      >
        {surface}

        {!showCanvas && (
          <div className="flex h-full w-full max-w-md flex-col gap-3 px-4">
            {readOnly && (
              <div className="text-center text-[13px] text-slate-500">本题错时未使用草稿纸</div>
            )}
            <ScratchPadQuestionFloat
              problem={problem}
              expandedDefault={questionExpandedDefault}
              mistakeHint={mistakeHint}
              section={section}
              attemptRefreshKey={attemptRefreshKey}
              showAnswerPanel={!readOnly}
              answerMode={answerMode}
              initialAnswer={answerDraft}
              onAnswerDraftChange={onAnswerDraftChange}
              onSubmitResult={handleAnswerSubmit}
            />
          </div>
        )}

        {question}

        {showCanvas && readOnly && (
          <ScratchPadQuestionFloat
            problem={problem}
            expandedDefault
            section={section}
            attemptRefreshKey={attemptRefreshKey}
            showAnswerPanel={false}
          />
        )}
      </div>

      {edgeNav && (
        <div className="pointer-events-none absolute inset-0 z-40">
          <ScratchPadEdgeNav {...edgeNav} />
        </div>
      )}

      {readOnly ? (
        <div
          className="border-kid-line shrink-0 border-t bg-white px-4 py-3"
          style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-semibold text-slate-500">草稿只读，不可修改</span>
            <Button type="button" onClick={handleClose} variant="solid" color="indigo" size="1">
              关闭
            </Button>
          </div>
        </div>
      ) : showCanvas ? (
        toolbar
      ) : (
        <div
          className="border-kid-line shrink-0 border-t bg-white px-4 py-3"
          style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}
        >
          <Button
            type="button"
            onClick={handleClose}
            variant="solid"
            color="indigo"
            size="2"
            className="w-full"
          >
            {closeLabel}
          </Button>
        </div>
      )}
    </div>
  )

  if (embedded) return shell
  return createPortal(<Theme asChild hasBackground={false}>{shell}</Theme>, document.body)
}
