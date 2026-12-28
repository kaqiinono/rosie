import { priceMethods, problem, step, type WorkPlan } from './math-work'
import { variants, exams } from './math-variants'
import type { Book, Page } from './index'

export type ReviewField = {
  work?: WorkPlan
  options?: string[]
  multiple?: boolean
  accept?: (value:string, values:string[])=>boolean
  guide?: Diagram
  label: string
  answer: string
  alternatives?: string[]
  kind?: 'equation' | 'open' | 'drawing' | 'category' | 'reading'
}
export type Diagram = {
  kind:'diagram'
  rows?:string[]
  width:number
  height:number
  paths?:string[]
  balloons?:string[]
  labels?:[number,number,string][]
}
export type ReviewFigure =
  | Diagram
  | { kind: 'map'; places: string[] }
  | { kind: 'grid'; width: number; rows: number; tail: number }
  | { kind:'cells'; cells:string[] }
  | { kind:'panels'; sets:string[][] }
  | { kind:'strip'; from:number; to:number }
  | { kind: 'animals'; animals: string[] }
  | { kind: 'packs'; count: number; size: number; icon: string }
  | { kind: 'ruler'; origin?: number; circle: number; box: number; triangle: number }
  | { kind: 'prices'; goods: string[] }
export type ReviewQuestion = {
  number?:string
  id?:string
  topic?:number
  skill?:number
  sample?:number
  source?:'基础'|'变体'|'试卷'
  level?:'基础'|'变体'|'提升'
  reasons?:string[]
  traps?:Record<string,string>
  prompt: string
  figure?: ReviewFigure
  choices?: string[]
  fields: ReviewField[]
  explanation: string
  reminder: string
}

function withAnswer(index:number,reasons:string[]) {
  const result=[...reasons]
  result.splice(index,0,'')
  return result
}

function choice(prompt: string, right: string, wrong: string[], position: number,
  explanation: string, reminder: string, figure?: ReviewFigure): ReviewQuestion {
  const choices = [...wrong]
  choices.splice(position, 0, right)
  return { prompt, choices, figure, fields: [{ label: '选择', answer: 'ABC'[position] }], explanation, reminder }
}

const directions = ['北','东','南','西']
const positions = [1,2,0,2,1,0,0,2,1,2,0,1,1,0,2]
const locations = ['果园','书店','超市','学校','公园','车站','花店','广场','邮局']
// 每段只走相邻两点。两条干扰路线各有一段方向相反。
const maps = [
  [6,3,4], [2,5,8], [4,5,2], [0,1,4], [7,4,3],
  [8,7,6], [3,4,1], [5,4,7], [1,0,3], [6,7,4],
].map(([start,mid,end],i) => {
  const places = locations.map((_,j) => locations[(j*([1,2,4,5,7][i%5])+i)%9])
  const direction = (a:number,b:number) => [-3,1,3,-1].indexOf(b-a)
  const a = direction(start,mid), b = direction(mid,end)
  const route = (first:number,second:number) =>
    `先往${directions[first]}走到${places[mid]}，再往${directions[second]}走到${places[end]}。`
  return {...choice(`从${places[start]}出发，经过${places[mid]}去${places[end]}。下面哪条路线说得对？`,
    route(a,b), [route((a+2)%4,b),route(a,(b+2)%4)], positions[i],
    `从${places[start]}出发，${route(a,b)}`, '看清指北箭头。走完第一段，把手指移到途经点再判断。',
    { kind:'map',places }),reasons:withAnswer(positions[i],['第一段方向相反','第二段方向相反'])}
})

const lengths = [
  ['教室的门高约2厘米。','一支新铅笔长约18厘米。','一张课桌高约75厘米。','门比小朋友高，约2米。'],
  ['一把学生用的短尺长约15米。','黑板长约4米。','小学生的一拃长约12厘米。','短尺能放进笔袋，长约15厘米。'],
  ['一根普通跳绳长约2厘米。','一块橡皮长约4厘米。','一张单人床长约2米。','跳绳要绕过全身，长约2米。'],
  ['一支粉笔长约8米。','一本数学书长约26厘米。','教室高约3米。','粉笔能握在手里，长约8厘米。'],
  ['一辆公交车长约10厘米。','一张银行卡长约9厘米。','小学生身高约130厘米。','公交车能坐很多人，长约10米。'],
  ['一本练习本宽约18米。','一根筷子长约25厘米。','教室宽约6米。','练习本比课桌窄，宽约18厘米。'],
  ['篮球架的篮圈离地约3厘米。','一张乒乓球台长约3米。','乒乓球直径约4厘米。','篮圈高过人的头顶，离地约3米。'],
  ['小学生的手掌宽约70厘米。','一根手指长约6厘米。','一块黑板高约1米。','手掌比一拃短，宽约7厘米。'],
  ['一张单人课桌高约8厘米。','铅笔盒长约20厘米。','教室门宽约1米。','课桌能让人坐着写字，高约七八十厘米。'],
  ['一条成人围巾长约2厘米。','一本字典厚约5厘米。','一张双人床宽约2米。','围巾能绕过脖子，长约2米。'],
].map(([bad,a,b,why],i) => choice('下面关于长度的说法，错误的是哪一项？',bad,[a,b],positions[9-i],
  why,'先想象实物有多大，再看数和单位是否都合适。'))

const grids = [
  [8,4,3],[9,4,5],[7,3,2],[6,5,4],[9,3,4],[8,5,5],[7,4,3],[5,3,2],
  [6,4,1],[9,5,6],[8,3,2],[7,5,4],[5,4,3],[6,3,2],[9,6,5],
].map(([width,rows,tail],i) => {
  const missing = width-tail
  const full = `${width}×${rows}＋${tail}`
  const fill = `${width}×${rows+1}－${missing}`
  const split = `${tail}×${rows+1}＋${missing}×${rows}`
  const options = [full,fill,split]
  const k = [1,0,2,1,2,0,1,1,0,2,1,2,0,1,2][i]
  options.splice(k,1)
  const error = [`${width}×${rows}＋${missing}`,`${width}×${rows+1}－${tail}`,`${tail}×${rows}＋${missing}×${rows}`][k]
  return choice('求一共有多少个小方格，下面列式错误的是哪一项？',error,options,positions[i],
    `有${rows}整行，末行有${tail}个，共${width*rows+tail}个。按行数用 ${full}，补齐后用 ${fill}，左右分开用 ${split}。`,
    `末行有${tail}个，缺${missing}个。题目要选错误的算式。`,{kind:'grid',width,rows,tail})
})

const habitats = ['天上飞的','地上走的','水里游的']
const creatures = [
  ['🐦','🦉','🐝','🦋','🦅','🦇','🦜','🪰'],
  ['🐕','🐈','🐘','🐄','🐎','🐖','🐑','🐅'],
  ['🐟','🐙','🐳','🐬','🦈','🐠','🐡','🦑'],
]
const animals = ['0120102120','2011021210','1122002102','0201101201','1012021120','2201100221','0112201002','2102210011']
  .map((order,i): ReviewQuestion => {
    const seen = [0,0,0]
    const list = Array.from(order, n => creatures[+n][(i+seen[+n]++)%8])
    const fields = habitats.map((label,j): ReviewField => ({
      label,kind:'category',answer:Array.from(order,(n,k) => +n===j ? k+1 : 0).filter(Boolean).join('、'),
    }))
    return { prompt:'按平时主要的活动方式给动物分类。每只动物只选一类。', figure:{kind:'animals',animals:list}, fields,
      explanation:fields.map((f,j) => f.label+'有'+list.filter((_,k)=>+order[k]===j).join('')).join('，')+'。',
      reminder:'逐个看编号，最后检查三类合起来是不是10只。' }
  })

const facing = [
  ['升国旗时，小军面朝北','右'],['小林面朝东看日出','左'],['小美面朝南站在操场上','右'],
  ['小雨面朝西看晚霞','左'],['排队时，乐乐面朝北','左'],['小红面朝东等校车','右'],
  ['小明面朝南看表演','左'],['小华面朝西看球赛','右'],['做早操时，天天面朝东','右'],
  ['小兰面朝北看黑板','右'],['小青面朝西等同学','左'],['拍照时，小亮面朝南','左'],
].map(([s,side]): ReviewQuestion => {
  const face = s.split('面朝')[1][0]
  const answer = directions[(directions.indexOf(face)+(side==='右'?1:3))%4]
  return { traps:{[directions[(directions.indexOf(answer)+2)%4]]:'左右方向相反'},prompt:`${s}，这时${side}边是什么方向？`,fields:[{label:side+'边',answer,options:directions,alternatives:[answer+'方',answer+'边',answer+'面']}],
    explanation:`面朝${face}，向${side}转个身，正前方就是${answer}方。`,reminder:'先让自己面向题目中的方向，再伸出对应的手。' }
})

const cn = '零一二三四五六七八九'
function chinese(n:number) {
  if (n<10) return cn[n]
  return (n<20?'':cn[Math.floor(n/10)])+'十'+(n%10?cn[n%10]:'')
}
const packs = [
  ['牛奶','盒','🥛','箱'],['苹果','个','🍎','袋'],['铅笔','支','✏️','盒'],['橙子','个','🍊','袋'],
  ['网球','个','🎾','盒'],['蛋糕','块','🍰','盒'],['面包','个','🥐','袋'],['草莓','颗','🍓','盒'],
]
const groups = [[2,6],[3,4],[4,5],[2,8],[3,7],[4,6],[5,3],[2,9],[3,6],[4,4]]
  .map(([count,size],i):ReviewQuestion => {
    const [name,unit,icon] = packs[i%packs.length]
    const total = count*size
    const product = total<10 ? '得'+cn[total] : total===10 ? '一十' : chinese(total)
    const formula = cn[Math.min(count,size)]+cn[Math.max(count,size)]+product
    const readings = (a:number,b:number) => ['乘','乘以'].map(op=>cn[a]+op+cn[b]+'等于'+chinese(total))
    return { prompt:`看图数一数，一共有多少${unit}${name}？按图填空，再写乘法算式、读法和口诀。`,
      figure:{kind:'packs',count,size,icon},fields:[
        {label:'一共有多少'+unit,answer:String(total),alternatives:[total+unit]},
        {label:'表示几个几 · 有几组',answer:String(count),alternatives:[count+'组']},
        {label:'每组有几'+unit,answer:String(size),alternatives:[size+unit]},
        {label:'乘法算式',kind:'equation',answer:`${size}×${count}=${total}`,alternatives:[`${count}×${size}=${total}`]},
        {kind:'reading',label:'算式读作（用汉字）',answer:readings(size,count)[0],alternatives:[...readings(size,count).slice(1),...readings(count,size)]},
        {label:'用到的口诀',answer:formula},
      ],explanation:`有${count}组，每组${size}${unit}，表示${count}个${size}。用口诀“${formula}”算出${total}。`,
      reminder:'读算式时要按写出的顺序读出“乘”和“等于”。口诀要把较小的数放前面。' }
  })

const sharing = [[2,6,4],[3,4,3],[4,5,5],[3,6,6],[2,8,4],[4,6,3],[3,5,5],[2,9,3],[3,8,6],[4,7,4],[5,6,5],[3,9,3]]
  .map(([count,size,people],i):ReviewQuestion => {
    const [name,unit,icon,pack] = packs[(i+1)%packs.length]
    const total = count*size
    const who = ['小天','小丽','乐乐','小明'][i%4]
    return { traps:total%(people-1)===0?{[total/(people-1)]:'漏算自己'}:undefined,prompt:`${who}买了${count}${pack}${name}，每${pack}${size}${unit}，平均分给自己和${people-1}个${i%2?'同学':'家人'}，每人能分到多少${unit}？`,
      figure:{kind:'packs',count,size,icon},fields:[problem(step('每人分到几'+unit,unit,
        step(name+'一共有多少'+unit,unit,count,'×',size),'÷',step('一共分给几人','人',people-1,'+',1)))],
      explanation:`一共有${count}×${size}＝${total}（${unit}）。加上${who}自己，有${people-1}＋1＝${people}（人）。${total}÷${people}＝${total/people}（${unit}）。`,
      reminder:'自己也分一份，别漏掉这个人。' }
  })

const drawing = [[3,5,2],[2,6,3],[4,7,1],[1,4,3],[5,3,3],[6,2,2],[2,5,4],[4,6,2]]
  .map(([circle,box,step]):ReviewQuestion => ({
    prompt:`在小旗右边${circle}厘米处画一个○，在小旗右边${box}厘米处画一个□，再在□右边${step}厘米处画一个△。把图形下面的竖线对准刻度。`,
    figure:{kind:'ruler',circle,box,triangle:box+step},
    fields:[{kind:'drawing',label:'画图',answer:`○ 在${circle}厘米，□ 在${box}厘米，△ 在${box+step}厘米。`}],
    explanation:`小旗在0刻度，最后从□的${box}厘米处向右数${step}厘米，${box}＋${step}＝${box+step}（厘米）。`,
    reminder:'最后一次从正方形开始量。屏幕上的长度以图中尺子为准。',
  }))

function equation(label:string, a:number, op:'×'|'÷', b:number, unit:string):ReviewField {
  const result = op==='×' ? a*b : a/b
  return { kind:'equation',label,work:priceMethods(step(label,unit,a,op,b)),answer:`${a}${op}${b}=${result}（${unit}）`,
    alternatives:op==='×'?[`${b}×${a}=${result}（${unit}）`]:undefined }
}
const purchases = [
  ['山楂糖葫芦','草莓糖葫芦','串',4,6,8],['巧克力冰激凌','香草冰激凌','个',6,4,3],
  ['红气球','星星气球','个',2,9,6],['牛奶面包','豆沙面包','个',3,4,6],
  ['大笔记本','小笔记本','本',8,3,4],['红豆糕','桂花糕','块',3,8,6],
  ['大风车','小风车','个',9,4,6],['草莓酸奶','芒果酸奶','杯',4,9,6],
  ['彩色卡纸','金色卡纸','张',2,8,4],['兔子贴纸','小熊贴纸','张',3,6,2],
  ['苹果汁','橙汁','杯',6,6,9],['菊花','玫瑰花','枝',3,8,4],
  ['故事书','漫画书','本',8,3,6],['奶糖','软糖','颗',2,6,3],
  ['鲜肉包','豆沙包','个',4,6,3],
] as const
const exchange = purchases.map(([a,b,unit,price,n,next],i):ReviewQuestion => {
  const who = ['小明','小红','乐乐','天天','小林'][i%5]
  const first=equation('（1）一共带了多少钱？',price,'×',n,'元')
  const second=equation(`（2）用这些钱买${b}，能买几${unit}？`,price*n,'÷',next,unit)
  second.work=[...priceMethods(step(second.label,unit,price*n,'÷',next)),step(second.label,unit,step(first.label,'元',price,'×',n),'÷',next)]
  return { prompt:`${a}${price}元一${unit}，${b}${next}元一${unit}。${who}带的钱正好能买${n}${unit}${a}。`,
    fields:[first,second],
    explanation:`先算买${n}${unit}${a}要${price*n}元。总钱数不变，每${unit}${b}要${next}元，求${price*n}元里有几个${next}。`,
    reminder:`第二步要除以${b}的单价，最后的单位是“${unit}”。` }
})

const shops = [
  ['毛笔','支','墨条','根','宣纸','份','砚台','方'],
  ['铅笔','支','直尺','把','本子','本','笔袋','个'],
  ['郁金香','枝','向日葵','枝','玫瑰','枝','花束','束'],
  ['牛奶','杯','布丁','个','蛋糕','块','面包礼盒','盒'],
  ['风筝','个','气球','个','悠悠球','个','玩具车','辆'],
]
const prices = [[6,9,8,5,6],[2,3,4,8,7],[5,3,6,4,8],[4,6,8,3,5],[8,2,5,7,4],
  [5,8,6,7,8],[3,4,5,6,5],[4,5,8,6,7],[6,5,9,4,6],[9,3,7,5,6]]
  .map(([a,b,c,n,m],i):ReviewQuestion => {
    const [x,xu,y,yu,z,zu,t,tu] = shops[i%shops.length]
    const goods = [`${x} · 每${xu}${a}元`,`${y} · 每${yu}${b}元`,`${z} · 每${zu}${c}元`,`${t} · 每${tu}？元`]
    const extra = 3+i%5
    return { prompt:'看价目表，列式解答，写清单位。',figure:{kind:'prices',goods},fields:[
      equation(`（1）有${c*n}元，能买多少${zu}${z}？`,c*n,'÷',c,zu),
      equation(`（2）买${m}${xu}${x}的钱正好能买一${tu}${t}，一${tu}${t}多少钱？`,a,'×',m,'元'),
      {kind:'open',work:'free',label:'（3）请提出一个新的乘法或除法问题，并列式解答。',answer:`例如，买${extra}${yu}${y}要多少钱？${b}×${extra}＝${b*extra}（元）。`},
    ], explanation:`先看${z}的单价，用${c*n}元除以${c}。再用${x}的单价${a}元乘${m}，得到一${tu}${t}的价钱。`,
      reminder:`第一问求数量，单位是“${zu}”。自编题要能用表里的条件解答，问题、算式和单位要对应。` }
  })

export const mathReviewId = 'g2a-math-review'
export const reviewSections = [
  ['map','看地图辨方向',maps],['length','生活中的长度估测',lengths],['grid','看图辨别错误算式',grids],
  ['animals','按要求分类',animals],['facing','面向与方向',facing],['groups','看图理解乘法',groups],
  ['share','含隐藏条件的平均分',sharing],['draw','按指定距离画图',drawing],
  ['exchange','同样的钱换购商品',exchange],['shop','看价格表解决问题',prices],
] as const

export const mathReviewBook: Book = {
  id:mathReviewId,title:'数学错题专项巩固',subject:'数学',stage:'g2a',continuous:true,pages:[],
}
const questions = new Map<string,ReviewQuestion[]>()
export const questionById = new Map<string,ReviewQuestion>()
function register(id:string,group:string,list:ReviewQuestion[],source?:ReviewQuestion['source'],topic?:number):Page {
  const page:Page={key:mathReviewId+'-'+id,group,page:mathReviewBook.pages.length+1,image:'',refs:[],sample:null,words:[],regions:[]}
  mathReviewBook.pages.push(page)
  questions.set(page.key,source?list.map((q,i)=>{
    const item:ReviewQuestion & {id:string}={...q,id:id+':'+i,source,topic:topic??q.topic,level:q.level??(source==='基础'?'基础':'变体')}
    questionById.set(item.id,item)
    return item
  }):list)
  return page
}
export const basicPages=reviewSections.map(([id,title,list],i)=>register(id,title,list,'基础',i))
export const variantPages=reviewSections.map(([id,title],i)=>register('v-'+id,title+' · 变体',variants[i],'变体',i))
export const examPages=exams.map((list,i)=>register('exam-'+(i+1),'综合试卷（'+'一二三四五六七八九十'[i]+'）',list,'试卷'))
export const variantPool=Array.from(questionById.values()).filter(q=>q.source==='变体')
export const mixedPages=['随机混合练习','薄弱题型加强','易错对比练习','推荐练习'].map((title,i)=>
  register('mix-'+i,title,variantPool))
export function mathQuestions(page:Page):ReviewQuestion[]|undefined {
  return questions.get(page.key)
}
