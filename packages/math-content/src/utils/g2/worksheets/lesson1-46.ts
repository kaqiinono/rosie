import { group, variant, type WorksheetLesson } from './model'

export default {
  grade: 1, seq: 46, title: '抽屉原理与最不利原则',
  groups: [
    group('pigeonholes', '抽屉原理', [
      variant('at-least', '总数与最多一组的下界', r => {
        const boxes = r.int(3, 8), total = r.int(boxes+1, boxes*5)
        return { text: `把 ${total} 个球任意放入 ${boxes} 个盒子。球最多的盒子至少有几个球？`, answer: `${Math.ceil(total/boxes)} 个` }
      }, ['L1', 'L3', 'L4', 'H1']),
    ]),
    group('repeat', '保证相同', [
      variant('repeat-type', '某种类别至少出现几次', r => {
        const kinds = r.int(3, 7), limit = r.int(2, 5)
        return { text: `袋里有 ${kinds} 种颜色的糖，每色至少有 ${limit} 颗。闭眼拿多少颗，才能保证有 ${limit} 颗颜色相同？`, answer: `${kinds*(limit-1)+1} 颗` }
      }, ['L5', 'L6', 'H3', 'W3']),
      variant('same-pair-selection', '两次选择包含相同的类别搭配', r => {
        const kinds = r.int(3, 6), choices = kinds*(kinds+1)/2
        return { text: `图书馆有 ${kinds} 类书，每人任借两本，可以借同一类的两本。至少多少人来借书，才能保证两人借到的类别搭配相同？`, answer: `${choices+1} 人` }
      }, ['S3']),
    ]),
    group('targets', '保证指定类型出现', [
      variant('take-colors', '保证两种指定颜色都拿到', r => {
        const a = r.int(5, 14), b = r.int(5, 14), other = r.int(8, 24)
        return { text: `袋里有红球 ${a} 个、黑球 ${b} 个、白球 ${other} 个。闭眼至少摸几个才能保证有红球和黑球？`, answer: `${a+b+other-Math.min(a,b)+1} 个` }
      }, ['P6', 'S4']),
      variant('pair-locks', '逐次排除错误配对', r => {
        const count = r.int(4, 9)
        return { text: `${count} 把钥匙分别对应 ${count} 把锁。每次可试一个配对，剩余唯一可能时可以直接确定。最少试多少次才能保证全部配好？`, answer: `${count*(count-1)/2} 次` }
      }, ['S8']),
    ]),
    group('colors', '保证种类齐全', [
      variant('all-colors', '所有颜色至少出现一次', r => {
        const a = r.int(2, 5), b = r.int(5, 9), c = r.int(8, 12)
        return { text: `袋中红、蓝、绿珠各 ${a}、${b}、${c} 颗。闭眼至少摸多少颗，才能保证三种颜色都有？`, answer: `${b+c+1} 颗` }
      }, ['L14', 'L17']),
      variant('adjacent-seats', '用已坐的位置覆盖所有座位', r => {
        const groups = r.int(3, 8), extra = r.int(0, 2)
        return { text: `一排 ${3*groups+extra} 个座位已有一些人坐。任一空座的左邻或右邻都至少有一个人。至少已有多少人坐下？`, answer: `${groups+Number(extra>0)} 人` }
      }, ['S7']),
    ]),
    group('pairs', '保证配成双', [
      variant('pairs-of-distinct-colors', '保证两种不同颜色各成一双', r => {
        const largest = r.int(7, 12), other = r.int(4, 6), third = r.int(2, 4)
        return { text: `袋里有红袜 ${largest} 只、黄袜 ${other} 只、蓝袜 ${third} 只，同色两只为一双。至少摸几只可以保证有两双不同颜色的袜子？`, answer: `${largest+3} 只` }
      }, ['S5', 'S6']),
    ]),
    group('combinations', '分类搭配', [
      variant('choose-activities', '从一项或两项活动的选法分类', r => {
        const choices = r.int(3, 5), ways = choices*(choices+1)/2, people = r.int(ways+1, 3*ways)
        return { text: `${people} 名同学从 ${choices} 项活动中各选一项或两项。至少有几名同学的选择完全相同？`, answer: `${Math.ceil(people/ways)} 人` }
      }, ['L12', 'L13']),
    ]),
  ],
} satisfies WorksheetLesson
