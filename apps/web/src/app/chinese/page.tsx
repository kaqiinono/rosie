import { ChineseLandingPage } from '@rosie/chinese'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'

export default function ChinesePage() {
  return <ChineseLandingPage companion={<SpiritEntry subject="chinese" />} />
}
