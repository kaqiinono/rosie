import type { Page } from '../index'
import type { Pages } from './kit'
import { tables } from './tables'
import { space } from './space'
import { problems } from './problems'
import { select } from './select'
import { reasoning } from './reasoning'

const content:Pages={...tables,...space,...problems,...select,...reasoning}
export function tenQuestions(page:Page) {
  return content[page.page]
}
