import type { ReviewFigure } from '@rosie/workbook'
import type { Entry } from '../workbook-preview/practice'

export type Ruler = Extract<ReviewFigure,{kind:'ruler'}>
export const shapes = ['○','□','△'] as const
export const rulerTargets = (figure:Ruler) => [figure.circle,figure.box,figure.triangle]
export const handwrittenRuler = (entry?:Entry) => !entry?.ruler && !!entry?.strokes.length

export function rulerComplete(entry?:Entry) {
  const marks=entry?.ruler
  return !!marks && marks.length===shapes.length && shapes.every((_,i)=>{
    const n=marks[i]
    return n!=null && Number.isInteger(n) && n>=0 && n<=10
  })
}
