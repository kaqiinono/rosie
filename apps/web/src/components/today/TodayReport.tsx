'use client'

import { formatPlanRunByType, planRunTypeLabel } from '@rosie/chinese'
import { LoadingOverlay, StickerCard } from '@rosie/ui'
import { summarizeToday } from '@/lib/home-study-progress'
import { useTodayPlanOverview } from './TodayPlanSummary'
import { dateLabel as formatDateLabel } from './useTodayLabel'

function formatDuration(sec: number | null | undefined): string {
  if (sec == null || sec < 0) return '—'
  if (sec < 60) return `${sec}秒`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s > 0 ? `${m}分${s}秒` : `${m}分钟`
}

function SubjectHeader({ icon, title, color }: { icon: string; title: string; color: string }) {
  return (
    <div className="flex items-center gap-2 border-b pb-2" style={{ borderColor: `${color}33` }}>
      <span className="text-lg">{icon}</span>
      <h2 className="text-[15px] font-extrabold" style={{ color }}>
        {title}
      </h2>
    </div>
  )
}

function StatRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex items-center justify-between text-[12px]">
      <span className="font-medium text-slate-500">{label}</span>
      <span className="font-bold" style={{ color: color ?? '#334155' }}>
        {value}
      </span>
    </div>
  )
}

export default function TodayReport() {
  const {
    today, offlineReady, practiceCards, englishPlan, englishProgress, overviewAdaptive, configured,
    mathProblems, mathDoneCount, mathAllDone, calcDaily, calcAllDone, chineseDone,
    chineseTodayRuns, activeSpecialPlan, specialProgress, specialPracticed, reportLoadFailed,
  } = useTodayPlanOverview()
  const dateLabel = formatDateLabel(today)
  if (!offlineReady) return <LoadingOverlay visible placement="content" />

  const english = practiceCards.find(card => card.key === 'english')!
  const englishPracticed = Number(english.done) > 0 || (!overviewAdaptive && (
    !!english.allDone || !!englishProgress?.readingDone || !!englishProgress?.wordAttempts?.length ||
    (!configured && (!!englishProgress?.previewDone || !!englishProgress?.consolidateDone)) ||
    (englishPlan?.pendingSession?.selectedDate === today && englishPlan.pendingSession.quizResults.length > 0)
  ))
  const chinesePracticed = !reportLoadFailed && (specialPracticed || chineseTodayRuns.length > 0)
  const totalDuration = chineseTodayRuns.reduce((sec, run) => sec + (run.durationSeconds ?? 0), 0)
  const summary = summarizeToday([
    { practiced: chinesePracticed, done: chineseDone },
    { practiced: englishPracticed, done: !!english.allDone },
    { practiced: mathDoneCount > 0, done: mathAllDone },
    { practiced: calcDaily.todayDone > 0, done: calcAllDone },
  ])
  const hasAnyPractice = summary.practiced > 0

  return (
    <div className="mx-auto max-w-[960px] px-4 py-6 sm:px-6">
      {/* Summary header */}
      <div className="mb-6 rounded-2xl border border-amber-200/60 bg-amber-50 p-4">
        <div className="text-[11px] font-bold tracking-widest text-amber-600/80 uppercase">
          今日练习报告
        </div>
        <div className="mt-1 text-[18px] font-extrabold text-slate-900">{dateLabel}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="shadow-sticker-sm rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">
            已练科目 {summary.practiced}/4
          </span>
          {totalDuration > 0 && (
            <span className="shadow-sticker-sm rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">
              语文计划用时 {formatDuration(totalDuration)}
            </span>
          )}
          {summary.allDone && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              全部完成
            </span>
          )}
        </div>
      </div>

      {reportLoadFailed && (
        <StickerCard tone="warning" role="status">语文进度暂时无法读取。</StickerCard>
      )}
      {!hasAnyPractice && !reportLoadFailed && (
        <div className="border-kid-line rounded-2xl border-2 bg-white p-8 text-center">
          <div className="text-3xl">📝</div>
          <p className="mt-2 text-[14px] font-bold text-slate-600">今日计划还没有练习记录</p>
          <p className="mt-1 text-[12px] text-slate-400">开始练习后这里会显示详细报告</p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* ── 语文 ── */}
        {activeSpecialPlan && specialProgress && !reportLoadFailed && (
          <StickerCard>
            <SubjectHeader icon="📘" title="语文专项" color="#c2410c" />
            <div className="mt-3 flex flex-col gap-1.5">
              <p className="text-text-primary text-sm font-bold">{activeSpecialPlan.title}</p>
              <StatRow label="本轮已练" value={`${specialProgress.completed}/${specialProgress.total} 题`} />
              <StatRow label="今日提交" value={specialPracticed ? '已练习' : '暂无记录'} />
              <StatRow label="本轮状态" value={chineseDone ? '已完成' : '未完成'} />
            </div>
          </StickerCard>
        )}
        {chineseTodayRuns.length > 0 && (
          <div className="rounded-2xl border border-emerald-200/60 bg-white p-4">
            <SubjectHeader icon="📘" title="语文" color="#059669" />
            <div className="mt-3 flex flex-col gap-2">
              {chineseTodayRuns.map((run) => {
                const byTypeRows = formatPlanRunByType(run.byType)
                return (
                  <div
                    key={run.id}
                    className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-emerald-900">
                        {run.lessonTitle || run.lessonKey}
                      </span>
                      {run.completed && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          已完成
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-col gap-1">
                      <StatRow
                        label="正确率"
                        value={
                          run.total === 0 ? '本次练习不计分' : run.accuracy != null
                            ? `${Math.round(run.accuracy * 100)}%`
                            : `${run.correct}/${run.total}`
                        }
                        color="#059669"
                      />
                      {run.durationSeconds != null && run.durationSeconds > 0 && (
                        <StatRow label="练习时长" value={formatDuration(run.durationSeconds)} />
                      )}
                    </div>
                    {byTypeRows.length > 0 && (
                      <div className="mt-2.5 border-t border-emerald-100 pt-2">
                        <div className="mb-1 text-[10px] font-bold tracking-wide text-emerald-600/70 uppercase">
                          题型分项
                        </div>
                        <div className="flex flex-col gap-1">
                          {byTypeRows.map((row) => (
                            <div
                              key={row.key}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <span className="font-medium text-emerald-800">{row.label}</span>
                              <span className="font-semibold text-emerald-700 tabular-nums">
                                {row.resultLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {run.finishedPhases.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {run.finishedPhases.map((phase) => (
                          <span
                            key={phase}
                            className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700"
                          >
                            {planRunTypeLabel(phase)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── 英语 ── */}
        {englishPracticed && (
          <div className="rounded-2xl border border-teal-200/60 bg-white p-4">
            <SubjectHeader icon="📖" title="英语" color="#0d9488" />
            <div className="mt-3 flex flex-col gap-1.5">
              <StatRow label="计划" value={overviewAdaptive ? '自适应' : englishPlan?.planKind === 'daily' ? '日计划' : '多日计划'} />
              {configured ? <>
                {configured.requiredToday > 0 && (
                  <StatRow label="今日必记" value={`${configured.requiredPractised}/${configured.requiredToday}`} />
                )}
                {configured.previewToday > 0 && (
                  <StatRow label="今日预习" value={`${configured.previewPractised}/${configured.previewToday}`} />
                )}
              </> : (
                <StatRow label="今日单词" value={`${english.done ?? 0}/${english.total ?? 0}`} color="#0d9488" />
              )}
              <StatRow label="状态" value={english.allDone ? '已完成' : '已练习'} color={english.allDone ? '#059669' : '#0d9488'} />
            </div>
          </div>
        )}

        {/* ── 数学 ── */}
        {mathDoneCount > 0 && (
          <div className="rounded-2xl border border-orange-200/60 bg-white p-4">
            <SubjectHeader icon="📐" title="数学" color="#c2410c" />
            <div className="mt-3 flex flex-col gap-1.5">
              <StatRow
                label="今日题目"
                value={`${mathDoneCount}/${mathProblems.length}`}
                color="#c2410c"
              />
              {mathAllDone && (
                <StatRow label="状态" value="全部完成" color="#059669" />
              )}
            </div>
          </div>
        )}

        {/* ── 口算 ── */}
        {calcDaily.todayDone > 0 && (
          <div className="rounded-2xl border border-violet-200/60 bg-white p-4">
            <SubjectHeader icon="🧮" title="口算" color="#7c3aed" />
            <div className="mt-3 flex flex-col gap-1.5">
              <StatRow
                label="今日完成"
                value={`${calcDaily.todayDone}/${calcDaily.todayTarget} 题`}
                color="#7c3aed"
              />
              <StatRow
                label="正确率"
                value={
                  calcDaily.todayDone > 0
                    ? `${Math.round((calcDaily.todayCorrect / calcDaily.todayDone) * 100)}%`
                    : '—'
                }
                color="#7c3aed"
              />
              {calcDaily.todayCoins > 0 && (
                <StatRow label="获得星星" value={`${calcDaily.todayCoins} ⭐`} color="#eab308" />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      {hasAnyPractice && (
        <div className="border-kid-line mt-6 rounded-xl border-2 bg-slate-50/80 p-3 text-center text-[11px] text-slate-400">
          报告自动生成于练习完成后 · {dateLabel}
        </div>
      )}
    </div>
  )
}
