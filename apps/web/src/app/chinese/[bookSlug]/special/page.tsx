import { ChineseSpecialPage } from '@rosie/chinese'

export default async function ChineseBookSpecialRoute({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return <ChineseSpecialPage params={await searchParams} />
}
