'use client'

import type { ReactNode } from 'react'
import {
  Circle, Eraser, Hand, Highlighter, Lasso, Minus, Pen, Redo2, Square, SquareDashedMousePointer,
  Triangle, TriangleRight, Undo2,
} from 'lucide-react'
import { StickerCard } from '@rosie/ui'
import { Button, IconButton, Popover } from '@rosie/ui/themes'
import type { ScratchPadToolbarProps } from './ScratchPadToolbar'
import {
  SCRATCH_COLORS, SCRATCH_ERASER_WIDTHS, SCRATCH_HIGHLIGHT_COLORS, SCRATCH_HIGHLIGHT_WIDTHS,
  SCRATCH_STROKE_WIDTHS, SCRATCH_TRIANGLE_VARIANTS, type ScratchTool, type ScratchTriangleVariant,
} from './scratch-pad-types'

const SHAPE_ICONS = {
  line: <Minus className="-rotate-45" />,
  rect: <Square />,
  circle: <Circle />,
  triangle: <Triangle />,
}

function Tool({ label, children, active, disabled, onClick, menu, wide }: {
  label: string
  children: ReactNode
  active?: boolean
  disabled?: boolean
  onClick?: () => void
  menu?: ReactNode
  wide?: boolean
}) {
  const trigger = (
    <IconButton
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      color={active ? 'indigo' : 'gray'}
      highContrast={!active}
      variant={active ? 'solid' : 'ghost'}
      radius="large"
      size="2"
      className={wide
        ? 'min-h-11 min-w-20 @2xl:min-h-13 @2xl:min-w-24'
        : 'min-h-11 min-w-11 @2xl:min-h-13 @2xl:min-w-13'}
      style={{ margin: 0, boxSizing: 'border-box' }}
      onClick={onClick}
    >
      {children}
    </IconButton>
  )

  if (!menu) return trigger
  return (
    <Popover.Root>
      <Popover.Trigger>{trigger}</Popover.Trigger>
      <Popover.Content
        size="1"
        side="top"
        align="center"
        sideOffset={16}
        aria-label={label}
        maxWidth="calc(100vw - 24px)"
        style={{ maxHeight: 'var(--radix-popover-content-available-height)' }}
      >
        {menu}
      </Popover.Content>
    </Popover.Root>
  )
}

function widthOptions<W extends number>(values: W[], current: W, onChange: (value: W) => void) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {values.map((width, index) => (
        <Popover.Close key={width}>
          <Button
            type="button"
            color="indigo"
            variant={width === current ? 'solid' : 'soft'}
            className="min-h-11"
            aria-pressed={width === current}
            onClick={() => onChange(width)}
          >
            <span className="rounded-full bg-current" style={{ width: 6 + index * 4, height: 6 + index * 4 }} />
            {['细', '中', '粗'][index]}
          </Button>
        </Popover.Close>
      ))}
    </div>
  )
}

function LineWidths() {
  return (
    <span className="flex w-6 flex-col gap-1">
      <span className="h-0.5 rounded-full bg-current" />
      <span className="h-1 rounded-full bg-current" />
      <span className="h-1.5 rounded-full bg-current" />
    </span>
  )
}

export default function PlanScratchPadToolbar({
  tool, onToolChange, colorId, onColorChange, highlightColorId, onHighlightColorChange,
  strokeWidth, onStrokeWidthChange, highlightWidth, onHighlightWidthChange,
  shapeFillEnabled, onShapeFillChange, triangleVariant, onTriangleVariantChange,
  eraserWidth, onEraserWidthChange, canUndo, onUndo, canRedo, onRedo,
}: ScratchPadToolbarProps) {
  const selecting = tool === 'select-box' || tool === 'select-lasso' || tool === 'pan'
  const drawingShape = tool === 'line' || tool === 'rect' || tool === 'circle' || tool === 'triangle'
  const highlighting = tool === 'highlighter'
  const erasing = tool === 'eraser'
  const palette = highlighting
    ? SCRATCH_HIGHLIGHT_COLORS.map(c => ({ ...c, select: () => onHighlightColorChange(c.id) }))
    : SCRATCH_COLORS.map(c => ({ ...c, select: () => onColorChange(c.id) }))
  const ink = palette.find(c => c.id === (highlighting ? highlightColorId : colorId)) ?? palette[0]
  const swatches = [
    ink,
    ...palette.filter(c => c !== ink && (highlighting || ['slate', 'sky', 'rose'].includes(c.id))),
  ].slice(0, 3)
  const colors = (
    <div className="grid grid-cols-4 justify-items-center gap-1.5">
      {palette.map(c => (
        <Popover.Close key={c.id}>
          <IconButton
            type="button"
            size="4"
            color="indigo"
            variant={c === ink ? 'solid' : 'soft'}
            radius="full"
            aria-label={c.label + '色'}
            title={c.label + '色'}
            aria-pressed={c === ink}
            onClick={c.select}
          >
            <span className="size-8 rounded-full border-2 border-white" style={{ backgroundColor: c.hex }} />
          </IconButton>
        </Popover.Close>
      ))}
    </div>
  )
  const widths = erasing
    ? widthOptions(SCRATCH_ERASER_WIDTHS, eraserWidth, onEraserWidthChange)
    : highlighting
      ? widthOptions(SCRATCH_HIGHLIGHT_WIDTHS, highlightWidth, onHighlightWidthChange)
      : widthOptions(SCRATCH_STROKE_WIDTHS, strokeWidth, onStrokeWidthChange)

  function option(id: ScratchTool, label: string, icon: ReactNode, triangle?: ScratchTriangleVariant) {
    const active = tool === id && (!triangle || triangleVariant === triangle)
    return (
      <Popover.Close key={triangle ?? id}>
        <Button
          type="button"
          size="2"
          className="min-h-11"
          color="indigo"
          variant={active ? 'solid' : 'soft'}
          aria-pressed={active}
          aria-label={triangle ? label + '三角形' : label}
          onClick={() => {
            if (triangle) onTriangleVariantChange(triangle)
            onToolChange(id)
          }}
        >
          {icon}{label}
        </Button>
      </Popover.Close>
    )
  }

  const selection = (
    <div className="grid grid-cols-3 gap-2">
      {option('select-box', '框选', <SquareDashedMousePointer size={18} />)}
      {option('select-lasso', '套索', <Lasso size={18} />)}
      {option('pan', '移动', <Hand size={18} />)}
    </div>
  )
  const shapes = (
    <div className="grid grid-cols-3 gap-2">
      {option('line', '直线', <Minus size={18} className="-rotate-45" />)}
      {option('rect', '矩形', <Square size={18} />)}
      {option('circle', '圆形', <Circle size={18} />)}
      {SCRATCH_TRIANGLE_VARIANTS.map(v => option(
        'triangle',
        v.label,
        v.id === 'right'
          ? <TriangleRight size={18} />
          : <Triangle size={18} className={v.id === 'isosceles' ? 'scale-x-75' : undefined} />,
        v.id,
      ))}
      <Button
        type="button"
        color="indigo"
        variant={shapeFillEnabled ? 'solid' : 'soft'}
        aria-pressed={shapeFillEnabled}
        className="col-span-3 min-h-11"
        onClick={() => onShapeFillChange(!shapeFillEnabled)}
      >
        {shapeFillEnabled ? '已开启图形填充' : '开启图形填充'}
      </Button>
    </div>
  )
  const selectIcon = tool === 'pan'
    ? <Hand /> : tool === 'select-lasso' ? <Lasso /> : <SquareDashedMousePointer size={28} />
  const shapeIcon = drawingShape ? SHAPE_ICONS[tool] : (
    <span className="relative size-8">
      <Square size={22} className="absolute top-0 left-0 fill-sky-400" />
      <Circle size={22} className="absolute right-0 bottom-0 fill-yellow-400" />
    </span>
  )
  const divider = <span className="bg-kid-line h-7 w-0.5 shrink-0" />

  return (
    <div className="@container">
      <StickerCard
        role="group"
        aria-label="草稿纸工具"
        size="none"
        elevation="lg"
        className="pointer-events-auto mx-auto flex w-fit items-center p-1.5 @sm:gap-1 @2xl:gap-2 @2xl:px-4 @4xl:gap-5"
      >
        <Tool label="画笔" active={tool === 'pen'} onClick={() => onToolChange('pen')}>
          <Pen size={26} />
        </Tool>
        <div className="hidden @lg:contents">
          <Tool label="荧光笔" active={highlighting} onClick={() => onToolChange('highlighter')}>
            <Highlighter size={28} className="fill-yellow-300" />
          </Tool>
        </div>
        <Tool label="橡皮" active={erasing} onClick={() => onToolChange('eraser')}>
          <Eraser size={28} className="fill-pink-300" />
        </Tool>
        <div className="hidden @lg:contents">
          <Tool label="选择和移动" active={selecting} menu={selection}>{selectIcon}</Tool>
          <Tool label="图形" active={drawingShape} menu={shapes}>{shapeIcon}</Tool>
          {divider}
          <Tool label="选择颜色" wide disabled={erasing || tool === 'pan'} menu={colors}>
            <span className={erasing || tool === 'pan' ? 'flex gap-2 opacity-40' : 'flex gap-2'}>
              {swatches.map(c => (
                <span key={c.id} className="size-5 rounded-full @2xl:size-6" style={{ backgroundColor: c.hex }} />
              ))}
            </span>
          </Tool>
          <Tool label={erasing ? '橡皮大小' : '笔画粗细'} disabled={tool === 'pan'} menu={widths}>
            <LineWidths />
          </Tool>
          {divider}
        </div>
        <div className="contents @lg:hidden">
          <Tool label="荧光笔、选择和图形" active={highlighting || selecting || drawingShape} menu={
            <div className="flex flex-col gap-2">
              {option('highlighter', '荧光笔', <Highlighter size={18} />)}
              {selection}
              {shapes}
            </div>
          }>
            {highlighting ? <Highlighter /> : selecting ? selectIcon : shapeIcon}
          </Tool>
          <Tool label={erasing ? '橡皮大小' : '颜色和粗细'} disabled={tool === 'pan'} menu={
            <div className="flex flex-col gap-2">
              {!erasing && colors}
              {widths}
            </div>
          }>
            {erasing ? <LineWidths /> : <span className="size-6 rounded-full" style={{ backgroundColor: ink.hex }} />}
          </Tool>
        </div>
        <Tool label="撤销" disabled={!canUndo} onClick={onUndo}><Undo2 size={26} /></Tool>
        <Tool label="重做" disabled={!canRedo || !onRedo} onClick={onRedo}><Redo2 size={26} /></Tool>
      </StickerCard>
    </div>
  )
}
