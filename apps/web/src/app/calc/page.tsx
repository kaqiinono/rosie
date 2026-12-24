import CalcHomePage from '@rosie/calc/pages/home'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'

export default function CalcPage() {
  return <CalcHomePage companion={<SpiritEntry subject="calc" />} />
}
