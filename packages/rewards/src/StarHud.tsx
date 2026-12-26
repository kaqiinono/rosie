'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useStarHud } from './StarHudProvider'
import { STAR_COLORS, STAR_COLOR_HEX, type StarColor } from './star-types'
import ColoredStar from './ColoredStar'

type StarHudProps = { layout?: 'default' | 'home'; endIcon?: ReactNode }

type HomeBalancesProps = {
  values: Record<StarColor, number>
  bumps: Record<StarColor, boolean>
}

function HomeBalances({ values, bumps }: HomeBalancesProps) {
  // 四列等宽，按最长余额统一切换排列，避免只有一列换行。
  const digits = Math.max(...STAR_COLORS.map(color => String(values[color]).length))
  let horizontal = ''
  if (digits <= 3) {
    horizontal = '@min-[12.5rem]:flex-row @min-[12.5rem]:text-sm @min-[17rem]:text-base'
  } else if (digits === 4) {
    horizontal = '@min-[14.5rem]:flex-row @min-[14.5rem]:text-sm @min-[18rem]:text-base'
  } else if (digits <= 6) {
    horizontal = '@min-[21rem]:flex-row @min-[21rem]:text-sm'
  }

  return (
    <span className="grid min-w-0 flex-1 grid-cols-4 items-center">
      {STAR_COLORS.map(color => (
        <span
          key={color}
          className={`font-fredoka flex min-w-0 flex-col items-center justify-center gap-0.5 text-xs leading-none font-black tabular-nums @min-[18rem]:gap-1 ${horizontal}`}
        >
          <ColoredStar
            color={color}
            size={20}
            glow={0}
            className={`ease-spring size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-300 @min-[18rem]:size-5 ${bumps[color] ? 'motion-safe:scale-110' : ''}`}
          />
          <span className="min-w-0 max-w-full wrap-anywhere">{values[color]}</span>
        </span>
      ))}
    </span>
  )
}

interface ChipProps {
  color: StarColor
  value: number
  bumped: boolean
}

function Chip({ color, value, bumped }: ChipProps) {
  const hex = STAR_COLOR_HEX[color]
  return (
    <div
      className="flex items-center gap-0.5 rounded-full px-1 py-0.5 transition-transform duration-300 ease-spring motion-reduce:transition-none"
      style={{
        background: hex.bg,
        border: `1.5px solid ${hex.border}`,
        boxShadow: `0 2px 0 ${hex.border}`,
        color: hex.outline,
        transform: bumped ? 'scale(1.18)' : 'scale(1)',
      }}
      aria-label={`${hex.cnLabel}${hex.shapeLabel} ${value}`}
    >
      <ColoredStar color={color} size={15} glow={0} />
      <span
        className="font-fredoka text-[12px] leading-none font-black tabular-nums"
        style={{ color: hex.outline }}
      >
        {value}
      </span>
    </div>
  )
}

const HIDE_ON = ['/login']

function useBalanceBump(balance: number) {
  const [bumped, setBumped] = useState(false)
  const [prev, setPrev] = useState(balance)
  if (balance !== prev) {
    if (balance > prev) setBumped(true)
    setPrev(balance)
  }
  useEffect(() => {
    if (!bumped) return
    const t = window.setTimeout(() => setBumped(false), 360)
    return () => window.clearTimeout(t)
  }, [bumped])
  return bumped
}

export default function StarHud({ layout = 'default', endIcon }: StarHudProps) {
  const { yellowBalance, redBalance, blueBalance, cloudBalance, balanceUnavailable } = useStarHud()
  const router = useRouter()
  const pathname = usePathname()
  const bumpY = useBalanceBump(yellowBalance)
  const bumpR = useBalanceBump(redBalance)
  const bumpB = useBalanceBump(blueBalance)
  const bumpC = useBalanceBump(cloudBalance)

  if (HIDE_ON.some((p) => pathname?.startsWith(p))) return null

  const values: Record<StarColor, number> = {
    yellow: yellowBalance,
    red: redBalance,
    blue: blueBalance,
    cloud: cloudBalance,
  }
  const bumps: Record<StarColor, boolean> = { yellow: bumpY, red: bumpR, blue: bumpB, cloud: bumpC }
  const home = layout === 'home'

  return (
    <button // native-ok: 该包不能依赖 @rosie/ui
      type="button"
      onClick={() => router.push('/vouchers')}
      aria-label={balanceUnavailable ? '查看奖券，元素余额暂不可用' :
        `查看奖券，${STAR_COLORS.map(c => STAR_COLOR_HEX[c].shapeLabel + values[c]).join('，')}`}
      className={home
        ? '@container shadow-sticker-sm text-text-primary flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 shadow-amber-200 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 min-[420px]:px-2 md:max-w-[395px]'
        : 'group grid grid-cols-2 items-center gap-0.5 rounded-2xl px-1 py-0.5 transition-all hover:-translate-y-0.5 active:scale-95 motion-reduce:transition-none sm:flex sm:h-10 sm:gap-1.5 sm:rounded-full sm:px-1.5'}
      style={home ? undefined : {
        background: '#fff',
        border: '2px solid rgba(245,158,11,0.35)',
        boxShadow: '0 3px 0 rgba(251,191,36,.3)',
      }}
    >
      {balanceUnavailable ? (
        <span className={home ? 'flex-1 text-xs font-bold' : 'col-span-2 text-xs font-bold'}>余额暂不可用</span>
      ) : home ? (
        <HomeBalances values={values} bumps={bumps} />
      ) : STAR_COLORS.map((c) => (
        <Chip key={c} color={c} value={values[c]} bumped={bumps[c]} />
      ))}
      {home && endIcon}
      {!home && (
        <span
          className="mr-1 ml-0.5 hidden text-[11px] font-extrabold sm:inline"
          style={{ color: 'rgba(91,33,182,0.6)' }}
        >
          奖券 →
        </span>
      )}
    </button>
  )
}
