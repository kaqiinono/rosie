import Shelf from '@/components/workbook/Shelf'

export default async function WorkbooksPage({searchParams}:{searchParams:Promise<{book?:string;stage?:string}>}) {
  const {book,stage} = await searchParams
  return <Shelf initialBook={book} initialStage={stage}/>
}
