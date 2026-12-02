import { relationshipPracticeModes, relationshipVariant, type RelationshipGroup } from './lesson4-practice'
import type { WorksheetLesson } from './model'

const lesson = {
  seq: 4,
  title: '差倍问题',
  groups: [
    { id: 'sum-difference', label: '和差问题', variants: [
      relationshipVariant('two-numbers', '已知和与差求两数', r => {
        const small = r.int(8, 47), diff = r.int(3, 23)
        const total = 2 * small + diff
        return {
          context: `两盒彩笔共有 ${total} 支，红盒比蓝盒多 ${diff} 支。`, question: '两盒各有多少支？',
          relation: `两段分别表示红、蓝两盒彩笔。红盒比蓝盒多 ${diff} 支，两盒合计 ${total} 支。`,
          work: `（${total}－${diff}）÷ 2＝${small}（蓝盒）\n${small}＋${diff}＝${small + diff}（红盒）`,
          answer: `红盒 ${small + diff} 支，蓝盒 ${small} 支。`,
        }
      }, [{ id: 'L1', answer: '甲是 46，乙是 29。' }, 'H1', 'P3']),
      relationshipVariant('neighbors', '相邻奇数或偶数的和', r => {
        const small = r.int(5, 28) * 2 + r.int(0, 1)
        const total = 2 * small + 2
        return {
          context: `两个连续${small % 2 ? '奇' : '偶'}数的和是 ${total}。`, question: '它们各是几？',
          relation: `较大的数比较小的数多 2。两个数的和是 ${total}。`,
          work: `（${total}－2）÷ 2＝${small}\n${small}＋2＝${small + 2}`, answer: `${small} 和 ${small + 2}`,
        }
      }, ['H2']),
      relationshipVariant('subtraction', '从减法算式找出隐藏的和', r => {
        const result = r.int(8, 35), gap = r.int(3, 22), subtract = result + gap
        const sum = subtract + result
        return {
          context: `一道减法算式中，被减数、减数和差这三个数加起来是 ${2 * sum}，减数比差大 ${gap}。`, question: '减数是多少？',
          relation: `被减数等于减数与差的和，三数之和等于两份被减数。减数与差的和是 ${sum}，减数比差大 ${gap}。`,
          work: `（${sum}＋${gap}）÷ 2＝${subtract}（减数）`, answer: String(subtract),
        }
      }, ['L2']),
    ] },
    { id: 'sum-ratio', label: '和倍问题', variants: [
      relationshipVariant('exact', '已知总数和整倍数', r => {
        const small = r.int(5, 25), times = r.int(2, 6)
        const total = small * (times + 1)
        return {
          context: `红黄两色风筝共有 ${total} 只，红风筝的只数是黄风筝的 ${times} 倍。`, question: '红、黄风筝各有几只？',
          relation: `黄风筝是 1 份，红风筝是 ${times} 份，合计 ${total} 只。`,
          work: `${total} ÷（${times}＋1）＝${small}（黄）\n${small} × ${times}＝${small * times}（红）`,
          answer: `红 ${small * times} 只，黄 ${small} 只。`,
        }
      }, ['L6', 'H8']),
      relationshipVariant('more', '已知总数和几倍多几', r => {
        const small = r.int(5, 23), times = r.int(2, 5), more = r.int(1, 8)
        const total = small * (times + 1) + more
        return {
          context: `大、小两盒彩珠共有 ${total} 颗，大盒比小盒的 ${times} 倍多 ${more} 颗。`, question: '小盒有几颗？',
          relation: `小盒是 1 份，大盒是 ${times} 份再多 ${more} 颗，两盒合计 ${total} 颗。`,
          work: `（${total}－${more}）÷（${times}＋1）＝${small}（小盒）`, answer: `${small} 颗`,
        }
      }, ['H10', 'H12']),
      relationshipVariant('less', '已知总数和几倍少几', r => {
        const small = r.int(8, 22), times = r.int(2, 5), less = r.int(1, 7)
        const total = small * (times + 1) - less
        return {
          context: `两队一共种了 ${total} 棵树，一队比二队的 ${times} 倍少 ${less} 棵。`, question: '两队各种了几棵？',
          relation: `二队是 1 份，一队是 ${times} 份少 ${less} 棵，两队合计 ${total} 棵。`,
          work: `（${total}＋${less}）÷（${times}＋1）＝${small}（二队）\n${small} × ${times}－${less}＝${times * small - less}（一队）`,
          answer: `一队 ${times * small - less} 棵，二队 ${small} 棵。`,
        }
      }, ['L7']),
    ] },
    { id: 'difference-ratio', label: '差倍问题', variants: [
      relationshipVariant('exact', '已知差和整倍数', r => {
        const small = r.int(4, 25), times = r.int(2, 6)
        const diff = (times - 1) * small
        return {
          context: `红盒里的玻璃珠比蓝盒多 ${diff} 颗，红盒的珠数是蓝盒的 ${times} 倍。`, question: '每盒各有几颗？',
          relation: `蓝盒是 1 份，红盒是 ${times} 份，红盒比蓝盒多 ${diff} 颗。`,
          work: `${diff} ÷（${times}－1）＝${small}（蓝盒）\n${small} × ${times}＝${times * small}（红盒）`,
          answer: `红盒 ${times * small} 颗，蓝盒 ${small} 颗。`,
        }
      }, ['L12', 'L13', 'H16', 'P4']),
      relationshipVariant('more', '已知差和几倍多几', r => {
        const small = r.int(5, 22), times = r.int(2, 5), more = r.int(1, 8)
        const diff = (times - 1) * small + more
        return {
          context: `甲比乙多 ${diff} 张卡片，甲的卡片数又比乙的 ${times} 倍多 ${more} 张。`, question: '乙有几张？',
          relation: `乙是 1 份，甲是 ${times} 份再多 ${more} 张，两人的差是 ${diff} 张。`,
          work: `（${diff}－${more}）÷（${times}－1）＝${small}（乙）`, answer: `${small} 张`,
        }
      }, ['H21']),
      relationshipVariant('less', '已知差和几倍少几', r => {
        const small = r.int(9, 24), times = r.int(2, 5), less = r.int(1, 7)
        const diff = (times - 1) * small - less
        return {
          context: `书架上层比下层多 ${diff} 本书，上层又比下层的 ${times} 倍少 ${less} 本。`, question: '两层各有多少本书？',
          relation: `下层是 1 份，上层是 ${times} 份少 ${less} 本，两层的差是 ${diff} 本。`,
          work: `（${diff}＋${less}）÷（${times}－1）＝${small}（下层）\n${small} × ${times}－${less}＝${small * times - less}（上层）`,
          answer: `上层 ${small * times - less} 本，下层 ${small} 本。`,
        }
      }),
      relationshipVariant('two-ratios', '比较同一数量的两种倍数说法', r => {
        const small = r.int(4, 15), more = r.int(1, small - 1), times = r.int(2, 4)
        const less = small - more
        return {
          context: `红花比黄花的 ${times} 倍多 ${more} 朵，又比黄花的 ${times + 1} 倍少 ${less} 朵。`, question: '红花有多少朵？',
          relation: `黄花是 1 份。红花从 ${times} 份往后多出 ${more} 朵，离 ${times + 1} 份还差 ${less} 朵。`,
          work: `${more}＋${less}＝${small}（黄花）\n${small} × ${times}＋${more}＝${small * times + more}（红花）`,
          answer: `${small * times + more} 朵`,
        }
      }, ['S2']),
    ] },
    { id: 'transfer', label: '移多补少与数量变化', variants: [
      relationshipVariant('single-use', '一方用掉后反推', r => {
        const other = r.int(10, 27), more = r.int(2, 8), used = r.int(3, 12)
        const after = 2 * other + more
        return {
          context: `小贝和小禾原来共有 ${after + used} 张纸。小贝用去 ${used} 张后，仍比小禾多 ${more} 张。`, question: '两人原来各有几张纸？',
          relation: `用掉后两人共有 ${after} 张，小贝比小禾多 ${more} 张。小贝原来比现在多 ${used} 张，小禾的数量没变。`,
          work: `（${after}－${more}）÷ 2＝${other}（小禾）\n${other}＋${more}＋${used}＝${other + more + used}（小贝原来）`,
          answer: `小贝 ${other + more + used} 张，小禾 ${other} 张。`,
        }
      }),
      relationshipVariant('both-use', '双方分别用掉后反推', r => {
        const left = r.int(8, 26), more = r.int(2, 8), first = r.int(5, 9), second = r.int(1, 4)
        const after = 2 * left + more
        return {
          context: `两盒粉笔原有 ${after + first + second} 支。甲盒用去 ${first} 支，乙盒用去 ${second} 支，现在甲比乙多 ${more} 支。`,
          question: '甲盒原有几支？', relation: `现在两盒合计 ${after} 支，甲比乙多 ${more} 支。甲盒原来比现在多 ${first} 支，乙盒原来比现在多 ${second} 支。`,
          work: `（${after}＋${more}）÷ 2＝${left + more}（甲盒现在）\n${left + more}＋${first}＝${left + more + first}（甲盒原来）`,
          answer: `${left + more + first} 支`,
        }
      }, ['H6']),
      relationshipVariant('equalize', '从多的一方移到少的一方', r => {
        const after = r.int(17, 40), transfer = r.int(3, 13)
        const context = `小青有 ${after + transfer} 颗珠，小松有 ${after - transfer} 颗。`
        return {
          context, question: '小青给小松几颗后，两人就一样多？', drawContext: `${context}小青给小松一些珠子后，两人一样多。`,
          relation: `小青原来比小松多 ${2 * transfer} 颗。小青每给小松 1 颗，两人的差就缩小 2 颗，直到两人一样多。`,
          work: `${2 * transfer} ÷ 2＝${transfer}（转移量）`, answer: `${transfer} 颗`,
        }
      }),
      relationshipVariant('reverse-diff', '由调动后的和与差反推原数', r => {
        const after = r.int(14, 32), diff = r.int(0, 9), transfer = r.int(3, 10)
        const total = 2 * after + diff
        const afterRelation = diff === 0 ? '两组人数相等' : `乙组比甲组多 ${diff} 人`
        return {
          context: `甲乙两组共有 ${total} 人。甲组转 ${transfer} 人到乙组后，${afterRelation}。`, question: '原来两组各有多少人？',
          relation: `调动后两组仍合计 ${total} 人，${afterRelation}。还原时，甲组加 ${transfer} 人，乙组减 ${transfer} 人。`,
          work: `（${total}－${diff}）÷ 2＝${after}（甲组调动后）\n${after}＋${transfer}＝${after + transfer}（甲原来）\n${after}＋${diff}－${transfer}＝${after + diff - transfer}（乙原来）`,
          answer: `甲组 ${after + transfer} 人，乙组 ${after + diff - transfer} 人。`,
        }
      }, [{ id: 'L3', answer: '计算机小组原有 11 人，航模小组原有 9 人。' }, 'H3', 'H4', 'P2']),
      relationshipVariant('change-gap', '移动后两边的差改变', r => {
        const diff = r.int(3, 12), transfer = r.int(diff + 1, diff + 8)
        const after = 2 * transfer - diff
        return {
          context: `甲筐比乙筐多 ${diff} 个梨。甲筐往乙筐移了几个梨后，乙筐反而比甲筐多 ${after} 个。`, question: '移了几个梨？',
          relation: `原来甲多 ${diff} 个，转移后乙多 ${after} 个。每转移 1 个，甲减 1 个、乙加 1 个，两边的差就变化 2 个。`,
          work: `（${diff}＋${after}）÷ 2＝${transfer}（转移量）`, answer: `${transfer} 个`,
        }
      }, ['P1']),
      relationshipVariant('target-ratio', '转移多少能达到指定倍数', r => {
        const after = r.int(9, 20), times = r.int(2, 4), transfer = r.int(2, 7)
        const context = `大盒有 ${times * after - transfer} 块积木，小盒有 ${after + transfer} 块。`
        const total = (times + 1) * after
        return {
          context, question: `从小盒拿几块给大盒，大盒的积木就是小盒的 ${times} 倍？`,
          drawContext: `${context}从小盒拿一些给大盒后，大盒的积木是小盒的 ${times} 倍。`,
          relation: `转移前后共有 ${total} 块。转移后小盒是 1 份，大盒是 ${times} 份。小盒原来有 ${after + transfer} 块。`,
          work: `${total} ÷（${times}＋1）＝${after}（小盒转移后）\n${after + transfer}－${after}＝${transfer}（转移量）`,
          answer: `${transfer} 块`,
        }
      }, ['H9', 'P6']),
      relationshipVariant('equal-start', '由相等变为倍数，反推原数', r => {
        const after = 2 * r.int(3, 10), times = r.int(2, 5), moved = (times - 1) * after / 2
        return {
          context: `两筐苹果原来一样多，从甲筐移 ${moved} 个到乙筐，乙筐的苹果就是甲筐的 ${times} 倍。`, question: '每筐原来有几个？',
          relation: `原来两筐一样多。甲减 ${moved} 个、乙加 ${moved} 个，所以现在乙比甲多 ${2 * moved} 个。现在甲是 1 份，乙是 ${times} 份。`,
          work: `${2 * moved} ÷（${times}－1）＝${after}（甲现在）\n${after}＋${moved}＝${after + moved}（每筐原来）`,
          answer: `${after + moved} 个`,
        }
      }, ['P12']),
      relationshipVariant('equal-start-offset', '调动后比整倍数多或少', r => {
        const after = 2 * r.int(5, 14), times = r.int(2, 4), offset = 2 * r.pick([-2, -1, 1, 2])
        const moved = ((times - 1) * after + offset) / 2
        const change = `${offset > 0 ? '多' : '少'} ${Math.abs(offset)} 人`
        return {
          context: `两组原来人数相同。从甲组调 ${moved} 人到乙组后，乙组人数比甲组的 ${times} 倍${change}。`, question: '每组原来几人？',
          relation: `调动后，甲组是 1 份，乙组是 ${times} 份${change}。乙比甲多 ${2 * moved} 人。甲组原来比现在多 ${moved} 人。`,
          work: `（${2 * moved}${offset > 0 ? '－' : '＋'}${Math.abs(offset)}）÷（${times}－1）＝${after}（甲现在）\n${after}＋${moved}＝${after + moved}（每组原来）`,
          answer: `${after + moved} 人`,
        }
      }, ['L15', 'H22', 'H23']),
    ] },
    { id: 'age', label: '年龄问题', variants: [
      relationshipVariant('past', '由过去的倍数求现在年龄', r => {
        const child = r.int(5, 10), ago = r.int(2, 6), times = r.int(4, 5)
        const diff = (times - 1) * child
        return {
          context: `妈妈比小苗大 ${diff} 岁。${ago} 年前妈妈的年龄是小苗的 ${times} 倍。`, question: '两人今年各几岁？',
          relation: `${ago} 年前，小苗是 1 份，妈妈是 ${times} 份，两人的年龄差仍是 ${diff} 岁。今年两人各比当时大 ${ago} 岁。`,
          work: `${diff} ÷（${times}－1）＝${child}（小苗当时）\n${child}＋${ago}＝${child + ago}（小苗今年）\n${child} × ${times}＋${ago}＝${times * child + ago}（妈妈今年）`,
          answer: `妈妈 ${times * child + ago} 岁，小苗 ${child + ago} 岁。`,
        }
      }),
      relationshipVariant('future', '由将来的倍数反推今年年龄', r => {
        const child = r.int(6, 10), later = r.int(2, 5), times = r.int(3, 4)
        const adult = (child + later) * times - later
        const sum = adult + child + 2 * later
        return {
          context: `爸爸和小森今年年龄之和是 ${adult + child} 岁。${later} 年后爸爸的年龄是小森的 ${times} 倍。`, question: '两人今年各几岁？',
          relation: `${later} 年后，小森是 1 份，爸爸是 ${times} 份，两人的年龄和是 ${sum} 岁。求出那时的年龄后，两人分别减去 ${later} 岁就是今年的年龄。`,
          work: `${sum} ÷（${times}＋1）＝${child + later}（小森将来）\n${child + later}－${later}＝${child}（小森今年）\n${child + later} × ${times}－${later}＝${adult}（爸爸今年）`,
          answer: `爸爸 ${adult} 岁，小森 ${child} 岁。`,
        }
      }, ['H11']),
      relationshipVariant('how-long', '还要几年达到指定倍数', r => {
        const child = r.int(6, 10), later = r.int(2, 7), times = 3
        const adult = times * (child + later) - later
        const context = `妈妈今年 ${adult} 岁，小竹今年 ${child} 岁。`
        return {
          context, question: `再过几年，妈妈的年龄是小竹的 ${times} 倍？`, drawContext: `${context}若干年后，妈妈的年龄是小竹的 ${times} 倍。`,
          relation: `妈妈和小竹的年龄差一直是 ${adult - child} 岁。达到目标时，小竹是 1 份，妈妈是 ${times} 份。小竹今年 ${child} 岁。`,
          work: `${adult - child} ÷（${times}－1）＝${child + later}（小竹到时）\n${child + later}－${child}＝${later}（还要几年）`,
          answer: `${later} 年`,
        }
      }, ['H20']),
    ] },
    { id: 'geometry', label: '周长与线段', variants: [
      relationshipVariant('half-perimeter-gap', '半周长与长宽差', r => {
        const width = r.int(6, 28), extra = r.int(3, 13)
        const sum = 2 * width + extra
        return {
          context: `长方形花坛周长 ${2 * sum} 米，长比宽多 ${extra} 米。`, question: '长和宽各多少米？',
          relation: `一条长和一条宽的和等于半周长，是 ${sum} 米。长比宽多 ${extra} 米。`,
          work: `（${sum}－${extra}）÷ 2＝${width}（宽）\n${width}＋${extra}＝${width + extra}（长）`,
          answer: `长 ${width + extra} 米，宽 ${width} 米。`,
        }
      }, ['H5']),
      relationshipVariant('half-perimeter-ratio', '半周长与长宽倍数', r => {
        const width = r.int(4, 16), times = r.int(2, 5)
        const sum = width * (times + 1)
        return {
          context: `长方形的周长是 ${2 * sum} 厘米，长是宽的 ${times} 倍。`, question: '它的长和宽各是多少厘米？',
          relation: `宽是 1 份，长是 ${times} 份。一条长与一条宽合计 ${sum} 厘米。`,
          work: `${sum} ÷（${times}＋1）＝${width}（宽）\n${width} × ${times}＝${width * times}（长）`,
          answer: `长 ${width * times} 厘米，宽 ${width} 厘米。`,
        }
      }),
      relationshipVariant('equal-cut', '两条各剪同样长的一段', r => {
        const short = r.int(4, 14), cut = r.int(3, 11), times = r.int(2, 5)
        const diff = (times - 1) * short
        return {
          context: `两条纸带长 ${short * times + cut} 厘米和 ${short + cut} 厘米。两条各剪去同样长的一段后，长纸带剩下的是短纸带剩下的 ${times} 倍。`,
          question: '每条剪去了多少厘米？',
          relation: `剪前剪后两条纸带都相差 ${diff} 厘米。剪后短纸带是 1 份，长纸带是 ${times} 份。短纸带原长 ${short + cut} 厘米。`,
          work: `${diff} ÷（${times}－1）＝${short}（短纸带剩下的）\n${short + cut}－${short}＝${cut}（剪去的）`,
          answer: `${cut} 厘米`,
        }
      }, ['H18']),
      relationshipVariant('equal-length', '由截取后的长度反推原长', r => {
        const short = r.int(3, 10), times = r.int(2, 4), secondCut = r.int(2, 9)
        const length = times * short + secondCut
        const firstCut = length - short
        const diff = firstCut - secondCut
        return {
          context: `两根绳子原来一样长，第一根剪去 ${firstCut} 米，第二根剪去 ${secondCut} 米。这时第二根剩下的是第一根的 ${times} 倍。`,
          question: '原来每根长多少米？',
          relation: `剪后第一根剩下 1 份，第二根剩下 ${times} 份，相差 ${diff} 米。第一根原来比现在长 ${firstCut} 米。`,
          work: `${diff} ÷（${times}－1）＝${short}（第一根剩下的）\n${short}＋${firstCut}＝${length}（原长）`,
          answer: `${length} 米`,
        }
      }, ['H19', 'L14']),
    ] },
    { id: 'three', label: '多个数量的和差倍', variants: [
      relationshipVariant('chain-difference', '三个数量的连续差', r => {
        const c = r.int(8, 27), first = r.int(2, 10), second = r.int(2, 10), b = c + second, a = b + first
        const total = a + b + c
        return {
          context: `三个小组共折了 ${total} 架纸飞机。甲比乙多 ${first} 架，乙比丙多 ${second} 架。`, question: '三个组各折了多少架？',
          relation: `丙是 1 份，乙是 1 份多 ${second} 架，甲是 1 份多 ${first + second} 架。三组合计 ${total} 架。`,
          work: `（${total}－${second}－${first + second}）÷ 3＝${c}（丙）\n${c}＋${second}＝${b}（乙）\n${c}＋${first + second}＝${a}（甲）`,
          answer: `甲 ${a} 架，乙 ${b} 架，丙 ${c} 架。`,
        }
      }, [{ id: 'L4', answer: '第一组 141 个，第二组 131 个，第三组 148 个。' }, 'H7']),
      relationshipVariant('chain-ratio', '三个数量的连续倍数', r => {
        const c = r.int(3, 14), bc = r.int(2, 4), ab = r.int(2, 4), b = c * bc, a = b * ab
        const total = a + b + c
        return {
          context: `三盒弹珠共有 ${total} 颗。甲盒是乙盒的 ${ab} 倍，乙盒是丙盒的 ${bc} 倍。`, question: '三盒各有多少颗？',
          relation: `丙是 1 份，乙是 ${bc} 份，甲是 ${ab * bc} 份。三盒共 ${total} 颗。`,
          work: `${total} ÷（1＋${bc}＋${ab * bc}）＝${c}（丙）\n${c} × ${bc}＝${b}（乙）\n${c} × ${ab * bc}＝${a}（甲）`,
          answer: `甲 ${a} 颗，乙 ${b} 颗，丙 ${c} 颗。`,
        }
      }, [{ id: 'L9', answer: '甲是 63，乙是 21，丙是 7。' }, 'H14']),
      relationshipVariant('offsets', '三个数量中的倍数与余数', r => {
        const b = r.int(7, 18), red = r.int(2, 4), blue = r.int(2, 4), more = r.int(1, 5), less = r.int(1, 5)
        const a = b * red + more, c = b * blue - less
        const total = a + b + c
        return {
          context: `红、黄、蓝气球共有 ${total} 个。红气球比黄气球的 ${red} 倍多 ${more} 个，蓝气球比黄气球的 ${blue} 倍少 ${less} 个。`, question: '三种气球各有多少个？',
          relation: `黄气球是 1 份，红气球是 ${red} 份多 ${more} 个，蓝气球是 ${blue} 份少 ${less} 个。三种合计 ${total} 个。`,
          work: `（${total}－${more}＋${less}）÷（${red}＋1＋${blue}）＝${b}（黄）\n${b} × ${red}＋${more}＝${a}（红）\n${b} × ${blue}－${less}＝${c}（蓝）`,
          answer: `红 ${a} 个，黄 ${b} 个，蓝 ${c} 个。`,
        }
      }, [{ id: 'L8', answer: '红 90 个，黄 30 个，白 5 个。' }, 'P7', 'P9', 'P10', 'H15']),
      relationshipVariant('chain-offset', '连续的几倍多几', r => {
        const c = r.int(3, 10), ab = r.int(2, 4), bc = r.int(2, 4), u = r.int(1, 4), v = r.int(1, 4)
        const b = bc * c + v, a = ab * b + u
        const total = a + b + c
        const extra = ab * v + u
        return {
          context: `甲、乙、丙共集了 ${total} 枚邮票。乙比丙的 ${bc} 倍多 ${v} 枚，甲比乙的 ${ab} 倍多 ${u} 枚。`,
          question: '他们各有多少枚？',
          relation: `丙是 1 份，乙是 ${bc} 份多 ${v} 枚，甲是 ${ab * bc} 份多 ${extra} 枚。三人合计 ${total} 枚。`,
          work: `（${total}－${v}－${extra}）÷（1＋${bc}＋${ab * bc}）＝${c}（丙）\n${c} × ${bc}＋${v}＝${b}（乙）\n${c} × ${ab * bc}＋${extra}＝${a}（甲）`,
          answer: `甲 ${a} 枚，乙 ${b} 枚，丙 ${c} 枚。`,
        }
      }, [{ id: 'L11', answer: '甲班 6 人，乙班 31 人，丙班 157 人。' }, 'L10']),
      relationshipVariant('adjust-three', '三方调整后倒推', r => {
        const side = r.int(10, 25), fromA = r.int(2, 7), fromC = r.int(2, 7)
        const total = side * 4
        return {
          context: `三个盒子原有 ${total} 颗珠子。甲给乙 ${fromA} 颗，丙又给乙 ${fromC} 颗后，甲和丙一样多，乙正好是甲、丙两盒之和。`,
          question: '三盒原来各有几颗？',
          relation: `转移后总数仍是 ${total} 颗，甲和丙各是 1 份，乙是 2 份。还原时甲加 ${fromA} 颗，丙加 ${fromC} 颗，乙减去收到的两笔。`,
          work: `${total} ÷（1＋2＋1）＝${side}（1 份）\n${side}＋${fromA}＝${side + fromA}（甲）\n${side} × 2－${fromA}－${fromC}＝${2 * side - fromA - fromC}（乙）\n${side}＋${fromC}＝${side + fromC}（丙）`,
          answer: `甲 ${side + fromA} 颗，乙 ${2 * side - fromA - fromC} 颗，丙 ${side + fromC} 颗。`,
        }
      }, ['L5', 'L22']),
    ] },
  ] satisfies RelationshipGroup[],
}

export default {
  ...lesson, practices: relationshipPracticeModes(lesson.groups),
} satisfies WorksheetLesson
