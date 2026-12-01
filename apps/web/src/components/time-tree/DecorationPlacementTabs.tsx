import type { ReactNode } from 'react'
import { Tabs } from '@rosie/ui/themes'
import { decorationOffers, decorationPlacements, type DecorationOffer } from '@/lib/time-tree/decorations'

const groups = decorationPlacements.map(placement => ({
  placement,
  offers: decorationOffers.filter(offer => offer.placement === placement.id),
}))

export default function DecorationPlacementTabs({ children, disabled, listClassName, onChange }: {
  children: (placement: (typeof decorationPlacements)[number], offers: DecorationOffer[]) => ReactNode
  disabled?: boolean
  listClassName?: string
  onChange?: () => void
}) {
  return (
    <Tabs.Root defaultValue="trunk" onValueChange={onChange}>
      <Tabs.List size="1" aria-label="摆放位置" className={listClassName}>
        {groups.map(({ placement: { id, label }, offers }) => (
          <Tabs.Trigger key={id} value={id} disabled={disabled} aria-label={`${label}，${offers.length} 件`}>
            {label} {offers.length}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {groups.map(({ placement, offers }) => (
        <Tabs.Content key={placement.id} value={placement.id}>
          {children(placement, offers)}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  )
}
