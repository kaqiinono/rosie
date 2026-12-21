import Shelf from '@/components/workbook/Shelf'

export default async function WorkbooksPage({searchParams}:{searchParams:Promise<{book?:string}>}) {
  return <Shelf initialBook={(await searchParams).book}/>
}
