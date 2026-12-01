import { Badge, Button } from '@rosie/ui/themes'
import {
  decorationDurations,
  decorationShortage,
  getDecorationQuote,
  type DecorationDuration,
  type DecorationOffer,
  type DecorationPrices,
  type DecorationQuote,
  type DecorationWallet,
  type OwnedDecoration,
} from '@/lib/time-tree/decorations'

const beijingTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function formatDecorationTime(time: number) {
  return beijingTime.format(time)
}

export default function DecorationPriceList({ offer, wallet, owned, now, prices, busy, onChoose }: {
  offer: DecorationOffer
  wallet: DecorationWallet
  owned: OwnedDecoration | undefined
  now: number
  prices?: DecorationPrices
  busy?: boolean
  onChoose: (days: DecorationDuration, quote: DecorationQuote) => void
}) {
  const action = owned ? '续期' : '兑换'
  return (
    <>
      {owned && owned.expiresAt > now && (
        <p className="text-sm text-text-secondary">原到期时间 {formatDecorationTime(owned.expiresAt)}</p>
      )}
      <ul className="divide-y divide-kid-line">
        {decorationDurations.map(days => {
          const quote = getDecorationQuote(wallet, owned, offer, days, now, prices)
          const missing = decorationShortage(quote)
          return (
            <li key={days} className="flex items-center justify-between gap-3 py-3">
              <div className="grid min-w-0 gap-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold">{days} 天</span>
                  <Badge color="amber">{quote.sun} 阳光</Badge>
                  <Badge color="sky">{quote.water} 水滴</Badge>
                </div>
                <p className="text-sm text-text-secondary">{formatDecorationTime(quote.expiresAt)} 到期</p>
                {missing && <p className="text-sm font-bold text-red-800">还差 {missing}</p>}
              </div>
              <Button className="shrink-0" disabled={busy || !!missing} aria-label={`${action} ${days} 天`}
                onClick={() => onChoose(days, quote)}>{action}</Button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
