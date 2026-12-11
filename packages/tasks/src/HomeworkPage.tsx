'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LoadingOverlay, PageAccountRow, PageBreadcrumb, StickerCard } from '@rosie/ui'
import { Button, Flex, Tabs, Text } from '@rosie/ui/themes'
import { useHomeworkData } from './useHomeworkData'
import type { Homework, HomeworkInput } from './homework'
import HomeworkEditor from './components/homework/HomeworkEditor'
import HomeworkManager from './components/homework/HomeworkManager'
import { HOMEWORK_PATH, TASK_SECTIONS, sectionHref, type TaskSection } from './components/taskSections'

const navigationItemWidth = 'w-[clamp(3.25rem,17vw,5.5rem)]'

export default function HomeworkPage({ children, onPreview, renderPracticeSummary, describeNextCourseStart, view, renderBoard, boardNavigation, boardGuide }: {
  children?: ReactNode
  onPreview?: (homework: Homework) => void
  renderPracticeSummary?: (homework: Homework) => ReactNode
  describeNextCourseStart?: (homework: Homework) => string
  view?: 'board' | 'manage'
  renderBoard?: (onAdd: () => void) => ReactNode
  boardNavigation?: ReactNode
  boardGuide?: ReactNode
}) {
  const router = useRouter()
  const api = useHomeworkData()
  const { user, isLoading, error, refresh } = api
  const [message, notify] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const [creating, setCreating] = useState(false)
  const openNew = () => setCreating(true)
  const showBoard = !!renderBoard && view !== 'manage'

  async function createHomework(input: HomeworkInput) {
    await api.create(input)
    notify('作业已新增')
  }

  async function reload() {
    setRefreshing(true)
    setRefreshError('')
    try {
      await refresh()
    } catch {
      setRefreshError('刷新失败，请重试。')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <h1 className="sr-only">{showBoard ? '作业看板' : '作业管理'}</h1>
      <Flex
        direction="column"
        gap="3"
        flexGrow="1"
        width="100%"
        maxWidth="1280px"
        mx="auto"
        px={{ initial: '3', sm: '5' }}
        pt="3"
        pb="5"
      >
        <PageAccountRow>
          <Flex gap="2" align="center" wrap="wrap" minWidth="0">
            <PageBreadcrumb variant="inline" />
            {showBoard && boardGuide}
          </Flex>
        </PageAccountRow>
        <Flex role="main" direction="column" gap="3" flexGrow="1">
          {message && (
            <Text role="status" size="2">
              {message}
            </Text>
          )}
          {refreshError && (
            <Text role="alert" color="red">
              {refreshError}
            </Text>
          )}
          {!user ? (
            <Text>请先登录。</Text>
          ) : isLoading ? (
            <LoadingOverlay visible placement="content" />
          ) : error ? (
            <Flex role="alert" align="center" gap="3">
              <Text color="red">作业读取失败。</Text>
              <Button variant="soft" loading={refreshing} onClick={reload}>
                重试
              </Button>
            </Flex>
          ) : (
            <StickerCard
              as="section"
              size="none"
              elevation="lg"
              className="min-w-0 overflow-hidden"
              aria-label="作业"
            >
              <Tabs.Root
                value="homework"
                onValueChange={(value) => {
                  if (value !== 'homework') router.push(sectionHref(value as TaskSection))
                }}
              >
                <div className={`px-3 pt-1 sm:px-5 ${renderBoard ? 'grid grid-cols-[minmax(0,1fr)_auto]' : ''}`}>
                  <Tabs.List size={renderBoard ? { initial: '1', sm: '2' } : '2'} aria-label="课程安排模块">
                    {TASK_SECTIONS.map(([value, label]) => (
                      <Tabs.Trigger key={value} value={value} className={renderBoard ? `${navigationItemWidth} max-sm:min-w-0 max-sm:flex-1 max-sm:px-1` : undefined}
                        onClick={renderBoard && value === 'homework' && !showBoard ? () => router.push(HOMEWORK_PATH) : undefined}>
                        {label}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                  {renderBoard && (
                    <div className="relative flex after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-[var(--gray-a4)]">
                      {showBoard && boardNavigation}
                      <Link href={showBoard ? `${HOMEWORK_PATH}?view=manage` : HOMEWORK_PATH}
                        aria-label={showBoard ? '作业管理' : '返回看板'}
                        className={`${navigationItemWidth} grid grid-cols-[0.75rem_minmax(0,1fr)_0.75rem] items-center whitespace-nowrap text-center text-xs text-[var(--gray-11)] hover:text-[var(--gray-12)] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-8)] sm:text-sm`}>
                        <span className="col-start-2 row-start-1">
                          <span className="hidden min-[420px]:inline">{showBoard ? '作业管理' : '返回看板'}</span>
                          <span className="min-[420px]:hidden">{showBoard ? '管理' : '看板'}</span>
                        </span>
                        <span aria-hidden="true" className={`row-start-1 ${showBoard ? 'col-start-3' : 'col-start-1'}`}>
                          {showBoard ? '›' : '‹'}
                        </span>
                      </Link>
                    </div>
                  )}
                </div>
                <Tabs.Content value="homework">
                  {showBoard ? renderBoard?.(openNew) : (
                    <HomeworkManager api={api} notify={notify} onAdd={openNew} onPreview={onPreview} renderPracticeSummary={renderPracticeSummary} describeNextCourseStart={describeNextCourseStart}>
                      {children}
                    </HomeworkManager>
                  )}
                </Tabs.Content>
              </Tabs.Root>
            </StickerCard>
          )}
        </Flex>
      </Flex>
      {creating && <HomeworkEditor onSave={createHomework} onClose={() => setCreating(false)} describeNextCourseStart={describeNextCourseStart} />}
    </div>
  )
}
