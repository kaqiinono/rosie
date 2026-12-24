import { ChineseHomePage } from '@rosie/chinese'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'

export default function ChineseG2bPage() {
  return <ChineseHomePage bookSlug="g2b" companion={<SpiritEntry subject="chinese" />} />
}
