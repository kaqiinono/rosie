import { notFound } from 'next/navigation'
import { pageByKey } from '@rosie/workbook'
import Reader from '@/components/workbook/Reader'

export default async function PracticePage({params,searchParams}:{
  params:Promise<{page:string}>
  searchParams:Promise<{q?:string;mode?:string}>
}) {
  const key = (await params).page
  if (!pageByKey.has(key)) notFound()
  const {q,mode} = await searchParams
  const focus = Number(q)
  return <Reader pageKey={key} focus={Number.isInteger(focus) ? focus : -1} mode={mode}/>
}
