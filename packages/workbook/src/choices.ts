import type { Box } from './index'
import { chineseChoices } from './chinese-choices'
import { strokeChoices } from './stroke-choices'

export type WorkbookChoice = {
  title: string
  crop: Box
  box: Box
  options: string[]
  answer: string
  stroke?: { char: string; number: number; tip: string }
  reviewOnly?: string
}

export type WorkbookItem = WorkbookChoice | (Omit<WorkbookChoice, 'options'> & {
  kind: 'hanzi'
  options?: never
})

export function pageChoices(key: string): WorkbookItem[] | undefined {
  return strokeChoices(key) ?? chineseChoices(key) ?? mathChoices(key)
}

// Coordinates from a 714 px high rendering. The first item on pages 24 and 27 continues a stem.
type Layout = { start:number; keys:string; cuts:number[]; slots:[number,number][] }
const layouts: Record<number,Layout> = {
  23: {start:1,keys:'CACABBABCA',cuts:[92,137,206,252,342,387,432,477,546,592,651],
    slots:[[265,101],[164,169],[302,215],[103,261],[162,351],[252,397],[394,442],[271,511],[421,557],[192,610]]},
  24: {start:11,keys:'BABAC?CCACBCB',cuts:[30,58,127,173,218,287,333,379,425,494,540,586,631,679],
    slots:[[382,46],[252,92],[245,137],[205,183],[55,252],[289,297],[370,344],[241,389],[124,458],[204,504],[137,550],[278,596],[430,641]]},
  25: {start:24,keys:'ABAABBABB',cuts:[33,136,204,274,320,411,480,578,625,677],
    slots:[[211,46],[55,168],[457,214],[204,283],[192,329],[151,443],[138,512],[231,589],[284,635]]},
  26: {start:33,keys:'BCACBACABBC',cuts:[34,82,151,257,303,349,395,441,488,534,603,648],
    slots:[[157,46],[96,115],[354,160],[249,269],[265,315],[260,361],[429,406],[435,452],[357,499],[148,566],[239,613]]},
  27: {start:44,keys:'CCCCCCB',cuts:[31,117,250,296,366,411,457,506],
    slots:[[374,57],[218,128],[254,261],[104,329],[395,375],[244,421],[299,467]]},
  28: {start:1,keys:'√×√×√××√√×××××√√×√×××',cuts:[92,114,159,182,205,228,251,274,297,320,343,414,437,460,483,506,552,575,598,621,644,674],
    slots:[[191,101],[62,147],[306,170],[119,193],[262,216],[184,239],[208,262],[269,285],[228,307],[274,330],[237,378],[227,425],[184,448],[253,470],[408,493],[95,539],[337,562],[205,585],[293,608],[347,631],[425,659]]},
  29: {start:22,keys:'×××××√√×√×√××××√√√×?××√×√√',cuts:[37,62,85,108,131,190,213,236,259,282,305,328,351,374,397,420,443,466,489,512,535,558,581,604,627,650,675],
    slots:[[354,50],[273,73],[178,96],[218,119],[95,172],[320,201],[347,224],[339,247],[192,270],[334,293],[443,316],[260,339],[184,362],[302,385],[344,408],[449,431],[215,454],[218,477],[279,500],[381,523],[211,546],[170,569],[337,592],[387,615],[298,638],[224,660]]},
}

export function mathChoices(key:string) {
  if (!/^g2a-math-\d+$/.test(key)) return
  const layout = layouts[Number(key.split('-').at(-1))]
  if (!layout) return
  const scale = (v:number) => Math.round(v*1010/714)
  return layout.slots.map(([x,y],i) => {
    const n=layout.start+i
    const judgment = layout.keys.includes('×')
    const continuation = judgment ? '' : n===11 ? '最大的两位数和最小的两位数的差是多少？' : n===44 ? '图中一共有几根小棒？' : ''
    const options = judgment ? ['√','×'] :
      [17,21].includes(n) ? ['A','B','C','D'] : ['A','B','C']
    return {
      title: '第 '+n+' 题 · '+(continuation || (options.length===2 ? '判断对错' : '选出正确答案')),
      crop: [28,scale(layout.cuts[i]),657,scale(layout.cuts[i+1]-layout.cuts[i])] as Box,
      box: [scale(x)-17,scale(y)-13,34,26] as Box,
      options,answer:layout.keys[i],
    }
  })
}
