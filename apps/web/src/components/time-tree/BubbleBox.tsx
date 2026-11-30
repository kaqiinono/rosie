import { AppDialog } from '@rosie/ui'
import { Flex, IconButton, Text } from '@rosie/ui/themes'
import { bubbleSubject } from '@/components/tree-demo/garden/model'
import type { WorkStep } from '@/lib/time-tree/types'
import TaskCardList, { type TaskCardListProps } from './TaskCardList'

export function BubbleBox({ visible, stored, onOpen }: {
  visible: WorkStep[]
  stored: WorkStep[]
  onOpen: () => void
}) {
  const count = stored.length
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * 1.3)))
  const rows = Math.max(1, Math.ceil(count / columns))
  const cellWidth = 96 / columns
  const cellHeight = 46 / rows
  const radius = Math.min(5.5, cellWidth * 0.32, cellHeight * 0.32)
  const badgeWidth = Math.max(26, String(count).length * 9 + 10)

  return (
    <IconButton type="button" variant="ghost" color="teal" className="tg-box-button tg-fishbowl-button"
      data-tree-obstacle={count ? '' : undefined} data-empty={!count}
      disabled={!count} aria-hidden={!count} aria-haspopup="dialog"
      aria-label={`打开泡泡箱，收着 ${count} 颗任务泡泡`} onClick={onOpen}>
      <svg width="100%" height="100%" viewBox="0 0 160 112" aria-hidden="true" focusable="false">
        <path d="M32 13C33 25 9 32 8 61C6 86 23 101 47 104Q79 108 108 103C133 99 146 83 145 60C144 34 122 24 122 13Z"
          fill="#f1fffc" fillOpacity=".67" stroke="#367d80" strokeWidth="2.8" />
        <path d="M19 39Q34 33 52 38T86 38T117 37Q127 36 134 40C154 78 131 98 108 101Q79 107 47 102C20 98 -1 78 19 39Z"
          fill="#9adee1" fillOpacity=".56" />
        <path d="M19 39Q34 33 52 38T86 38T117 37Q127 36 134 40" fill="none" stroke="#70bebe" strokeWidth="1.7" />
        <ellipse cx="77" cy="13" rx="47" ry="6.3" fill="#d9f6ee" stroke="#367d80" strokeWidth="2.6" />
        <ellipse cx="77" cy="13" rx="39" ry="2.5" fill="#abdbd6" />
        <path d="M19 51Q14 66 19 73M136 57Q139 67 135 75" fill="none" stroke="#fffdf4" strokeWidth="3.5" strokeLinecap="round" />
        {/* Keep the eight tree IDs keyed in the drawing so a promoted bubble can drift out through the lip. */}
        {[...stored, ...visible].map((step, index) => {
          const onTree = index >= count
          const row = Math.floor(index / columns)
          const rowLength = Math.min(columns, count - row * columns)
          const x = onTree ? 77 : 77 + (index % columns - (rowLength - 1) / 2) * cellWidth
          const y = onTree ? 5 : 40 + (row + 0.5 + (index % 2 ? 0.06 : -0.06)) * cellHeight
          const subject = bubbleSubject(step)
          const phase = (step.slot ?? index) % 7
          return (
            <g key={step.id} className="tg-fishbowl-dot" data-on-tree={onTree}
              style={{ transform: `translate(${x}px, ${y}px)`, opacity: onTree ? 0 : 1 }}>
              <g transform={`scale(${radius})`}>
                <g className="tg-fishbowl-drift" style={{ animationDelay: `-${phase * 0.7}s`, animationDuration: `${4 + phase * 0.32}s` }}>
                  <circle r="1" fill={subject.tint} stroke={subject.deep} strokeWidth=".16" />
                  <circle cx="-.32" cy="-.38" r=".23" fill="#fffdf6" />
                </g>
              </g>
            </g>
          )
        })}
        <rect x="44" y="88" width="66" height="21" rx="8" fill="#fff3d5" stroke="#936e58" strokeWidth="2" />
        <text x="77" y="104" textAnchor="middle" fontSize="16" fontWeight="800" fill="#674d40">泡泡箱</text>
        <rect x={158 - badgeWidth} y="2" width={badgeWidth} height="22" rx="11" fill="#98457d" stroke="#fff3dc" strokeWidth="2" />
        <text x={158 - badgeWidth / 2} y="18" textAnchor="middle" fontSize="15" fontWeight="800" fill="white">{count}</text>
      </svg>
    </IconButton>
  )
}

export function BubbleBoxDrawer({ onClose, ...tasks }: TaskCardListProps & { onClose: () => void }) {
  return (
    <AppDialog open presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
      title={`泡泡箱 · ${tasks.steps.length} 颗`} onOpenChange={open => { if (!open) onClose() }}>
      <Flex direction="column" gap="2">
        {tasks.steps.length ? <TaskCardList {...tasks} inBubbleBox /> : <Text size="2">泡泡箱已经空啦。</Text>}
      </Flex>
    </AppDialog>
  )
}
