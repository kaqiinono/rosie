import { group, variant, type WorksheetLesson } from './model'

export default {
  grade: 1, seq: 44, title: '争分夺秒',
  groups: [
    group('schedule', '合理安排时间', [
      variant('parallel', '同时安排不同任务', r => {
        const first = r.int(7, 16), second = r.int(4, 12), wait = r.int(17, 26)
        return {
          text: `先用 2 分钟把水烧上，接着要等 ${wait} 分钟才会烧开。等待时可以洗水果（${first} 分钟）和摆餐具（${second} 分钟），两件事由一人依次做。全部完成最少要多少分钟？`,
          answer: `${2 + Math.max(wait, first + second)} 分钟`,
        }
      }, [{ id: 'H1', answer: '烤面包时叠被子、刷牙洗脸，吃面包时整理书包。最少 19 分钟。' }]),
      variant('divide-work', '两人并行完成植树工序', r => {
        const labour = 10 * r.int(2, 4), supply = 4 * labour
        return {
          text: `两人要合栽 4 棵树。挖一个坑和栽一棵树各需 ${labour} 分钟，准备全部树苗和水需要 ${supply} 分钟，可以和挖坑同时进行。树坑和材料都准备齐后才能栽树。两人最快多久完成？`,
          answer: `${6 * labour} 分钟`,
        }
      }, [{ id: 'S5', answer: '两人合作最少 60 分钟，一人单干 80 分钟。' }]),
    ]),
    group('queues', '排队与选址', [
      variant('short-first', '先办短任务，降低总等待', r => {
        const a = r.int(2, 5), b = r.int(6, 8), c = r.int(9, 14)
        return {
          text: `三个同学同时来到单窗口，办理业务分别用 ${c}、${a}、${b} 分钟。从到达起算，他们的完成时间相加最少是多少分钟？`,
          answer: `${3*a+2*b+c} 分钟`,
        }
      }, [{ id: 'P3', answer: '丙 → 甲 → 乙，总时间 10 分钟。' }]),
      variant('station', '比较各候选站点的总路程', r => {
        const a = r.int(2, 3), gap = r.int(1, 4) * 50
        return {
          text: `编号 1～5 的房子一字排开，每两间相邻房子相距 ${gap} 米。各住 ${a}、${a+1}、${a+2}、${a+3}、${a+4} 人。在一间门口建车站。车站建在哪个编号处？所有居民到车站的距离总和最少多少米？`,
          answer: `位置 4，距离 ${gap*(7*a+8)} 米`,
        }
      }, ['S7']),
    ]),
    group('painting', '刷漆与晾晒', [
      variant('sides', '用第二块木板填满等待时间', r => {
        const paint = r.int(2, 5)
        return { text: `一个人刷两块木板，两块木板都要刷两面，每刷一面用 ${paint} 分钟。第一面须晾 ${paint} 分钟才能翻面。刷完所有面最少用几分钟？`, answer: `${4*paint} 分钟` }
      }, ['L5', 'L6']),
    ]),
    group('crossing', '过河与过桥', [
      variant('round-trips', '保留划船人计算运送次数', r => {
        const capacity = r.int(4, 8), trips = r.int(3, 7), minutes = r.int(2, 6)
        const people = 1 + (capacity - 1) * trips
        return { text: `${people} 人渡河，只有一条最多载 ${capacity} 人的小船，每次单程 ${minutes} 分钟。每次返航须有一人驾驶，所有人渡河最少多久？`, answer: `${(2*trips-1)*minutes} 分钟` }
      }, ['S2']),
      variant('lanes', '将过桥时间配对分给并行通道', r => {
        const base = r.int(2, 5)
        const people = [1, 2, 7, 9, 12, 15, 18, 21].map(value => value*base)
        return { text: `8 名同学各需 ${people.join('、')} 分钟过桥。桥上有四条通道，每条通道一次只能过一人。全体过桥最快多少分钟？`, answer: `${22*base} 分钟` }
      }, ['S6']),
    ]),
    group('pancakes', '烙饼', [
      variant('two-slots', '每次烙两面，考虑总面数', r => {
        const cakes = r.int(3, 11), minutes = r.int(2, 5)
        return { text: `要烙 ${cakes} 张饼，每张烙两面，每面 ${minutes} 分钟，一次可同时烙两张的一面。最少用几分钟？`, answer: `${cakes*minutes} 分钟` }
      }, ['L9', 'H4']),
    ]),
    group('routes', '最短路径', [
      variant('two-branches', '比较两条完整路线', r => {
        const a = r.int(4, 8), b = r.int(2, 7), c = r.int(3, 7), d = r.int(4, 9)
        return {
          text: `从 A 到 B 可走上路（先用 ${a} 分钟，再用 ${b} 分钟）或下路（先用 ${c} 分钟，再用 ${d} 分钟）。从 A 到 B 最快几分钟？`,
          answer: `${Math.min(a+b,c+d)} 分钟`,
        }
      }, ['P4', 'P6', 'L11']),
    ]),
  ],
} satisfies WorksheetLesson
