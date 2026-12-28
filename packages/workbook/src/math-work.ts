import type { ReviewField } from './math-review'

type Op = '+' | '-' | '×' | '÷'
type Operand = number | WorkStep
export type WorkStep = {
  label:string
  unit:string
  left:Operand
  op:Op
  right:Operand
  value:number
  /** A separate choice asks whether there is enough. Comparing both totals suffices. */
  compare?:boolean
}
export type WorkPlan = WorkStep[] | 'free'

const amount=(x:Operand)=>typeof x==='number'?x:x.value

export function step(label:string,unit:string,left:Operand,op:Op,right:Operand):WorkStep {
  const a=amount(left), b=amount(right)
  const value=op==='+'?a+b:op==='-'?a-b:op==='×'?a*b:a/b
  return {label,unit,left,op,right,value}
}

// Split a purchase into two lots, then add the costs or item counts.
export function priceMethods(root:WorkStep):WorkStep[] {
  const {label,unit,left,op,right}=root
  const plans=[root]
  if(typeof left!=='number' || typeof right!=='number' || (op!=='×' && op!=='÷')) return plans
  const quantity=op==='×'?right:root.value
  const lot=(n:number)=>op==='×'?step('',unit,left,op,n):step('',unit,n*right,op,right)
  for(let i=1;i<=quantity/2;i++) {
    const first=lot(i), second=lot(quantity-i)
    plans.push(step(label,unit,first,'+',second))
    if(i*2===quantity) plans.push(step(label,unit,first,'×',2),step(label,unit,first,'+',first.value))
  }
  return plans
}

export function workSteps(node:Operand):WorkStep[] {
  return typeof node==='number'?[]:[...workSteps(node.left),...workSteps(node.right),node]
}

export function workExample(node:WorkStep) {
  return amount(node.left)+node.op+amount(node.right)+'＝'+node.value+'（'+node.unit+'）'
}

export function problem(root:WorkStep,...others:WorkStep[]):ReviewField {
  return {label:root.label,answer:String(root.value),alternatives:[root.value+root.unit],work:[root,...others]}
}

const normalize=(s:string)=>s.normalize('NFKC').replace(/\s/g,'').replace(/[xX*]/g,'×').replace(/\//g,'÷').replace(/−/g,'-')

// Only whole-number arithmetic. Never execute the supplied expression as code.
function expression(source:string,unit:string):WorkStep|undefined {
  if(source.length>64) return
  let pos=0
  function read(min:number):Operand|undefined {
    let left:Operand
    if(source[pos]==='(') {
      pos++
      const inside=read(0)
      if(inside===undefined || source[pos++]!==')') return
      left=inside
    } else {
      const digits=/^\d+/.exec(source.slice(pos))?.[0]
      if(!digits || !Number.isSafeInteger(Number(digits))) return
      pos+=digits.length
      left=Number(digits)
    }
    while(pos<source.length) {
      const op=source[pos] as Op
      const precedence=op==='+'||op==='-'?1:op==='×'||op==='÷'?2:0
      if(precedence<=min) break
      pos++
      const right=read(precedence)
      if(right===undefined) return
      left=step('',unit,left,op,right)
      if(!Number.isSafeInteger(left.value)||left.value<0) return
    }
    return left
  }
  const tree=read(0)
  return pos===source.length && typeof tree==='object'?tree:undefined
}

// Existing word problems with a single unit may specify several reference expressions.
export function formulaField(label:string,unit:string,...formulas:string[]):ReviewField {
  const roots=formulas.map(formula=>expression(normalize(formula).split('=')[0],unit))
  const work=roots.filter((root):root is WorkStep=>!!root)
  if(!work.length) throw new Error('缺少应用题算式 '+label)
  if(!formulas[0].includes('=')) return {label,answer:String(work[0].value),work}
  // Preserve the former eq() alternatives for saved answers without rows.
  const alternatives=formulas.flatMap(s=>[s,s.replace(/(\d+)×(\d+)/,'$2×$1')])
  return {label,kind:'equation',answer:formulas[0],alternatives,work}
}

function matches(input:Operand,goal:Operand,done:Set<WorkStep>):boolean {
  if(typeof goal==='number') return input===goal
  if(typeof input==='number') return done.has(goal) && input===goal.value
  if(input.op!==goal.op) return false
  return (matches(input.left,goal.left,done) && matches(input.right,goal.right,done)) ||
    ((goal.op==='+'||goal.op==='×') && matches(input.left,goal.right,done) && matches(input.right,goal.left,done))
}

function parseLine(line:string) {
  const parts=/^([^=]+)=(\d+)(?:\(([\u4e00-\u9fff]+)\)|([\u4e00-\u9fff]+))?[。.]?$/.exec(normalize(line))
  if(!parts) return
  const unit=parts[3]||parts[4]||''
  const tree=expression(parts[1],unit)
  if(tree) return {tree,unit,result:Number(parts[2])}
}
type Parsed = ReturnType<typeof parseLine>

function assess(lines:Parsed[],root?:WorkStep) {
  const steps=root?workSteps(root):[]
  const done=new Set<WorkStep>()
  const all=new Set(steps)
  const hasProduct=lines.some(line=>line && workSteps(line.tree).some(s=>s.op==='×'||s.op==='÷'))
  return lines.map((line,i)=>{
    if(!line) return '列式不完整，请写算式、等号和得数'
    const {tree,unit,result}=line
    const last=i===lines.length-1
    const candidates=steps.filter(s=>!done.has(s) && matches(tree,s,done))
    const goal=candidates.find(s=>s.unit===unit)??candidates[0]
    if(root && !goal) {
      if(root.op==='÷' && tree.op==='÷' && typeof root.right!=='number' && root.right.unit==='人' &&
        typeof tree.right==='number' && tree.right===root.right.value-1) return '遗漏条件，自己也要分一份'
      const missing=steps.find(s=>matches(tree,s,all))
      if(missing && !done.has(missing)) return '遗漏条件，请先列出用到的数是怎么算来的'
      if(missing) return '列式重复，请检查这一步'
      return '列式有误，请检查条件和运算符'
    }
    // A wrong unit or copied result should not invalidate a later, independently correct step.
    if(goal) done.add(goal)
    if(result!==tree.value) return '计算有误，请再算一次'
    if(!unit) return '遗漏单位，请给得数选单位'
    if(goal && unit!==goal.unit) return '单位有误，想想这一步求的是什么'
    if(last && root && goal!==root) {
      if(root.compare && steps.slice(0,-1).every(s=>done.has(s))) return ''
      return '遗漏步骤，请继续列式回答问题'
    }
    if(last && !root && !hasProduct) return '请用乘法或除法解答自编题'
    return ''
  })
}

export function workErrors(plan:WorkPlan,rows:string[]) {
  const lines=rows.map(parseLine)
  if(plan==='free') return assess(lines)
  // Prefer a matching operation with a calculation/unit error over an unrelated method.
  const penalty=(issues:string[])=>issues.reduce((sum,s)=>sum+(!s?0:s.startsWith('列式')?3:2),0)
  return plan.map(root=>assess(lines,root)).sort((a,b)=>penalty(a)-penalty(b))[0]
}
