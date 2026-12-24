import { ChineseHomePage } from '@rosie/chinese'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'

export default function ChineseG2aPage() {
  return <ChineseHomePage bookSlug="g2a" companion={<SpiritEntry subject="chinese" />} />
}
