import type { Problem, ProblemSet } from '@rosie/core'

export const LESSON_TIP = '先检查图形是否连通，再数奇点。移动火柴时，先找可保留的部分。'

export const LESSON_SUMMARY = [
  '一条线经过一个点时，通常一进一出。与奇数条线相连的点叫奇点。',
  '连通图没有奇点时可以从任一点出发回到原点。有两个奇点时，从一个奇点出发到另一个。',
  '连通图有超过两个奇点时，最少笔数是奇点数量除以二。不连通的图形先分开计算。',
  '在线的两个端点添掉一条线，会改变端点的奇偶性。改线后仍要检查各部分是否连通。',
  '摆火柴图形可以保留共用的边。改写算式后逐个检查数字、符号和算式结果。',
]

export const PROBLEM_TYPES = [
  { tag: 'trail', label: '奇点与一笔画', icon: '✍️', desc: '先检查连通，再数奇点。', example: '判断哪个图形能一笔画' },
  { tag: 'strokes', label: '最少笔数', icon: '🖊️', desc: '一笔最多承担两个奇点。', example: '四个奇点至少画两笔' },
  { tag: 'modify', label: '添线与去线', icon: '✂️', desc: '改变两点连接的线数，检查图形是否仍然连通。', example: '去掉一条线让图形能一笔画' },
  { tag: 'route', label: '路线与出入口', icon: '🧭', desc: '两处奇点可以作为起点和终点。', example: '为公园安排出入口' },
  { tag: 'distance', label: '路线长短', icon: '🚶', desc: '计算每条路的长度，再判断哪些路要去掉或补走。', example: '沿木箱的棱最多爬多远' },
  { tag: 'shape', label: '拼摆图形', icon: '🧩', desc: '找能保留或共用的边，检查火柴数和图形总数。', example: '移动四根拼成井字' },
  { tag: 'equation', label: '火柴棒算式', icon: '🔢', desc: '移动一根后重新核对数字、符号与等式。', example: '移动加号的一根变成正确算式' },
] as const

export const TAG_STYLE: Record<string, string> = {
  trail: 'bg-sky-50 text-sky-800',
  strokes: 'bg-indigo-50 text-indigo-800',
  modify: 'bg-emerald-50 text-emerald-800',
  route: 'bg-amber-50 text-amber-800',
  distance: 'bg-orange-50 text-orange-800',
  shape: 'bg-violet-50 text-violet-800',
  equation: 'bg-pink-50 text-pink-800',
}

type ProblemTag = (typeof PROBLEM_TYPES)[number]['tag']
const TAG_LABELS = Object.fromEntries(PROBLEM_TYPES.map(({ tag, label }) => [tag, label]))

function makeProblem(problem: Omit<Problem, 'type' | 'tagLabel'> & { tag: ProblemTag }): Problem {
  return { ...problem, type: 'none', requiresFigure: true, tagLabel: TAG_LABELS[problem.tag] }
}

const PRETEST: Problem[] = [
  makeProblem({
    id: '2-11-P1', title: '课前测1 · 判断能否一笔画', tag: 'trail', difficulty: 1,
    text: '下列各图能否一笔画？请在可以一笔画的图下面打“√”。',
    analysis: ['第一、第二幅可以，第三幅不可以。第一幅有两个奇点，第二幅没有奇点，第三幅有四个奇点。'],
    finalQ: '图（1）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '',
    additionalQuestions: [
      { finalQ: '图（2）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '' },
      { finalQ: '图（3）能一笔画吗？（能填1，不能填0）', finalAns: 0, finalUnit: '' },
    ],
  }),
  makeProblem({
    id: '2-11-P2', title: '课前测2 · 找一笔画的起点和终点', tag: 'trail', difficulty: 2,
    text: '下面哪些图形可以一笔画出？能一笔画出的图形的起点和终点各在哪里？请在图中标出来。',
    analysis: ['两幅都可以。左图全是偶点，可从任意一点出发回到原处。右图以长方形左边接到梯形竖边的两个交点为起点、终点，可以互换。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-P3', title: '课前测3 · 添一条线', tag: 'modify', difficulty: 2,
    text: '下面的图形都不能一笔画出，请你分别在每个图中添加一条线，使它们都能一笔画出。',
    analysis: ['每图找四个奇点。在任意两个不相邻的奇点之间加一条不产生新奇点的线，留下两个奇点可作起点和终点。左图可连上边中间点与右下角。右图可连左下角与右侧边中点。新线穿过旧线形成四路交叉时，交点为偶点。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-P4', title: '课前测4 · 去一条线', tag: 'modify', difficulty: 2,
    text: '请你在下图的两个图形中各去掉一条线，使它们都能够一笔画出。',
    analysis: ['左图去掉最上方的横线。右图去掉连接圆上最高点和最低点的竖直直径。两个端点各减少一条边，中间若有交点则同时减少两段，最后各剩两个奇点。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-P5', title: '课前测5 · 最少要画几笔', tag: 'strokes', difficulty: 2,
    text: '观察下列各图，要求画过的线段不能重复画，那么最少需要几笔才能画成？',
    analysis: ['左图有十个奇点，10÷2＝5（笔）。右图有四个奇点，4÷2＝2（笔）。'],
    finalQ: '左图最少几笔？', finalAns: 5, finalUnit: '笔',
    additionalQuestions: [
      { finalQ: '右图最少几笔？', finalAns: 2, finalUnit: '笔' },
    ],
  }),
]

const LESSON: Problem[] = [
  makeProblem({
    id: '2-11-L1', title: '例题1 · 判断哪些图形可以一笔画', tag: 'trail', difficulty: 1,
    text: '请你试一试下面的图，哪个可以一笔画出来？',
    analysis: ['图（2）和图（3）各自连通且没有奇点。图（1）的内外圆不相连；图（4）的各部分不全连通。'],
    finalQ: '图（1）能一笔画吗？（能填1，不能填0）', finalAns: 0, finalUnit: '',
    additionalQuestions: [
      { finalQ: '图（2）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '' },
      { finalQ: '图（3）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '' },
      { finalQ: '图（4）能一笔画吗？（能填1，不能填0）', finalAns: 0, finalUnit: '' },
    ],
  }),
  makeProblem({
    id: '2-11-L1-1', title: '例题1练一练 · 判断三个图形能否一笔画', tag: 'trail', difficulty: 2,
    text: '下面的图形能一笔画出来吗？快来试一试吧！',
    analysis: ['图（1）有六个奇点，图（2）有四个奇点，图（3）有两个奇点。只有图（3）能一笔画。'],
    finalQ: '图（1）能一笔画吗？（能填1，不能填0）', finalAns: 0, finalUnit: '',
    additionalQuestions: [
      { finalQ: '图（2）能一笔画吗？（能填1，不能填0）', finalAns: 0, finalUnit: '' },
      { finalQ: '图（3）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '' },
    ],
  }),
  makeProblem({
    id: '2-11-L2', title: '例题2 · 判断并标出一笔画法', tag: 'trail', difficulty: 2,
    text: '下列各图可以一笔画出吗？如果可以，请标注出画法。',
    analysis: ['图（1）外圆与横、竖直线的四个连接点为奇点，不能一笔画。图（2）、（3）各有两个奇点，各从一个奇点出发，沿未画的线走到另一个。图（2）的奇点是矩形右上角和内部两条斜线汇聚在下边的位置。图（3）的奇点是左上连接点、右尖点，可从左上出发。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L2-1', title: '例题2练一练 · 奇点的个数', tag: 'trail', difficulty: 2,
    text: '下面的图形各有多少个奇点？你能一笔画出这些图形吗？',
    analysis: ['图（1）有四个奇点，不能一笔画。图（2）有两个奇点，从竖线的一端出发走到另一端。图（3）没有奇点，从任一点出发并回到原处。'],
    finalQ: '图（1）有几个奇点？', finalAns: 4, finalUnit: '个',
    additionalQuestions: [
      { finalQ: '图（1）能一笔画吗？（能填1，不能填0）', finalAns: 0, finalUnit: '' },
      { finalQ: '图（2）有几个奇点？', finalAns: 2, finalUnit: '个' },
      { finalQ: '图（2）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '' },
      { finalQ: '图（3）有几个奇点？', finalAns: 0, finalUnit: '个' },
      { finalQ: '图（3）能一笔画吗？（能填1，不能填0）', finalAns: 1, finalUnit: '' },
    ],
  }),
  makeProblem({
    id: '2-11-L3', title: '例题3 · 公园出入口', tag: 'route', difficulty: 2,
    text: '如图是一个公园的平面图，要使游客走遍每条路且不重复，出入口应设在哪里？',
    analysis: ['A、C 两点各连接三条路，是全图的两个奇点。出入口分别设在 A 和 C，可以交换。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L4', title: '例题4 · 看图数最少笔数', tag: 'strokes', difficulty: 2,
    text: '观察下面的图，至少要用几笔画成？',
    analysis: ['三幅图分别有 8、2、6 个奇点。每一笔最多承担两个奇点，因此分别是 4、1、3 笔。'],
    finalQ: '图（1）最少几笔？', finalAns: 4, finalUnit: '笔',
    additionalQuestions: [
      { finalQ: '图（2）最少几笔？', finalAns: 1, finalUnit: '笔' },
      { finalQ: '图（3）最少几笔？', finalAns: 3, finalUnit: '笔' },
    ],
  }),
  makeProblem({
    id: '2-11-L5', title: '例题5 · 三幅图的最少笔数', tag: 'strokes', difficulty: 3,
    text: '下面的图形中最少可以几笔画出？',
    analysis: ['从左到右分别有 4、6、6 个奇点，最少分别是 2、3、3 笔。'],
    finalQ: '图（1）最少几笔？', finalAns: 2, finalUnit: '笔',
    additionalQuestions: [
      { finalQ: '图（2）最少几笔？', finalAns: 3, finalUnit: '笔' },
      { finalQ: '图（3）最少几笔？', finalAns: 3, finalUnit: '笔' },
    ],
  }),
  makeProblem({
    id: '2-11-L6', title: '例题6 · 小白鼠穿房间', tag: 'route', difficulty: 3,
    text: '科学家用小白鼠做实验，试图让它不重复地穿过下图中每一个相邻的房间。小白鼠从 C 点出发。你能很快就看出小白鼠应走的路线吗？请你绘出它所走的路线图。',
    analysis: ['把图上的门道作为路线要穿过的位置。从 C 出发，每次选还未通过的门道。参考图的蓝线给出一条走法，最后到达 F。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L7', title: '例题7 · 给房子去掉两条线', tag: 'modify', difficulty: 3,
    text: '纳纳画了一个房子，约约说：“我只要去掉两条线，你这幅图就可以一笔画出啦。”纳纳却不知道怎么改，请你帮帮纳纳，去掉两条线使这个房子能一笔画出。',
    analysis: ['选择两条各连接两个奇点的线，去掉后图仍连通。可以去掉屋顶的 B—J 和门底的 G—F，剩下的两个奇点 I、E 作起终点。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L8', title: '例题8 · 移动小鱼的头', tag: 'shape', difficulty: 3,
    text: '下面是由 8 根火柴棒摆成的小鱼。<br>（1）请你移动两根火柴棒使“小鱼”变成头朝上。<br>（2）请你移动三根火柴棒，使“小鱼”变成头朝右。',
    analysis: ['保留鱼身轮廓中能够共用的棒，把需要改方向的鱼尾和边移到另一侧。分别对照参考图的两种摆法，每问从原图出发。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L9', title: '例题9 · 三个三角形变五个', tag: 'shape', difficulty: 3,
    text: '先用火柴棒摆出下面 3 个三角形，然后移动 3 根火柴棒，使它变成 5 个三角形。',
    analysis: ['移走下方倒三角形的三根外伸火柴，在上方拼出一个新的小三角形，得到四个小三角形和一个由它们组成的大三角形。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L10', title: '例题10 · 四个正方形重新排列', tag: 'shape', difficulty: 3,
    text: '用 16 根火柴棒摆成 4 个正方形，移动 4 根火柴后，还可以摆成 4 个正方形，应该怎样摆？摆成 5 个正方形，应该怎样摆？',
    analysis: ['两问均保留左边三个正方形，并移走最右边正方形的四根。第（1）问用这四根在第三个正方形另一侧拼出一个新的正方形，只共用一个顶点。第（2）问利用已有边，用四根拼出两个与原正方形各共用两条边的小正方形。见题解图。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L11', title: '例题11 · 五个正方形的两种变化', tag: 'shape', difficulty: 3,
    text: '下面是用 12 根火柴棒摆成的 5 个正方形。<br>（1）拿去 2 根火柴棒，将原图变成 2 个正方形。<br>（2）移动 3 根火柴棒，使原图变成 3 个相同正方形。',
    analysis: ['第（1）问可拿掉中心向上、向左的两根，留下外框和右下的小正方形。第（2）问可按参考图移动三根，使右上、左下与右侧新拼的小正方形大小相同。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L12', title: '例题12 · 六边形变三个三角形', tag: 'shape', difficulty: 4,
    text: '在下图中移动 4 根火柴棒，使它变成 3 个三角形，并且这 3 个三角形的面积之和与原来的六边形面积相同。',
    analysis: ['把六边形视为六个小正三角形。保留上方两个小三角形，利用中心向下的两条边延伸，并用移出的火柴拼出边长为两根的一个大正三角形。面积合计是 1＋1＋4＝6 个小三角形。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L13', title: '例题13 · 拼成井字', tag: 'shape', difficulty: 3,
    text: '移动 4 根火柴棒，将下图变为“井”字。',
    analysis: ['保留中间方格和连到它的四条边，将外侧两个方格远离中间的四根搬到四条直线另一端，使每条直线各有三根。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L14', title: '例题14 · 移一根改正等式', tag: 'equation', difficulty: 3,
    text: '移动一根火柴，使下面的等式成立。原式是 14＋7−1−4＋1＝11。',
    analysis: ['把 7 前加号的竖棒移到 4 前的减号，得到 14−7−1＋4＋1＝11。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L15a', title: '例题15a · 添去一根改正加法', tag: 'equation', difficulty: 2,
    text: '下面是用火柴棒摆成的错误算式 17＋3＝14。请去掉或添加 1 根火柴棒，使算式成立。',
    analysis: ['去掉加号的竖棒，得到 17−3＝14。也可以去掉 7 的顶部横棒，得到 11＋3＝14。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L15b', title: '例题15b · 添去一根改正减法', tag: 'equation', difficulty: 2,
    text: '下面是用火柴棒摆成的错误算式 15−13＝6。请去掉或添加 1 根火柴棒，使算式成立。',
    analysis: ['在 5 的右上补一根，5 变为 9，得到 19−13＝6。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L15c', title: '例题15c · 添去一根改正乘法', tag: 'equation', difficulty: 2,
    text: '下面是用火柴棒摆成的错误算式 13×4＝53。请去掉或添加 1 根火柴棒，使算式成立。',
    analysis: ['去掉右侧末位数字的右下短棒，使它变成 2，得到 13×4＝52。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L16a', title: '例题16a · 移一根改正带零等式', tag: 'equation', difficulty: 3,
    text: '原式为 17＋7＝7−7。只移动 1 根火柴棒，使它变为正确的算式。',
    analysis: ['可移走左端代表 1 的竖棒，将它补到右侧减号上，得到 7＋7＝7＋7。也可移走左侧加号的竖棒，放在第二个 7 前，得到 17−17＝7−7。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L16b', title: '例题16b · 移动算式中的一根棒', tag: 'equation', difficulty: 4,
    text: '原式为 12−2−7＝11。只移动 1 根火柴棒，使它变成正确的算式。',
    analysis: ['把 7 上面的横棒移到它前面的减号上，7 变成 1，减号变成加号，得到 12−2＋1＝11。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L16c', title: '例题16c · 移一根改正混合加减', tag: 'equation', difficulty: 3,
    text: '原式为 14−11＋4＝11。只移动 1 根火柴棒，使它变成正确的算式。',
    analysis: ['把左边 11 中的一根立棒变为横棒放在另一根顶端，得到 14−7＋4＝11。也可以把右边一根立棒移去，放成左边相应的 7，得到 14−17＋4＝1。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L17a', title: '例题17a · 把一根棒移入数字', tag: 'equation', difficulty: 3,
    text: '原式为 221−11−4＝1。只移动 1 根火柴棒，使错误的式子变为正确的算式。',
    analysis: ['把 221 末尾的竖棒移到等号右侧 1 的顶部，得到 22−11−4＝7。也可移到等号左侧 11 的第二个 1 顶部，得到 22−17−4＝1。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L17b', title: '例题17b · 改变符号与数字', tag: 'equation', difficulty: 3,
    text: '原式为 11＋27＋17＝71。只移动 1 根火柴棒，使错误的式子变为正确的算式。',
    analysis: ['把第二个加号的竖棒移到右边 7 的下方，使 7 变成 2，得到 11＋27−17＝21。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-L17c', title: '例题17c · 移动乘法算式中的一根棒', tag: 'equation', difficulty: 4,
    text: '原式为 7×7＝21−4。只移动 1 根火柴棒，使错误的式子变为正确的算式。',
    analysis: ['把第一个 7 顶部的横棒移到 4 前竖放，得到 1×7＝21−14。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
]

const WORKBOOK: Problem[] = [
  makeProblem({
    id: '2-11-W1', title: '练习1 · 选出可以一笔画的圆形图', tag: 'trail', difficulty: 1,
    text: '下列图形中哪一个可以一笔画成？',
    analysis: ['D 可以一笔画，两个圆在一处相接且图连通。A 的四个圆周交点为奇点，B、C 的图形各有互不相连的部分。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W2', title: '练习2 · 选出可以一笔画的多边形', tag: 'trail', difficulty: 2,
    text: '下列哪个图形可以一笔画成？',
    analysis: ['图③可以一笔画，图连通且没有奇点。其他图形各数出多于两个奇点。'],
    finalQ: '能一笔画成的是第几幅？', finalAns: 3, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W3', title: '练习3 · 双层正方形的一笔画笔数', tag: 'strokes', difficulty: 2,
    text: '下面的图形最少可以几笔画成？',
    analysis: ['内、外两层正方形各四个角都接三条线，共八个奇点，最少 8÷2＝4 笔。'],
    finalQ: '最少几笔？', finalAns: 4, finalUnit: '笔',
  }),
  makeProblem({
    id: '2-11-W4', title: '练习4 · 四点曲线图的一笔画笔数', tag: 'strokes', difficulty: 2,
    text: '下面的图形最少可以几笔画成？',
    analysis: ['A、B、C、D 四点都是奇点，4÷2＝2，最少两笔。'],
    finalQ: '最少几笔？', finalAns: 2, finalUnit: '笔',
  }),
  makeProblem({
    id: '2-11-W5', title: '练习5 · 景点的出入口', tag: 'route', difficulty: 2,
    text: '下图是一个景点的平面图。要把出入口设在哪里，才能不经过重复路线就走完整个景点？',
    analysis: ['5 号点、7 号点各连接三条路，其余为偶点。入口、出口分别设在 5 号和 7 号点，可以互换。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W6', title: '练习6 · 能否设置不重复路线', tag: 'route', difficulty: 3,
    text: '如图是一个公园的平面图。要使游客走遍每条路且不重复，出入口应设在哪里？',
    analysis: ['两处上部侧边交点分别有五条线相连，两个下角分别有三条线相连，共四个奇点。无法只设一个起点和一个终点就走遍且不重复。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W7', title: '练习7 · 最少去几条线才能一笔画', tag: 'modify', difficulty: 3,
    text: '下面的两个图形都不能只用一笔画出来。要在两个图形中去掉一些线段，使它们都能用一笔画出来。现在最少各要去掉几条线段？',
    analysis: ['左图 10 个奇点，至少消掉 8 个奇点，即至少 4 条，沿屋顶两条斜边和房身内图中两条可删线去掉即可。右图 4 个奇点，删去连接两个奇点而且不使图分离的一条线，即可一笔画。'],
    finalQ: '左图最少去几条线？', finalAns: 4, finalUnit: '条',
    additionalQuestions: [
      { finalQ: '右图最少去几条线？', finalAns: 1, finalUnit: '条' },
    ],
  }),
  makeProblem({
    id: '2-11-W8', title: '练习8 · 改造圆内交叉线图', tag: 'modify', difficulty: 3,
    text: '下面的图形是否可以一笔画成？如果可以请给出画法；如果不可以一笔画，是否可以增加或者删除一条线让图形可以一笔画成呢？',
    analysis: ['有四个奇点，原图不能一笔画。可以按参考图增添一条连接两个奇点的弧线，或删去一条对角线。这两种操作都使图只剩两个奇点。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W9', title: '练习9 · 改造双圆锥图', tag: 'modify', difficulty: 3,
    text: '下面的图形是否可以一笔画成？如果可以请给出画法；如果不可以一笔画，是否可以增加或者删除一条线让图形可以一笔画成呢？',
    analysis: ['有四个奇点，原图不能一笔画。可删掉中间奇点到下方尖点的直线，或按图添一条连着两个奇点的线，使剩余奇点变为两个。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W10', title: '练习10 · 遍历摩托车展位', tag: 'route', difficulty: 3,
    text: '小纳周末前往展览中心参加摩托车展，车展中各大品牌商的展示位如图所示。小纳想不重复地浏览各个展位，请问可以实现吗？如果可以，请绘出所走的路线图。',
    analysis: ['可以。先沿最左一列向下，再连接下一列折向上，类似地在各列间迂回，从另一侧结束。参考图的蓝线给出一条遍历路线。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W11', title: '练习11 · 三个三角形变四个', tag: 'shape', difficulty: 3,
    text: '如图，用 9 根火柴棒摆成了 3 个三角形。最少移动几根火柴，使得它变成含有 4 个三角形的图形？',
    analysis: ['移动两根。取下左侧三角形图示的两根，在三个三角形的顶点之间补两段水平边，形成新的三角形。'],
    finalQ: '最少移动几根？', finalAns: 2, finalUnit: '根',
  }),
  makeProblem({
    id: '2-11-W12', title: '练习12 · 同面积异形', tag: 'shape', difficulty: 3,
    text: '用 8 根火柴棒可以摆一个正方形。现在添 2 根，能否用 10 根火柴棒摆出与这个正方形面积一样但形状不同的图形？',
    analysis: ['能。原正方形边长是两根火柴、面积为四个单位方格。可摆长四根、宽一根的长方形，周长正好十根，面积仍是四个单位方格。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W13', title: '练习13 · 井字变品字', tag: 'shape', difficulty: 3,
    text: '在下图中移动 3 根火柴棒，使“井”字变成“品”字。',
    analysis: ['把中心下边移到顶端封口，再把下方两根竖棒分别移到左右两端，封闭左右的小正方形。结果是上方一个，下方两个正方形。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W14', title: '练习14 · 正三角形变正六边形', tag: 'shape', difficulty: 3,
    text: '用 6 根火柴棒摆成下图中的三角形。你能只移动 4 根火柴棒，使这个三角形变成正六边形吗？',
    analysis: ['可以。保留三角形两腰接近底边的两根。移出两腰上方两根和底边两根，补成上边和下方三条边，使六边形闭合。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W15', title: '练习15 · 六根拼八个正三角形', tag: 'shape', difficulty: 4,
    text: '用 3 根同样长的火柴棒可以摆出 1 个正三角形。纳纳想用 6 根火柴棒摆出 8 个正三角形，怎么摆呢？',
    analysis: ['把六根摆成一正一倒两个相同的正三角形，令中心重合。六个小三角形和两个大三角形合计八个。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W16', title: '练习16 · 把加号的一根移到减号', tag: 'equation', difficulty: 2,
    text: '原式为 17＋11＋4−4＝14。请移动一根火柴棒，使它变成正确的算式。',
    analysis: ['把第一个加号的竖棒搬到 4 前面的减号上，得到 17−11＋4＋4＝14。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W17a', title: '练习17a · 交换加减号', tag: 'equation', difficulty: 2,
    text: '原式为 14＋7−4＝11。请移动一根火柴棒，使它变成正确的算式。',
    analysis: ['把加号的竖棒移到减号上，得到 14−7＋4＝11。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W17b', title: '练习17b · 交换等号与减号', tag: 'equation', difficulty: 3,
    text: '原式为 22−17−7＝2。请移动一根火柴棒，使它变成正确的算式。',
    analysis: ['把等号的一根横棒移到 17 后的减号上，得到 22−17＝7−2。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W18a', title: '练习18a · 用一根棒组成连续数字', tag: 'equation', difficulty: 3,
    text: '原式为 123−1−1＝12。请移动一根火柴棒，使它变成正确的算式。',
    analysis: ['把第二个减号的横棒竖起来并放到另外两个 1 旁边，得到 123−111＝12。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-W18b', title: '练习18b · 从符号向数字移棒', tag: 'equation', difficulty: 3,
    text: '原式为 1＋7−13＝44。请移动一根火柴棒，使它变成正确的算式。',
    analysis: ['移走加号的横棒，让剩下的竖棒变成 1，同时把横棒放到 13 的 1 上方，使它变成 73，得到 117−73＝44。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
]

const SUPPLEMENT: Problem[] = [
  makeProblem({
    id: '2-11-S1', title: '附加题1 · 蚂蚁爬六面体的棱', tag: 'route', difficulty: 4,
    text: '如图所示，在六面体的顶点 A 和 B 处各有一只蚂蚁，它们比赛看谁能最快爬完所有的棱线，最先到达终点 C。如果它们的爬行速度相同，那么哪只蚂蚁能获胜？',
    analysis: ['A、C 为奇点，A 到 C 存在不重复走完所有棱的路线。B 为偶点，从 B 起步到 C 就必须重复至少一段，因此 A 处的蚂蚁获胜。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-S2', title: '附加题2 · 三幅图最少去线', tag: 'modify', difficulty: 4,
    text: '在下面三个图形中去掉一些线段，使它们都能用一笔画出来。最少各要去掉几条线段？',
    analysis: ['第一幅有 10 个奇点，最少去 4 条。第二幅有 6 个奇点，最少去 2 条。第三幅只有 2 个奇点，已经可以一笔画，最少去 0 条。原题把三幅概括为都不能一笔画，按图中实际连线作答。'],
    finalQ: '第一幅最少去几条？', finalAns: 4, finalUnit: '条',
    additionalQuestions: [
      { finalQ: '第二幅最少去几条？', finalAns: 2, finalUnit: '条' },
      { finalQ: '第三幅最少去几条？', finalAns: 0, finalUnit: '条' },
    ],
  }),
  makeProblem({
    id: '2-11-S3', title: '附加题3 · 方格路网最长走法', tag: 'distance', difficulty: 4,
    text: '下图中每个小正方形的边长都是 10 米，从图中一点出发，每条路只能走一次，最多能走多少米？',
    analysis: ['共有 17 条等长边、6 个奇点，一条路线只能有两个奇点作起终点，至少去掉两条边。删去上边和下边各自中间的那一条，余下图连通且仅两个奇点。最多走 15 条，即 150 米。'],
    finalQ: '最多能走多少米？', finalAns: 150, finalUnit: '米',
  }),
  makeProblem({
    id: '2-11-S4', title: '附加题4 · 花园道路走一圈', tag: 'distance', difficulty: 5,
    text: '如图所示，某小区花园的道路由一个长 480 米、宽 200 米的长方形、一个边长为 260 米的菱形和十字交叉的两条道路组成。纳纳从 A 处进入，走遍花园里所有道路并从 A 处离开。如果他每分钟走 60 米，最少要用多少分钟？',
    analysis: ['原道路共有 2×（480＋200）＋4×260＋480＋200＝3080 米。四个奇点要配成两对，最省的补走路线为两条菱形边，共 520 米。最短共 3600 米，用时 3600÷60＝60 分钟。'],
    finalQ: '最少要用多少分钟？', finalAns: 60, finalUnit: '分钟',
  }),
  makeProblem({
    id: '2-11-S5', title: '附加题5 · 甲虫爬长方体的棱', tag: 'distance', difficulty: 5,
    text: '如图，一只木箱的长、宽、高分别为 10 厘米、9 厘米、8 厘米。有一只甲虫从 A 点出发，沿棱爬行，每条棱只允许爬一次。甲虫最多能爬行多少厘米？',
    analysis: ['8 个角均为奇点，至少要放弃三条棱才可能只剩两个奇点。去掉不连 A 的三条竖棱，上下两个长方形由 A 处竖棱相连。两圈及这一竖棱共 4×10＋4×9＋8＝84 厘米，能够走到。'],
    finalQ: '最多能爬多少厘米？', finalAns: 84, finalUnit: '厘米',
  }),
  makeProblem({
    id: '2-11-S6', title: '附加题6 · 二十四根棒连续拼方格', tag: 'shape', difficulty: 5,
    text: '下图是用 24 根火柴棒摆出的两个正方形。<br>（1）请你移动 4 根，把它变成三个正方形。<br>（2）再移动 8 根，把（1）中所得图形变成九个完全相同的正方形。<br>（3）在（2）中所得图形上拿走 8 根火柴，使它变成五个完全相同的正方形。',
    analysis: ['见题解图。第（1）问保留内框，把外框的右上角和左下角各两根向里平移，得到两个 3×3 方框和一个 2×2 方框。第（2）问把第（1）问外围八根棒移入左上方框，放到第二幅图用蓝色标出的八处，得到 3×3 方格阵。第（3）问去掉四个角各两条外边，余下五个同样大小的正方形围成十字。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-S7', title: '附加题7 · 去棒消除全部三角形', tag: 'shape', difficulty: 4,
    text: '下图是一个由火柴棒组成的图形，最少要从中去掉几根火柴，才能使余下的图案中没有三角形？',
    analysis: ['六个朝上的单位三角形彼此不共用火柴，每个至少去一根。去掉六根水平火柴后，大、小三角形都不再闭合。'],
    finalQ: '最少去掉几根？', finalAns: 6, finalUnit: '根',
  }),
  makeProblem({
    id: '2-11-S8', title: '附加题8 · 移动一根使不等式成立', tag: 'equation', difficulty: 4,
    text: '下面是一个不正确的不等式 80−69＞21，请移动其中 1 根火柴，使不等式成立。要求找到尽可能多的不同的移动方法。',
    analysis: ['例如把 6 的左下棒移到减号，得到 80＋59＞21。把 9 的左上棒移到减号，也能得到 80＋63＞21。还可以把首位 8 的左下棒移到 9 的左下，得到 90−68＞21，或者移到 0 的中间，得到 98−69＞21。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
  makeProblem({
    id: '2-11-S9', title: '附加题9 · 混合写法的两棒等式', tag: 'equation', difficulty: 5,
    text: '下面是一个由木棍摆成的错误算式。请移动其中的 2 根木棍，使它变成一个正确的算式。',
    analysis: ['可以把左侧的 2 调整成 4，再将加号竖棒移到第二个 144 后作为 1，得到 1441−1441＝Ⅲ−Ⅲ，两边都是 0。'],
    selfAssessment: true, finalQ: '', finalAns: 0, finalUnit: '',
  }),
]

export const PROBLEMS: ProblemSet = {
  pretest: PRETEST,
  lesson: LESSON,
  homework: [],
  workbook: WORKBOOK,
  supplement: SUPPLEMENT,
}
