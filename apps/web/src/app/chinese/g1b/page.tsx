import { ChineseHomePage } from '@rosie/chinese'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'

export default function ChineseGrade1DownPage() {
  return <ChineseHomePage companion={<SpiritEntry subject="chinese" />} />
}
