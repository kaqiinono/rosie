import { priceMethods, problem, step } from './math-work'
import type { ReviewField, ReviewFigure, ReviewQuestion } from './math-review'

export const skillNames = [
  ['按路线找终点','原路返回','补全方向','交换参照点','找出错误路线'],
  ['选择长度单位','估计实际长度','用身体尺估测','接近一米','米和厘米比较'],
  ['末行不足','末列不足','中间缺格','多出的方格','按算式找图','一图两式'],
  ['按形状分','按颜色分','换标准比较','从结果找标准'],
  ['判断后方','反推朝向','转身判断','面对面','生活中的方向'],
  ['加法改乘法','乘法改加法','按分组选图','口诀与算式','判断相同加数'],
  ['自己也参加','只分给别人','已经包括自己','先求总数','先求剩余','求人数'],
  ['非零起点','向左量','连续换起点','求两端距离','平移后找刻度'],
  ['直接求换购数量','反求单价','比较件数','等量换包装','钱够不够','比较总价'],
  ['补充条件','补充问题','筛选信息','判断算式','反推商品','提问并解答'],
]
const compass=['北','东','南','西']
const turn=(n:number)=>compass[(n+4)%4]
const people=[...'明红丽林军宇雨宁华兰新雪乐月安亮海晨欣冬夏'].map(n=>'小'+n)
const digits='零一二三四五六七八九'
const numberName=(n:number)=>n<10?digits[n]:(n<20?'':digits[Math.floor(n/10)])+'十'+(n%10?digits[n%10]:'')
const mnemonic=(a:number,b:number)=>digits[Math.min(a,b)]+digits[Math.max(a,b)]+(a*b<10?'得':a*b===10?'一':'')+numberName(a*b)
const field=(label:string,n:number|string,unit=''):ReviewField=>({label,answer:String(n),alternatives:unit?[n+unit]:undefined})
function equation(label:string,a:number,op:'×'|'÷',b:number,unit=''):ReviewField {
  const end='='+(op==='×'?a*b:a/b)+(unit?'（'+unit+'）':'')
  return {label,kind:'equation',work:unit?priceMethods(step(label,unit,a,op,b)):undefined,answer:a+op+b+end,alternatives:op==='×'?[b+op+a+end]:undefined}
}
function ask(prompt:string,fields:ReviewField[],explanation:string,reminder:string,figure?:ReviewFigure):ReviewQuestion {
  return {prompt,fields,explanation,reminder,figure}
}
function choose(i:number,prompt:string,options:string[],why:string,tip:string,figure?:ReviewFigure,causes?:string[]):ReviewQuestion {
  const pos=(i+Math.floor(i/3)+prompt.length+options[0].length)%3
  const choices=options.slice(1)
  choices.splice(pos,0,options[0])
  const reasons=causes?.slice()
  reasons?.splice(pos,0,'')
  return {...ask(prompt,[field('选择','ABC'[pos])],why,tip,figure),choices,reasons}
}


function sort(v:number,i:number):ReviewQuestion {
  const tip='每次只看一个分类标准，检查有没有遗漏或重复。'
  if(v<0) {
    const items=['🐦','🐕','🐠','🐘','🐝','🐬','🦅','🐄','🐟','🦋']
    const idx=items.map((_,j)=>(j+i)%10)
    return ask('把动物按平时主要的活动方式分好。',['会飞','陆地行走','水中游动'].map((label,g)=>({
      kind:'category',label,answer:idx.flatMap((n,j)=>Number('0121020120'[n])===g?[j+1]:[]).join('、')
    })),'鸟、蜜蜂和蝴蝶主要在空中飞，鱼和海豚在水里游。',tip,{kind:'animals',animals:idx.map(n=>items[n])})
  }
  const symbols=['🔴','🟥','🔵','🟦']
  const pattern=['0312123010','2230113132','3010012200','1033131022','2030201120'][i%5]
  const codes=Array.from(pattern,(_,j)=>(Number(pattern[(j+i)%10])+Math.floor(i/3))%4)
  const figure:ReviewFigure={kind:'animals',animals:codes.map(c=>symbols[c])}
  const set=(byColor:boolean,n:number)=>codes.flatMap((c,j)=>(byColor?Math.floor(c/2):c%2)===n?[j+1]:[])
  const labels=[['圆形','方形'],['红色','蓝色']]
  if(v===2) return ask('先按颜色数，再按形状数。',[field('红色有几个',set(true,0).length),field('圆形有几个',set(false,0).length)],
    '红色编号为'+set(true,0).join('、')+'。圆形编号为'+set(false,0).join('、')+'。',tip,figure)
  const color=v===1 || (v===3 && i%2===1)
  const why=labels[+color].map((s,j)=>s+'有'+set(color,j).join('、')+'号').join('，')+'。'
  if(v===3) return choose(i,`一组是${set(color,0).join('、')}号，其余为另一组。按什么分的？`,
    [color?'颜色':'形状',color?'形状':'颜色','编号的单双'],why,tip,figure)
  return ask(color?'按颜色给图形分类。':'按形状给图形分类。',labels[+color].map((label,j)=>({
    label,answer:set(color,j).join('、'),kind:'category'
  })),why,tip,figure)
}

function face(v:number,i:number):ReviewQuestion {
  const d=i%4, s=i%3===1?-1:1, side=s===1?'右':'左', name=people[i]
  const [prompt,result]=([
    [`${name}面朝${turn(d)}，背后是什么方向？`,d+2],
    [`${name}的${side}手边是${turn(d+s)}，他面朝哪个方向？`,d],
    [`${name}面朝${turn(d)}，向${side}转一次，现在面朝哪个方向？`,d+s],
    [`${name}面朝${turn(d)}，老师和他面对面。老师面朝哪个方向？`,d+2],
    [`${name}面向${i%2?'太阳落下':'太阳升起'}的方向，${side}手边是什么方向？`,(i%2?3:1)+s],
    [`${name}面朝${turn(d)}读公告栏，${side}手边是什么方向？`,d+s],
  ] as const)[v<0?5:v]
  const answer=turn(result)
  const why=v===1?`面向${answer}时，${side}手正好指向${turn(d+s)}。`:
    v===0||v===3?`${answer}与${turn(d)}相反。`:`面朝${v===4?(i%2?'西':'东'):turn(d)}，向${side}是${answer}。`
  return ask(prompt,[{label:'方向',answer,options:compass,alternatives:['面','边','方'].map(t=>answer+t)}],why,'把自己想成题中的人，再判断左右。')
}

function group(v:number,i:number):ReviewQuestion {
  const [b,size]=[[3,4],[2,6],[5,3],[4,7],[6,5],[4,2],[3,7],[6,4],[7,5],
    [3,6],[4,5],[5,8],[6,7],[7,8],[3,8],[4,8],[2,8],[5,7]][i]
  const sum=Array(b).fill(size).join('+')
  const product=size*b
  const formula=mnemonic(size,b)
  const why=`${b}个${size}相加是${product}，用口诀“${formula}”。`
  const tip='数一数有几组，再看看每组是不是同样多。'
  const figure:ReviewFigure={kind:'packs',size,count:b,icon:['🍓','🥝','🍒','🍋','🍑'][i%5]}
  if(v===0) return ask(`把 ${sum} 改写成乘法算式并算出结果。`,[equation('乘法算式',size,'×',b)],why,tip)
  if(v===1) return ask(`把 ${size}×${b} 按${b}个${size}改写成连加算式，写出得数。`,[{label:'连加算式',kind:'equation',answer:sum+'='+product}],why,tip)
  if(v===2) {
    const sets=[[b,size],[size,b],[b,size+1]].map(([count,n])=>Array<string>(count).fill('1'.repeat(n)))
    const order=[[0,2,1],[2,1,0],[1,0,2]][i%3]
    return choose(i,`每行看成一组，哪幅图表示${b}个${size}？`,order.map((_,j)=>'图'+(order.indexOf(j)+1)),why,tip,
      {kind:'panels',sets:order.map(j=>sets[j])},['组数与每组数量颠倒','每组多数一个'])
  }
  if(v===3) return ask(`根据“${formula}”写出四道算式。`,[
    {...equation('以'+size+'开头的乘法',size,'×',b),alternatives:[]},
    {...equation('以'+b+'开头的乘法',b,'×',size),alternatives:[]},
    equation('除数是'+size,product,'÷',size),equation('除数是'+b,product,'÷',b)
  ],why,'除法用积除以一个乘数。')
  if(v===4) return choose(i,`哪一个加法可以直接改写为${b}个${size}相加的乘法？`,
    [sum,sum+'+1',sum.slice(0,-1)+(size-1)],why,tip,undefined,['多算一个加数','加数不同'])
  return ask('看水果图，每个框是一组。填空并写出算式、读法和口诀。',[
    field('几组',b),field('每组几个',size),equation('乘法算式',size,'×',b),
    {label:'读作（汉字）',kind:'reading',answer:digits[size]+'乘'+digits[b]+'等于'+numberName(product),
      alternatives:[size,b].flatMap((n,j)=>['乘','乘以'].map(op=>digits[n]+op+digits[j?size:b]+'等于'+numberName(product)))},
    field('口诀',formula)
  ],why,tip,figure)
}

const batches=[[12,3,4],[20,4,5],[30,5,6],[42,6,7],[56,7,8],[18,3,6],[24,4,6],[36,6,6],
  [32,4,8],[28,4,7],[45,5,9],[40,5,8],[21,3,7],[54,6,9],[48,6,8],[63,7,9],[72,8,9],[16,4,4]]
function share(v:number,i:number):ReviewQuestion {
  const [n,p,b]=v===0&&i>=5?[24,3,8]:batches[i], name=people[i], extra=2+i%5
  const item=['糖果','弹珠','红枣','葡萄','花生'][i%5]
  const tip='先判断谁参加分配，再看求每人几颗还是一共有几人。'
  const total=`${name}有${n}颗${item}，`
  const count=v===0?p+1:p
  if(v===5) return ask(total+`每人分${b}颗，正好分完。`,[problem(step('分给几人','人',n,'÷',b))],
    `每${b}颗一份，${n}÷${b}＝${p}（人）。`,tip)
  const pack=[[2,6],[5,4],[6,5],[7,6],[8,7],[2,9],[3,8],[4,9]][i]??[b,p]
  const intro=v===3||v<0 ? `${name}买了${pack[0]}袋${item}，每袋${pack[1]}颗，`:
    v===4?`${name}有${n+extra}颗${item}，先拿走${extra}颗，剩下的`:total
  const relation=v===0?`平均分给自己和${p}名同学`:
    v===1?`全部平均分给${p}名同学，自己不留`:
    v===2?`包括${name}在内共${p}名同学平均分`:
    v<0?`平均分给自己和${p-1}名伙伴`:`平均分给${p}个人`
  const why=v===3||v<0?`${pack[0]}×${pack[1]}＝${n}（颗）。`:v===4?`${n+extra}－${extra}＝${n}（颗）。`:''
  const quantity=v===3||v<0?step('一共有多少颗','颗',pack[0],'×',pack[1]):
    v===4?step('还剩多少颗','颗',n+extra,'-',extra):n
  const peopleCount=v===0||v<0?step('一共分给几人','人',count-1,'+',1):count
  return {...ask(intro+relation+'，每人分到多少颗？',[problem(step('每人几颗','颗',quantity,'÷',peopleCount))],
    why+`共${count}人分，${n}÷${count}＝${n/count}（颗）。`,tip),
    traps:v===0?{[b]:'漏算自己'}:v===1||v===2?{[n/(p+1)]:'多算一人'}:undefined}
}

function measure(v:number,i:number):ReviewQuestion {
  const a=1+i%4, b=2+(i*3+Math.floor(i/4))%5,end=a+b
  const tip='看清起点和方向。两端的刻度相减才是长度。'
  if(v===3||v===4) {
    const move=v===4
    return {...ask(move?`把图中长${b}厘米的纸条向右移，左端对准刻度${a}。`:'图中纸条有多长？',
      [field(move?'移动后右端对准刻度几':'长度（厘米）',move?end:b,move?'':'厘米')],
      move?`新起点加长度，${a}＋${b}＝${end}。`:`${end}－${a}＝${b}（厘米）。`,tip,
      {kind:'strip',from:move?0:a,to:move?b:end}),traps:{[move?b:end]:'忽略起点刻度'}}
  }
  const origin=v===1?9:v===0?a:0
  const circle=v===1?8-i%3:origin+1+i%3
  const box=v===1?circle-1-i%2:circle+1+(i%2)
  const triangle=v===1?box-1-Math.floor(i/6):Math.min(10,box+1+Math.floor(i/6))
  const side=v===1?'左':'右'
  const prompt=`从小旗往${side}${Math.abs(circle-origin)}厘米画○，从${v===2?'○':'小旗'}往${side}${Math.abs(box-(v===2?circle:origin))}厘米画□，从□往${side}${Math.abs(triangle-box)}厘米画△。`
  return ask(people[i]+'在尺上插了小旗。'+prompt,[{kind:'drawing',label:'画图',answer:`○在${circle}，□在${box}，△在${triangle}。`}],
    `从刻度${origin}开始，向${side}数。最后一次从${box}量到${triangle}。`,tip,{kind:'ruler',origin,circle,box,triangle})
}

function route(v:number,i:number):ReviewQuestion {
  const names=['校门','操场','水池','书屋','礼堂','食堂','花坛','球场','画室']
  const places=names.map((_,k)=>names[(i+[1,2,4,5,7,8][Math.floor(i/3)]*k)%9])
  const d=i%4,e=(d+(i%3===1?3:1))%4
  const start=places[4-[-3,1,3,-1][d]],mid=places[4],end=places[4+[-3,1,3,-1][e]]
  const fig:ReviewFigure={kind:'map',places}
  const tip='上北下南，左西右东。每走完一段，从新位置往下看。'
  const path=`从${start}向${turn(d)}走一段到${mid}，再向${turn(e)}走一段到${end}。`
  const way=(a:number,b:number)=>`先向${turn(a)}，再向${turn(b)}`
  const dir=(label:string,n:number)=>({...field(label,turn(n)),options:compass,alternatives:['面','方','边'].map(t=>turn(n)+t)})
  if(v===0) return ask(`从${start}出发，每段走到相邻地点，${way(d,e)}。`,[{...field('终点在哪里',end),options:places}],path,tip,fig)
  if(v===1) return choose(i,path+'原路返回时怎么走？',[way(e+2,d+2),way(d,e),way(d+2,e+2)],
    `先从${end}向${turn(e+2)}回到${mid}，再向${turn(d+2)}回到${start}。`,tip,fig,['照搬去程','返程顺序颠倒'])
  if(v===2) return ask(`从${start}经过${mid}去${end}，填出每段的方向。`,[dir(start+'到'+mid,d),dir(mid+'到'+end,e)],path,tip,fig)
  if(v===3) return ask(`${mid}在${start}的${turn(d)}面。交换两个地点再判断。`,
    [dir(start+'在'+mid+'的哪一面',d+2)],`从${mid}看，${start}在${turn(d+2)}面。`,tip,fig)
  if(v===4) return choose(i,`从${mid}出发，哪句话说错了？`,
    [`向${turn(d)}走一段到${start}。`,`向${turn(e)}走一段到${end}。`,`向${turn(d+2)}走一段到${start}。`],
    `${start}在${mid}的${turn(d+2)}面。`,tip,fig)
  return choose(i,`从${start}经过${mid}到${end}，怎么走？`,[way(d,e),way(d+2,e),way(d,e+2)],path,tip,fig,['第一段方向相反','第二段方向相反'])
}

const measures=[
  ['新粉笔长',8],['教室门高',2],['筷子长',25],['小汽车长',4],['儿童牙刷长',15],
  ['橡皮长',4],['操场直跑道长',60],['硬币宽',2],['跳绳长',2],['明信片长',15],
  ['大树高',6],['课桌高',70],['旗杆高',12],['香皂长',9],['一层楼高',3],
  ['书签长',12],['大巴车长',10],['饭勺长',18],
] as const
function lengthQuestion(v:number,i:number) {
  const [item,n]=measures[i]
  const unit=[1,3,6,8,10,12,14,16].includes(i)?'米':'厘米'
  const tip='想想手指的宽度和米尺的长度，再判断。'
  const why=`${item}约${n}${unit}。`
  if(v===0) return ask(`${item}约${n}（　）。填米或厘米。`,[{...field('单位',unit),options:['米','厘米']}],why,tip)
  if(v===1) return choose(i,item+'约多少？',[n+unit,n*10+unit,(n>5?1:45)+unit],why,tip)
  if(v===2) {
    const a=5+i%5,b=3+i%4
    return ask(`${people[i]}的手掌宽约${a}厘米。一本画册长约${b}个手掌宽，大约长多少厘米？`,
      [problem(step('画册大约长多少厘米','厘米',a,'×',b))],`${b}个${a}厘米合起来是${a*b}厘米。`,'一个手掌有多宽，要看题中的条件。')
  }
  if(v===3) {
    const a=96-i%4
    return choose(i,`${people[i]}量了三条彩带。哪条最接近1米？`,[a+'厘米',25+i+'厘米',130+i+'厘米'],
      `1米是100厘米。${a}厘米只差${100-a}厘米。`,'长一点、短一点都要看相差多少。')
  }
  if(v===4) return choose(i,`${people[i]}选绳子，哪根最长？`,[101+i+'厘米','1米',94-i+'厘米'],
    `${101+i}厘米比1米多${i+1}厘米。`,'比较前先统一单位。')
  return choose(i,'哪一种长度说法不合理？',[item+'约'+n+(unit==='米'?'厘米':'米'),'一张床长约2米','一粒花生长约2厘米'],why,tip)
}

function grid(v:number,i:number):ReviewQuestion {
  const w=5+i%5,h=3+Math.floor(i/5),k=1+i%2
  const rows=Array.from({length:h},()=> '1'.repeat(w))
  const tip='分清已有的格数和补上的格数。'
  const figure=(cells:string[]):ReviewFigure=>({kind:'cells',cells})
  if(v===4) {
    const sets=[k,k+1,k+2].map(g=>[...rows,'1'.repeat(w-g)+'0'.repeat(g)])
    const order=[[0,2,1],[2,1,0],[1,0,2]][i%3]
    return choose(i,'哪幅图可以用 '+w+'×'+(h+1)+'－'+k+' 表示？',order.map((_,j)=>'图'+(order.indexOf(j)+1)),
      `每行${w}格，共${h+1}行，最后一行缺${k}格。`,tip,{kind:'panels',sets:order.map(j=>sets[j])})
  }
  if(v===2) {
    for(let j=1;j<=k;j++) rows[j]=rows[j].slice(0,2)+'0'+rows[j].slice(3)
    return choose(i,'补齐中间空缺后再算，哪道算式正确？',[`${w}×${h}－${k}`,`${w}×${h}＋${k}`,`${w}×${h-1}`],
      `补齐后有${w*h}格，减去空缺的${k}格。`,tip,figure(rows),['补齐后误加','多减一整行'])
  }
  const tail=v===3?2+i%2:k
  const all=[...rows,'1'.repeat(tail)+'0'.repeat(w-tail)]
  const cells=v===1?Array.from({length:w},(_,j)=>all.map(row=>row[j]).join('')):all
  const full=`${w}×${h}＋${tail}`,fill=`${w}×${h+1}－${w-tail}`
  const why=`${h}个${w}再加${tail}，共${w*h+tail}格。${full}和${fill}都可以。`
  if(v===5) return ask('看图，用乘加、乘减两种方法补全算式。',
    [field(`${w}×${h}＋（　）`,tail),field(`${w}×${h+1}－（　）`,w-tail)],why,tip,figure(all))
  if(v===3) return ask('把下方多出的方格也算进去。',[field('一共多少格',w*h+tail,'格')],why,tip,figure([...rows,'0'.repeat(w-tail)+'1'.repeat(tail)]))
  return choose(i,'算小方格的总数，哪道算式错了？',[`${w}×${h+1}－${tail}`,full,fill],why,tip,figure(cells))
}

const swaps=[[4,6,3],[6,5,5],[3,8,6],[5,8,8],[7,6,6],[8,6,6],[4,9,6],[3,6,2],[5,6,6],
  [9,4,6],[6,8,8],[8,5,5],[3,4,2],[6,7,7],[2,9,3],[6,3,2],[8,3,6],[9,6,6]]
function swap(v:number,i:number) {
  const [a,n,b]=swaps[i],total=a*n,m=total/b,name=people[i]
  const left=['牛奶','苹果汁','豆浆','绿茶','酸奶'][i%5],right=['豆浆','绿茶','牛奶','酸奶','苹果汁'][i%5]
  const tip='先找出不变的总钱数。求杯数要除以每杯的价钱。'
  const intro=`${name}带的钱正好买${n}杯${left}，每杯${a}元。`
  const prompt=intro+`${right}每杯${b}元。`
  const why=`一共有${a}×${n}＝${total}（元），可以买${total}÷${b}＝${m}（杯）${right}。`
  const money=step('一共带了多少钱','元',a,'×',n)
  const cups=step('能买几杯'+right,'杯',money,'÷',b)
  if(v===1) return ask(intro+`这些钱也正好买${m}杯${right}。`,[{...equation(right+'每杯多少元？',total,'÷',m,'元'),work:[step(right+'每杯多少元？','元',money,'÷',m)]}],
    `总价是${total}元，平均分成${m}份，每份${b}元。`,'求单价要用总价除以杯数。')
  if(v===2) return ask(prompt+'全部改买'+right+'，两种买法相差几杯？',[problem(step('相差几杯','杯',n>=m?n:cups,'-',n>=m?cups:n))],
    why+`两种买法相差${Math.abs(n-m)}杯。`,tip)
  if(v===3) return ask(`${name}把鲜花每束扎${a}枝，正好扎${n}束。如果每束扎${b}枝，能扎多少束？`,
    [problem(step('能扎几束','束',step('一共有几枝花','枝',a,'×',n),'÷',b))],`鲜花共有${total}枝，每${b}枝一束，能扎${m}束。`,'重新扎花，花的总枝数不变。')
  if(v===4||v===5) {
    const count=m+(i%2===0||m===9?-1:1),cost=count*b
    const newCost=step('改买后要多少钱','元',count,'×',b)
    const difference=step('两种买法相差几元','元',total>=cost?money:newCost,'-',total>=cost?newCost:money)
    return ask(prompt+`如果改买${count}杯${right}，`,v===4?
      [{...field('钱够吗？',cost<=total?'够':'不够'),options:['够','不够'],work:[{...difference,compare:true}]}]:
      [problem(difference)],
      `原来要${total}元，改买后要${cost}元，相差${Math.abs(total-cost)}元。`,'分开算出两种买法的总价再比较。')
  }
  const fields=v<0?[equation('一共带了多少钱？',a,'×',n,'元'),
    {...equation(cups.label,total,'÷',b,'杯'),work:[...priceMethods(step(cups.label,'杯',total,'÷',b)),cups]}]:[problem(cups)]
  return ask(prompt,fields,why,tip)
}

function shop(v:number,i:number) {
  const [x,y,z]=[['画笔','剪刀','相册'],['书签','画册','笔袋'],['面包','蛋糕','果汁'],['皮球','风车','拼图']][i%4]
  const a=2+i%3,b=a+2,c=b+2,n=3+Math.floor(i/3),money=c*n
  const fig:ReviewFigure={kind:'prices',goods:[x+' · '+a+'元',y+' · '+b+'元',z+' · '+c+'元','贴纸 · 1元']}
  if(v<0) fig.goods[3]='礼盒 · ？元'
  const tip='价目表标的是每件的价钱。先看问什么，再选有用的条件。'
  const name=people[i],why=`${z}每件${c}元，${money}÷${c}＝${n}（件）。`
  if(v===0) return choose(i,`要算${name}买${x}一共花了多少钱，还需要知道什么？`,
    [`买了几件${x}`,`买了几件${y}`,'带了多少钱'],`用${a}元乘购买数量。`,tip,fig)
  if(v===1) return choose(i,`${name}买了${n}件${y}，根据已知条件能回答哪个问题？`,
    ['买这些'+y+'共花多少钱？','付钱后还剩多少钱？','店里还剩几件'+y+'？'],`${b}×${n}＝${b*n}（元）。`,tip,fig)
  if(v===2) return ask(`${name}昨天买了${n+1}件${x}，今天带${money}元，只买${z}。`,
    [equation('今天能买几件？',money,'÷',c,'件')],why,tip,fig)
  if(v===3) return choose(i,`${name}用${money}元只买${z}，可以正好买几件？选算式。`,
    [money+'÷'+c,money+'÷'+a,money+'－'+c],why,tip,fig,['选错商品单价','把求件数当作找零'])
  if(v===4) return choose(i,`${name}买了${n}件相同的商品，正好花了${money}元，买的是什么？`,
    [z,x,y],`${money}÷${n}＝${c}（元），对应${z}。`,tip,fig)
  const fields:ReviewField[]=[equation(`${money}元能买几件${z}？`,money,'÷',c,'件')]
  if(v<0) fields.push(equation(`买${n}件${x}的钱正好能买一个礼盒。一个礼盒多少钱？`,a,'×',n,'元'))
  fields.push({kind:'open',work:'free',label:'再提一个乘法或除法问题，并列式解答。',answer:`例如，买${n}件${y}要多少钱？${b}×${n}＝${b*n}（元）。`})
  return ask('看价目表列式解答，写清单位。',fields,why+(v<0?'买礼盒的钱是 '+a+'×'+n+'＝'+a*n+'（元）。':''),tip,fig)
}

const makers=[route,lengthQuestion,grid,sort,face,group,share,measure,swap,shop]
export const variants=skillNames.map((skills,topic)=>{
  const questions:ReviewQuestion[]=[]
  // 同一变体的五个样例分散在五轮，按固定顺序保存。
  for(let i=0;i<5;i++) for(let j=0;j<skills.length;j++) {
    const skill=(j*(skills.length-1)+i*2+topic)%skills.length
    const sample=(i+skill*2)%5
    questions.push({...makers[topic](skill,sample),skill,sample})
  }
  return questions
})
// 每行依次指定十项题型，-1 为原型。最后两道从不同的专项取加强题。
const plans=[
  [-1,-1,0,-1,-1,-1,1,-1,-1,-1],
  [-1,0,-1,-1,-1,0,-1,-1,-1,-1],
  [0,-1,-1,1,-1,-1,2,-1,0,-1],
  [-1,-1,2,0,2,-1,-1,3,-1,-1],
  [1,-1,-1,-1,1,2,-1,-1,1,4],
  [-1,3,-1,2,-1,-1,4,0,-1,2],
  [2,-1,5,-1,-1,3,5,-1,2,3],
  [-1,4,1,3,3,-1,-1,1,-1,0],
  [4,-1,-1,1,4,-1,0,4,3,-1],
  [3,2,4,-1,-1,1,-1,2,-1,5],
]
const extras=[
  [[0,2],[7,3]],[[2,3],[6,2]],[[9,0],[4,0]],[[5,2],[7,4]],[[6,5],[2,4]],
  [[8,1],[9,1]],[[0,1],[8,4]],[[6,4],[7,2]],[[5,3],[9,4]],[[2,5],[8,5]],
]
export const exams=plans.map((row,paper)=>{
  const tasks=[...row.map((skill,topic)=>[topic,skill]),...extras[paper]]
  const questions=tasks.map(([topic,skill],j):ReviewQuestion=>({
    ...makers[topic](skill,j<10?paper+5:paper+8),topic,skill:skill<0?undefined:skill,
    level:skill<0?'基础':j>=12-(paper<4?0:paper<6?1:2)?'提升':'变体',
  }))
  const rank=(q:ReviewQuestion)=>q.choices?0:q.figure?.kind==='ruler'?2:(q.topic??0)>=6?3:1
  return questions.sort((a,b)=>rank(a)-rank(b))
})
