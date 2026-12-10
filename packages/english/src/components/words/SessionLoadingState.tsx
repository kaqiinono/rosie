'use client'

interface SessionLoadingStateProps {
  /** Primary message, e.g. 正在读取计划单词… */
  title: string
  /** Optional secondary explanation shown below the title */
  hint?: string
  /** Switch to the error styling and role="alert" */
  error?: boolean
  minHeight?: string
}

/**
 * Centered dark-theme loading / error state for word plan sessions.
 * Matches the settling-card visual language used across the words pages
 * (border + translucent tint, no gradients or soft shadows).
 */
export default function SessionLoadingState({
  title,
  hint,
  error = false,
  minHeight = '60vh',
}: SessionLoadingStateProps) {
  return (
    <div
      className="mx-auto flex w-full max-w-[520px] flex-col items-center justify-center px-4 py-8 text-center"
      style={{ minHeight }}
      role={error ? 'alert' : 'status'}
      aria-live="polite"
      aria-busy={!error}
    >
      <div
        className={`w-full rounded-[22px] border px-6 py-8 sm:px-10 ${
          error
            ? 'border-[rgba(248,113,113,.42)] bg-[rgba(127,29,29,.16)]'
            : 'border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.08)]'
        }`}
      >
        {error ? (
          <svg
            className="mx-auto mb-4 size-10 text-[#f87171]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v6M12 17h.01" strokeLinecap="round" />
          </svg>
        ) : (
          <svg
            className="mx-auto mb-4 size-10 animate-spin text-[#60a5fa] motion-reduce:animate-none"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".2" />
            <path
              d="M21 12a9 9 0 0 0-9-9"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        )}
        <div className={`font-fredoka text-2xl ${error ? 'text-[#fca5a5]' : 'text-[#bfdbfe]'}`}>
          {title}
        </div>
        {hint && (
          <div className="mt-2 text-sm leading-relaxed font-bold text-[var(--wm-text-dim)]">
            {hint}
          </div>
        )}
      </div>
    </div>
  )
}
