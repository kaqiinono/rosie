import HomeworkWorkspace from './HomeworkWorkspace'

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const { view } = await searchParams
  return <HomeworkWorkspace view={view === 'manage' ? 'manage' : 'board'} />
}
