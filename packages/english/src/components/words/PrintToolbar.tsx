import { isAdminUser } from '@rosie/core'
import { Check, Eraser, Eye, EyeOff, Pencil, RotateCw, Undo2 } from '@rosie/ui'
import { Button, SegmentedControl } from '@rosie/ui/themes'
import { useWordsContext } from '../../WordsContext'
import type { usePrintHighlights } from '../../hooks/usePrintHighlights'
import { inks, sizes, styles, type Ink } from '../../utils/print-highlights'
import { markStyle } from './PrintDefinition'

const colors = Object.keys(inks) as Ink[]

export function PrintToolbar({ tools, count, actual, setCount, shuffle }: {
  tools: ReturnType<typeof usePrintHighlights>
  count: number
  actual: number
  setCount: (n: number) => void
  shuffle: () => void
}) {
  const { user } = useWordsContext()
  const { settings, brush, editing, saving, visible, illustrations } = tools
  const erasing = brush.fill === 'none' && brush.style === 'none'

  function colorChoice(color: Ink | 'none', layer: 'fill' | 'lineColor') {
    const active = brush[layer] === color
    const label = layer === 'fill' ? '底色' : '线色'
    const name = color === 'none' ? '无' : inks[color].label
    return (
      <Button key={color} size="1" type="button" aria-label={label + name} aria-pressed={active}
        color={color === 'none' ? 'gray' : color === 'gold' ? 'amber' : color}
        variant={active ? 'solid' : 'soft'}
        onClick={() => {
          if (layer === 'fill') tools.setBrush({ ...brush, fill: color })
          else if (color !== 'none') tools.setBrush({ ...brush, lineColor: color })
        }}>
        <span className="inline-flex items-center gap-1">
          {active && <Check size={13} strokeWidth={3} aria-hidden />}{name}
        </span>
      </Button>
    )
  }

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-3 px-3 pb-3 text-sm sm:px-4">
      <div className="border-kid-line flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        {tools.hasDefinitions && (
          <div className={`${editing ? 'hidden sm:flex' : 'flex'} items-center gap-2`}>
            <span className="font-bold">字号</span>
            <SegmentedControl.Root size="1" value={settings.size} aria-label="释义字号"
              onValueChange={value => tools.setSize(value as keyof typeof sizes)}>
              {Object.keys(sizes).map(size => (
                <SegmentedControl.Item key={size} value={size}>{size}</SegmentedControl.Item>
              ))}
            </SegmentedControl.Root>
          </div>
        )}
        <div className={`${editing ? 'hidden sm:flex' : 'flex'} items-center gap-2`}>
          <Button size="1" variant="soft" color="gray" aria-label="减少份数" disabled={count <= 1}
            onClick={() => setCount(count - 1)}>−</Button>
          <span className="min-w-9 text-center font-bold tabular-nums" aria-live="polite">{count} 份</span>
          <Button size="1" variant="soft" color="gray" aria-label="增加份数" disabled={count >= 10 || actual < count}
            onClick={() => setCount(count + 1)}>＋</Button>
          <Button size="1" variant="soft" color="indigo" onClick={shuffle}><RotateCw size={14} />重新打乱</Button>
        </div>
        {tools.hasDefinitions && (
          <div className="flex items-center gap-2">
            {editing && <span className="text-xs text-stone-600 sm:hidden">点词或拖选短语，再点一次取消</span>}
            {!editing && (
              <Button size="1" color="indigo" variant={illustrations.adding ? 'solid' : 'soft'}
                aria-pressed={illustrations.adding} onClick={() => illustrations.setAdding(!illustrations.adding)}>
                {illustrations.adding ? '完成配图' : '配图'}
              </Button>
            )}
            {!editing && !illustrations.adding && (
              <Button size="1" variant="soft" color="gray" onClick={() => tools.setVisible(!visible)}>
                {visible ? <EyeOff size={14} /> : <Eye size={14} />}{visible ? '隐藏高亮' : '显示高亮'}
              </Button>
            )}
            <Button size="1" color="indigo" variant={editing ? 'solid' : 'soft'}
              aria-pressed={editing} onClick={() => {
                illustrations.setAdding(false)
                tools.setVisible(true)
                tools.setEditing(!editing)
              }}>{editing ? <Check size={15} /> : <Pencil size={14} />}{editing ? '完成标记' : '编辑高亮'}</Button>
          </div>
        )}
      </div>
      {(illustrations.adding || illustrations.message) && (
        <p role="status" className="text-sm text-stone-600">
          {illustrations.message || '复制图片，点释义下的粘贴框，按 ⌘V / Ctrl+V 或长按粘贴。图片仅用于本次打印和导出。'}
        </p>
      )}
      {actual < count && <p role="status">按当前词汇分组只有 {actual} 种不同题序，将输出 {actual} 份。</p>}
      {editing && (
        <div className="bg-kid-paper flex flex-col gap-3 rounded-2xl px-1 py-2 sm:px-3 sm:py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div role="group" aria-label="底色" className="flex items-center gap-1.5">
              <span className="mr-1 font-bold">底色</span>
              {colorChoice('none', 'fill')}
              {colors.map(color => colorChoice(color, 'fill'))}
            </div>
            <div role="group" aria-label="线条" className="flex items-center gap-1.5">
              <span className="mr-1 font-bold">线条</span>
              {(Object.keys(styles) as (keyof typeof styles)[]).map(style => {
                const active = brush.style === style
                return (
                  <Button key={style} size="1" color={active ? 'indigo' : 'gray'}
                    variant={active ? 'solid' : 'soft'} aria-pressed={active}
                    onClick={() => tools.setBrush({ ...brush, style })}>
                    <span className="inline-flex items-center gap-1">
                      {active && <Check size={13} strokeWidth={3} aria-hidden />}
                      <span style={style === 'none' ? undefined : {
                        textDecorationLine: 'underline', textDecorationStyle: style, textUnderlineOffset: '3px',
                      }}>{styles[style]}</span>
                    </span>
                  </Button>
                )
              })}
            </div>
            {brush.style !== 'none' && (
              <div role="group" aria-label="线色" className="flex items-center gap-1.5">
                <span className="mr-1 font-bold">线色</span>
                {colors.map(color => colorChoice(color, 'lineColor'))}
              </div>
            )}
          </div>
          <div className="border-kid-line flex flex-wrap items-center gap-2 border-t pt-2">
            <span className="inline-flex min-w-24 items-center gap-1 text-sm" aria-live="polite">
              {erasing ? <><Eraser size={15} />擦除标记</> : <>预览 <span className="text-base" style={markStyle(brush)}>watch</span></>}
            </span>
            <span className="mr-auto hidden text-xs text-stone-600 md:inline">
              {erasing ? '点词或拖选短语即可擦除' : '点词或拖选短语，再点一次取消'}
            </span>
            <Button size="1" variant="soft" color="gray" disabled={saving || !tools.canUndo} onClick={tools.undo}>
              <Undo2 size={14} />撤销
            </Button>
            <Button size="1" variant="soft" color="red" disabled={saving || !tools.hasMarks}
              onClick={tools.clear}>清除全部</Button>
            {isAdminUser(user) && (
              <Button size="1" variant="soft" color="indigo" loading={saving} disabled={saving || !tools.canSave}
                onClick={tools.save}>保存到词库</Button>
            )}
          </div>
          {tools.message && <p role="status" className="text-xs text-stone-600">{tools.message}</p>}
        </div>
      )}
    </div>
  )
}
