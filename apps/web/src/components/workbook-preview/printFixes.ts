import type { Question, Rect } from './sheets'

// 草稿副本和批改图都先铺印刷勘误，再叠加原坐标的笔迹。
export function drawPrintFixes(ctx: CanvasRenderingContext2D, question: Question, [left,top]: Rect) {
  if (!question.printFixes) return
  ctx.save()
  ctx.translate(-left,-top)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const {box:[x,y,w,h],text,size} of question.printFixes) {
    ctx.fillStyle = 'white'
    ctx.fillRect(x,y,w,h)
    ctx.fillStyle = 'black'
    ctx.font = size + 'px serif'
    ctx.fillText(text,x+w/2,y+h/2,w)
  }
  ctx.restore()
}
