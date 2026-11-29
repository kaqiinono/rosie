import { group, variant, type WorksheetLesson } from './model'

export default {
  seq: 4,
  title: '差倍问题',
  groups: [
    group('sum-difference', '和差问题', [
      variant('two-numbers', '已知和与差求两数', r => {
        const small = r.int(8, 47), diff = r.int(3, 23)
        return { text: `两盒彩笔共有 ${2 * small + diff} 支，红盒比蓝盒多 ${diff} 支。两盒各有多少支？`, answer: `红盒 ${small + diff} 支，蓝盒 ${small} 支。` }
      }, [{ id: 'L1', answer: '甲是 46，乙是 29。' }, 'H1', 'P3']),
      variant('neighbors', '相邻奇数或偶数的和', r => {
        const small = r.int(5, 28) * 2 + r.int(0, 1)
        return { text: `两个连续${small % 2 ? '奇' : '偶'}数的和是 ${2 * small + 2}。它们各是几？`, answer: `${small} 和 ${small + 2}` }
      }, ['H2']),
      variant('subtraction', '从减法算式找出隐藏的和', r => {
        const result = r.int(8, 35), gap = r.int(3, 22), subtract = result + gap
        return { text: `一道减法算式中，被减数、减数和差这三个数加起来是 ${2 * (subtract + result)}，减数比差大 ${gap}。减数是多少？`, answer: String(subtract) }
      }, ['L2']),
    ]),
    group('sum-ratio', '和倍问题', [
      variant('exact', '已知总数和整倍数', r => {
        const small = r.int(5, 25), times = r.int(2, 6)
        return { text: `红黄两色风筝共有 ${small * (times + 1)} 只，红风筝的只数是黄风筝的 ${times} 倍。红、黄风筝各有几只？`, answer: `红 ${small * times} 只，黄 ${small} 只。` }
      }, ['L6', 'H8']),
      variant('more', '已知总数和几倍多几', r => {
        const small = r.int(5, 23), times = r.int(2, 5), more = r.int(1, 8)
        return { text: `大、小两盒彩珠共有 ${small * (times + 1) + more} 颗，大盒比小盒的 ${times} 倍多 ${more} 颗。小盒有几颗？`, answer: `${small} 颗` }
      }, ['H10', 'H12']),
      variant('less', '已知总数和几倍少几', r => {
        const small = r.int(8, 22), times = r.int(2, 5), less = r.int(1, 7)
        return { text: `两队一共种了 ${small * (times + 1) - less} 棵树，一队比二队的 ${times} 倍少 ${less} 棵。两队各种了几棵？`, answer: `一队 ${times * small - less} 棵，二队 ${small} 棵。` }
      }, ['L7']),
    ]),
    group('difference-ratio', '差倍问题', [
      variant('exact', '已知差和整倍数', r => {
        const small = r.int(4, 25), times = r.int(2, 6)
        return { text: `红盒里的玻璃珠比蓝盒多 ${(times - 1) * small} 颗，红盒的珠数是蓝盒的 ${times} 倍。每盒各有几颗？`, answer: `红盒 ${times * small} 颗，蓝盒 ${small} 颗。` }
      }, ['L12', 'L13', 'H16', 'P4']),
      variant('more', '已知差和几倍多几', r => {
        const small = r.int(5, 22), times = r.int(2, 5), more = r.int(1, 8)
        return { text: `甲比乙多 ${(times - 1) * small + more} 张卡片，甲的卡片数又比乙的 ${times} 倍多 ${more} 张。乙有几张？`, answer: `${small} 张` }
      }, ['H21']),
      variant('less', '已知差和几倍少几', r => {
        const small = r.int(9, 24), times = r.int(2, 5), less = r.int(1, 7)
        return { text: `书架上层比下层多 ${(times - 1) * small - less} 本书，上层又比下层的 ${times} 倍少 ${less} 本。两层各有多少本书？`, answer: `上层 ${small * times - less} 本，下层 ${small} 本。` }
      }),
      variant('two-ratios', '比较同一数量的两种倍数说法', r => {
        const small = r.int(4, 15), more = r.int(1, small - 1), times = r.int(2, 4)
        return { text: `红花比黄花的 ${times} 倍多 ${more} 朵，又比黄花的 ${times + 1} 倍少 ${small - more} 朵。红花有多少朵？`, answer: `${small * times + more} 朵` }
      }, ['S2']),
    ]),
    group('transfer', '移多补少与数量变化', [
      variant('single-use', '一方用掉后反推', r => {
        const other = r.int(10, 27), more = r.int(2, 8), used = r.int(3, 12)
        return { text: `小贝和小禾原来共有 ${2 * other + more + used} 张纸。小贝用去 ${used} 张后，仍比小禾多 ${more} 张。两人原来各有几张纸？`, answer: `小贝 ${other + more + used} 张，小禾 ${other} 张。` }
      }),
      variant('both-use', '双方分别用掉后反推', r => {
        const left = r.int(8, 26), more = r.int(2, 8), first = r.int(5, 9), second = r.int(1, 4)
        return { text: `两盒粉笔原有 ${2 * left + more + first + second} 支。甲盒用去 ${first} 支，乙盒用去 ${second} 支，现在甲比乙多 ${more} 支。甲盒原有几支？`, answer: `${left + more + first} 支` }
      }, ['H6']),
      variant('equalize', '从多的一方移到少的一方', r => {
        const after = r.int(17, 40), transfer = r.int(3, 13)
        return { text: `小青有 ${after + transfer} 颗珠，小松有 ${after - transfer} 颗。小青给小松几颗后，两人就一样多？`, answer: `${transfer} 颗` }
      }),
      variant('reverse-diff', '由调动后的和与差反推原数', r => {
        const after = r.int(14, 32), diff = r.int(0, 9), transfer = r.int(3, 10)
        return { text: `甲乙两组共有 ${2 * after + diff} 人。甲组转 ${transfer} 人到乙组后，${diff === 0 ? '两组人数相等' : `乙组比甲组多 ${diff} 人`}。原来两组各有多少人？`, answer: `甲组 ${after + transfer} 人，乙组 ${after + diff - transfer} 人。` }
      }, [{ id: 'L3', answer: '计算机小组原有 11 人，航模小组原有 9 人。' }, 'H3', 'H4', 'P2']),
      variant('change-gap', '移动后两边的差改变', r => {
        const diff = r.int(3, 12), transfer = r.int(diff + 1, diff + 8)
        return { text: `甲筐比乙筐多 ${diff} 个梨。甲筐往乙筐移了几个梨后，乙筐反而比甲筐多 ${2 * transfer - diff} 个。移了几个梨？`, answer: `${transfer} 个` }
      }, ['P1']),
      variant('target-ratio', '转移多少能达到指定倍数', r => {
        const after = r.int(9, 20), times = r.int(2, 4), transfer = r.int(2, 7)
        return { text: `大盒有 ${times * after - transfer} 块积木，小盒有 ${after + transfer} 块。从小盒拿几块给大盒，大盒的积木就是小盒的 ${times} 倍？`, answer: `${transfer} 块` }
      }, ['H9', 'P6']),
      variant('equal-start', '由相等变为倍数，反推原数', r => {
        const after = 2 * r.int(3, 10), times = r.int(2, 5), moved = (times - 1) * after / 2
        return { text: `两筐苹果原来一样多，从甲筐移 ${moved} 个到乙筐，乙筐的苹果就是甲筐的 ${times} 倍。每筐原来有几个？`, answer: `${after + moved} 个` }
      }, ['P12']),
      variant('equal-start-offset', '调动后比整倍数多或少', r => {
        const after = 2 * r.int(5, 14), times = r.int(2, 4), offset = 2 * r.pick([-2, -1, 1, 2])
        const moved = ((times - 1) * after + offset) / 2
        return { text: `两组原来人数相同。从甲组调 ${moved} 人到乙组后，乙组人数比甲组的 ${times} 倍${offset > 0 ? '多' : '少'} ${Math.abs(offset)} 人。每组原来几人？`, answer: `${after + moved} 人` }
      }, ['L15', 'H22', 'H23']),
    ]),
    group('age', '年龄问题', [
      variant('past', '由过去的倍数求现在年龄', r => {
        const child = r.int(5, 10), ago = r.int(2, 6), times = r.int(4, 5)
        return { text: `妈妈比小苗大 ${(times - 1) * child} 岁。${ago} 年前妈妈的年龄是小苗的 ${times} 倍。两人今年各几岁？`, answer: `妈妈 ${times * child + ago} 岁，小苗 ${child + ago} 岁。` }
      }),
      variant('future', '由将来的倍数反推今年年龄', r => {
        const child = r.int(6, 10), later = r.int(2, 5), times = r.int(3, 4)
        const adult = (child + later) * times - later
        return { text: `爸爸和小森今年年龄之和是 ${adult + child} 岁。${later} 年后爸爸的年龄是小森的 ${times} 倍。两人今年各几岁？`, answer: `爸爸 ${adult} 岁，小森 ${child} 岁。` }
      }, ['H11']),
      variant('how-long', '还要几年达到指定倍数', r => {
        const child = r.int(6, 10), later = r.int(2, 7), times = 3
        return { text: `妈妈今年 ${times * (child + later) - later} 岁，小竹今年 ${child} 岁。再过几年，妈妈的年龄是小竹的 ${times} 倍？`, answer: `${later} 年` }
      }, ['H20']),
    ]),
    group('geometry', '周长与线段', [
      variant('half-perimeter-gap', '半周长与长宽差', r => {
        const width = r.int(6, 28), extra = r.int(3, 13)
        return { text: `长方形花坛周长 ${2 * (2 * width + extra)} 米，长比宽多 ${extra} 米。长和宽各多少米？`, answer: `长 ${width + extra} 米，宽 ${width} 米。` }
      }, ['H5']),
      variant('half-perimeter-ratio', '半周长与长宽倍数', r => {
        const width = r.int(4, 16), times = r.int(2, 5)
        return { text: `长方形的周长是 ${2 * width * (times + 1)} 厘米，长是宽的 ${times} 倍。它的长和宽各是多少厘米？`, answer: `长 ${width * times} 厘米，宽 ${width} 厘米。` }
      }),
      variant('equal-cut', '两条各剪同样长的一段', r => {
        const short = r.int(4, 14), cut = r.int(3, 11), times = r.int(2, 5)
        return { text: `两条纸带长 ${short * times + cut} 厘米和 ${short + cut} 厘米。两条各剪去同样长的一段后，长纸带剩下的是短纸带剩下的 ${times} 倍。每条剪去了多少厘米？`, answer: `${cut} 厘米` }
      }, ['H18']),
      variant('equal-length', '由截取后的长度反推原长', r => {
        const short = r.int(3, 10), times = r.int(2, 4), secondCut = r.int(2, 9)
        const length = times * short + secondCut
        return { text: `两根绳子原来一样长，第一根剪去 ${length - short} 米，第二根剪去 ${secondCut} 米。这时第二根剩下的是第一根的 ${times} 倍。原来每根长多少米？`, answer: `${length} 米` }
      }, ['H19', 'L14']),
    ]),
    group('three', '多个数量的和差倍', [
      variant('chain-difference', '三个数量的连续差', r => {
        const c = r.int(8, 27), first = r.int(2, 10), second = r.int(2, 10), b = c + second, a = b + first
        return { text: `三个小组共折了 ${a + b + c} 架纸飞机。甲比乙多 ${first} 架，乙比丙多 ${second} 架。三个组各折了多少架？`, answer: `甲 ${a} 架，乙 ${b} 架，丙 ${c} 架。` }
      }, [{ id: 'L4', answer: '第一组 141 个，第二组 131 个，第三组 148 个。' }, 'H7']),
      variant('chain-ratio', '三个数量的连续倍数', r => {
        const c = r.int(3, 14), bc = r.int(2, 4), ab = r.int(2, 4), b = c * bc, a = b * ab
        return { text: `三盒弹珠共有 ${a + b + c} 颗。甲盒是乙盒的 ${ab} 倍，乙盒是丙盒的 ${bc} 倍。三盒各有多少颗？`, answer: `甲 ${a} 颗，乙 ${b} 颗，丙 ${c} 颗。` }
      }, [{ id: 'L9', answer: '甲是 63，乙是 21，丙是 7。' }, 'H14']),
      variant('offsets', '三个数量中的倍数与余数', r => {
        const b = r.int(7, 18), red = r.int(2, 4), blue = r.int(2, 4), more = r.int(1, 5), less = r.int(1, 5)
        const a = b * red + more, c = b * blue - less
        return { text: `红、黄、蓝气球共有 ${a + b + c} 个。红气球比黄气球的 ${red} 倍多 ${more} 个，蓝气球比黄气球的 ${blue} 倍少 ${less} 个。三种气球各有多少个？`, answer: `红 ${a} 个，黄 ${b} 个，蓝 ${c} 个。` }
      }, [{ id: 'L8', answer: '红 90 个，黄 30 个，白 5 个。' }, 'P7', 'P9', 'P10', 'H15']),
      variant('chain-offset', '连续的几倍多几', r => {
        const c = r.int(3, 10), ab = r.int(2, 4), bc = r.int(2, 4), u = r.int(1, 4), v = r.int(1, 4)
        const b = bc * c + v, a = ab * b + u
        return { text: `甲、乙、丙共集了 ${a + b + c} 枚邮票。乙比丙的 ${bc} 倍多 ${v} 枚，甲比乙的 ${ab} 倍多 ${u} 枚。他们各有多少枚？`, answer: `甲 ${a} 枚，乙 ${b} 枚，丙 ${c} 枚。` }
      }, [{ id: 'L11', answer: '甲班 6 人，乙班 31 人，丙班 157 人。' }, 'L10']),
      variant('adjust-three', '三方调整后倒推', r => {
        const side = r.int(10, 25), fromA = r.int(2, 7), fromC = r.int(2, 7)
        return { text: `三个盒子原有 ${side * 4} 颗珠子。甲给乙 ${fromA} 颗，丙又给乙 ${fromC} 颗后，甲和丙一样多，乙正好是甲、丙两盒之和。三盒原来各有几颗？`, answer: `甲 ${side + fromA} 颗，乙 ${2 * side - fromA - fromC} 颗，丙 ${side + fromC} 颗。` }
      }, ['L5', 'L22']),
    ]),
  ],
} satisfies WorksheetLesson
