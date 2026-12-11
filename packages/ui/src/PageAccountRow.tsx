import clsx from 'clsx'
import type { ReactNode } from 'react'
import AccountBar from './AccountBar'

export function PageAccountRow({
  children,
  className,
  accountMenuIcon,
}: {
  children: ReactNode
  className?: string
  accountMenuIcon?: ReactNode
}) {
  return (
    <div className={clsx('@container flex w-full items-center justify-between gap-2', className)}>
      {children}
      <div className="hidden shrink-0 empty:hidden @xs:block print:hidden">
        <AccountBar variant="menu" menuIcon={accountMenuIcon} />
      </div>
    </div>
  )
}
