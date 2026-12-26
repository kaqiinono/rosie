import { sampleChickenRabbitType } from '../chicken-rabbit-worksheet'
import { flock, groupingPractice } from './lesson10-grouping'
import { supplementPractice } from './lesson10-supplement'
import { group, variant, type Original, type WorksheetLesson } from './model'

function bankFlock(id: string, chickens: number, rabbits: number) {
  return { id, answer: flock(chickens, rabbits) }
}

function classic(id: string, label: string, originals: Original[] = []) {
  return {
    ...variant(id, label, random => {
      const q = sampleChickenRabbitType(label, random.pick)
      return { text: q.text, answer: flock(q.chickens, q.rabbits) }
    }, originals),
    classic: true,
  }
}

function legOffset(more: boolean) {
  return variant(more ? 'diff-legs-plus' : 'diff-legs-minus', '头差＋腿倍' + (more ? '多几' : '少几'), r => {
    const rabbits = r.int(4, 12)
    const offset = r.int(1, 3)
    const chickens = 4 * rabbits + (more ? offset : -offset)
    return { text: `鸡比兔多 ${chickens - rabbits} 只，所有鸡的腿比所有兔的腿的 2 倍${more ? '多' : '少'} ${2 * offset} 条。鸡兔各有多少只？`, answer: flock(chickens, rabbits) }
  }, more ? [] : ['P11', bankFlock('L15', 28, 5)])
}

function headOffset(more: boolean) {
  return variant(more ? 'heads-plus-leg-diff' : 'heads-minus-leg-diff', '头倍' + (more ? '多几' : '少几') + '＋腿差', r => {
    const rabbits = r.int(5, 12)
    const offset = r.int(1, 4)
    const chickens = 3 * rabbits + (more ? offset : -offset)
    return { text: `鸡的只数比兔的 3 倍${more ? '多' : '少'} ${offset} 只。鸡腿总数比兔腿总数多 ${2 * chickens - 4 * rabbits} 条。鸡兔各有多少只？`, answer: flock(chickens, rabbits) }
  })
}

export default {
  seq: 10, title: '鸡兔同笼初步',
  groupingPractice,
  supplementPractice,
  groups: [
    group('relations', '头腿关系', [
      classic('headsum-legsum', '头和＋腿和', ['P1', bankFlock('L1', 10, 13), bankFlock('L2', 5, 5), bankFlock('H1', 22, 14)]),
      classic('headsum-legdiff', '头和＋腿差', ['P2', bankFlock('L3', 4, 20), bankFlock('L4', 10, 20)]),
      classic('headsum-legratio', '头和＋腿倍', [bankFlock('L10', 56, 14)]),
      classic('headdiff-legsum', '头差＋腿和', [bankFlock('L7', 14, 11), bankFlock('L8', 15, 20), bankFlock('P4', 16, 13), bankFlock('P12', 63, 37)]),
      classic('headdiff-legdiff', '头差＋腿差', [{ id: 'L26', answer: '5分硬币14枚，2分硬币11枚' }]),
      classic('headdiff-legratio', '头差＋腿倍', [bankFlock('L14', 12, 18)]),
      classic('headratio-legsum', '头倍＋腿和', [bankFlock('L11', 7, 14), bankFlock('L12', 10, 30)]),
      classic('headratio-legdiff', '头倍＋腿差', ['P6']),
      classic('headratio-legratio', '头倍＋腿倍'),
      classic('headsum-headdiff', '头和＋头差'), classic('headsum-headratio', '头和＋头倍'),
      classic('headdiff-headratio', '头差＋头倍'), classic('legsum-legdiff', '腿和＋腿差'),
      classic('legsum-legratio', '腿和＋腿倍'), classic('legdiff-legratio', '腿差＋腿倍'),
      classic('known', '已知其中一类'),
      variant('equal-heads', '两类只数相等', r => {
        const n = r.int(3, 22)
        return { text: `鸡和兔一样多，共有 ${6 * n} 条腿。鸡兔各有多少只？`, answer: flock(n, n) }
      }, [bankFlock('P3', 14, 14), bankFlock('L5', 12, 12), bankFlock('L6', 15, 15)]),
      variant('equal-legs', '两类总腿数相等', r => {
        const n = r.int(4, 20)
        return { text: `鸡兔共有 ${3 * n} 只，鸡腿总数恰好等于兔腿总数。鸡兔各有多少只？`, answer: flock(2 * n, n) }
      }),
      variant('reversed', '只数和腿数的比较方向相反', r => {
        const rabbits = r.int(6, 18)
        const chickens = rabbits + r.int(1, rabbits - 1)
        return { text: `鸡比兔多 ${chickens - rabbits} 只，兔腿总数却比鸡腿总数多 ${4 * rabbits - 2 * chickens} 条。鸡兔各有多少只？`, answer: flock(chickens, rabbits) }
      }),
      variant('hidden-heads', '由眼睛数换算头数', r => {
        const chickens = r.int(4, 18), rabbits = r.int(3, 15)
        return { text: `笼子里只有鸡和兔，每只都有两只眼睛。共有 ${2 * (chickens + rabbits)} 只眼睛、${2 * chickens + 4 * rabbits} 条腿。鸡兔各有多少只？`, answer: flock(chickens, rabbits) }
      }, [{ id: 'H3', answer: '鸵鸟10只，大象8只' }]),
    ]),
    group('offsets', '倍数带余量', [
      classic('headmore-legsum', '头倍多几＋腿和', [bankFlock('L9', 20, 8)]),
      classic('headless-legsum', '头倍少几＋腿和', [bankFlock('H17', 10, 24)]),
      classic('headsum-legmore', '头和＋腿倍多几', [bankFlock('P5', 68, 16), bankFlock('L13', 58, 14)]),
      classic('headsum-legless', '头和＋腿倍少几'), classic('headratio-legless', '头倍＋腿倍少几'),
      legOffset(true), legOffset(false), headOffset(true), headOffset(false),
      variant('headratio-legmore', '头倍＋腿倍多几', r => {
        const n = r.int(3, 16)
        return { text: `鸡是兔的 5 倍，鸡腿总数比兔腿总数的 2 倍多 ${2*n} 条。鸡兔各有多少只？`, answer: flock(5*n, n) }
      }),
    ]),
    group('changes', '数量变化', [
      classic('swap', '鸡兔互换', [bankFlock('S2', 34, 38)]),
      classic('lift', '抬脚数腿'), classic('equal-after', '增减后同样多'),
      variant('swap-difference', '由互换前后的变化求数量差', r => {
        const diff = r.int(3, 18)
        return { text: `把每只鸡换成一只兔，每只兔换成一只鸡，腿的总数比原来多 ${2*diff} 条。原来哪种动物多？多几只？`, answer: '原来鸡比兔多 ' + diff + ' 只' }
      }, ['S4']),
    ]),
    group('transfer', '两类对象迁移', [
      variant('shared-bread', '两人合吃一个面包', r => {
        const adults = r.int(5, 35)
        const pairs = r.int(4, 32)
        return {
          text: `一个大人吃2个面包，两个小孩合吃1个面包。大人和小孩共${adults + 2 * pairs}人，正好吃了${2 * adults + pairs}个面包。大人、小孩各有多少人？`,
          answer: `大人 ${adults} 人，小孩 ${2 * pairs} 人`,
        }
      }, [{ id: 'S1', answer: '大人33人，小孩66人' }]),
      variant('wheels', '车辆与轮数', r => {
        const bikes = r.int(4, 20), trikes = r.int(3, 18)
        return { text: `两轮车与三轮车共有 ${bikes+trikes} 辆，共有 ${2*bikes+3*trikes} 个轮子。两种车各有几辆？`, answer: `两轮车 ${bikes} 辆，三轮车 ${trikes} 辆` }
      }, [{ id: 'P7', answer: '自行车24辆，三轮车4辆' }]),
      variant('coins', '两种面值或单价', r => {
        const high = r.int(3, 16), low = r.int(4, 15)
        return { text: `储蓄罐里有 1 元和 5 角硬币 ${high+low} 枚，总面值 ${10*high+5*low} 角。两种硬币各有几枚？`, answer: `1 元硬币 ${high} 枚，5 角硬币 ${low} 枚` }
      }, [{ id: 'L16', answer: '5分硬币23枚，2分硬币13枚' }]),
      variant('seats', '两种容量', r => {
        const big = r.int(4, 15), small = r.int(3, 17)
        return { text: `有四人间和六人间共 ${small+big} 间，住满时共容纳 ${4*small+6*big} 人。各有多少间？`, answer: `四人间 ${small} 间，六人间 ${big} 间` }
      }),
      variant('score', '答对得分、答错扣分', r => {
        const right = r.int(7, 18), wrong = r.int(2, 5)
        return { text: `小明答了 ${right+wrong} 道题，每答对一题得 5 分，每答错一题扣 2 分，共得 ${5*right-2*wrong} 分。他答对、答错各几道？`, answer: `答对 ${right} 道，答错 ${wrong} 道` }
      }, [{ id: 'P8', answer: '答对9道，答错3道' }, 'L17', 'H5']),
      variant('damages', '完好有报酬、损坏要赔偿', r => {
        const intact = r.int(15, 35), broken = r.int(1, 4)
        return { text: `运送 ${intact+broken} 个玻璃杯，每个完好的得 3 元，打破一个要倒赔 5 元。最后得到 ${3*intact-5*broken} 元，打破了几个？`, answer: broken + ' 个' }
      }, ['L22', 'H10']),
    ]),
    group('multiple', '三类与四类对象', [
      variant('deduct', '先扣除已知一类', r => {
        const a = r.int(2, 7), b = r.int(3, 10), c = r.int(3, 10)
        return { text: `鸡、兔、蜘蛛共有 ${a+b+c} 只、${2*a+4*b+8*c} 条腿，其中蜘蛛有 ${c} 只，每只蜘蛛有 8 条腿。鸡兔各有多少只？`, answer: flock(a,b) }
      }, ['L28','L29','L30','L31']),
      variant('deduct-outside-count', '总数外的已知贡献', r => {
        const boys = r.int(5, 23)
        const girls = r.int(8, 24)
        const teacher = r.int(4, 8)
        return {
          text: `老师带 ${boys + girls} 名学生栽树。老师栽了 ${teacher} 棵，男生每人栽 3 棵，女生每人栽 2 棵，师生一共栽了 ${teacher + 3 * boys + 2 * girls} 棵。男生、女生分别有几人？`,
          answer: `男生 ${boys} 人，女生 ${girls} 人`,
        }
      }, [{ id: 'P13', answer: '男生15人，女生35人' }, 'H26']),
      variant('combine', '合并同类后再拆分', r => {
        const ducks = r.int(3, 9), chickens = ducks+r.int(1,5), rabbits = r.int(3, 11)
        return { text: `鸡、鸭、兔共 ${chickens+ducks+rabbits} 只，共有 ${2*(chickens+ducks)+4*rabbits} 条腿。鸡比鸭多 ${chickens-ducks} 只。三种动物各有多少只？`, answer: `鸡 ${chickens} 只，鸭 ${ducks} 只，兔 ${rabbits} 只` }
      }, ['L34', { id:'S3', answer:'蜘蛛5只，蜻蜓7只，蝉6只' }]),
      variant('paired', '把等量两类配成一组', r => {
        const pairs = r.int(2, 12), bananas = r.int(2, 10)
        return { text: `苹果、梨、香蕉共 ${2*pairs+bananas} 千克，苹果和梨一样重。苹果每千克 2 元，梨 6 元，香蕉 3 元，一共 ${8*pairs+3*bananas} 元。三种水果各多少千克？`, answer: `苹果、梨各 ${pairs} 千克，香蕉 ${bananas} 千克` }
      }, [{id:'L35',answer:'苹果、梨各13千克，香蕉14千克'}, { id: 'P15', answer: '甲类100张，乙类150张，丙类150张' }]),
      variant('legs-and-horns', '按脚数合并，再用犄角数拆分', r => {
        const rhinos = r.int(3, 10), antelopes = r.int(2, 9), peacocks = r.int(4, 12)
        return {
          text: `犀牛、羚羊、孔雀共 ${rhinos+antelopes+peacocks} 只，有 ${4*(rhinos+antelopes)+2*peacocks} 只脚、${rhinos+2*antelopes} 个角。犀牛 4 脚 1 角，羚羊 4 脚 2 角，孔雀 2 脚无角。三类各几只？`,
          answer: `犀牛 ${rhinos} 只，羚羊 ${antelopes} 只，孔雀 ${peacocks} 只`,
        }
      }, ['P14']),
      variant('paired-same-legs', '脚数相同的两类按倍数拆开', r => {
        const chickens = r.int(4, 13), rabbits = r.int(2, 7), ratio = r.int(2, 4)
        const turtles = ratio*rabbits
        return {
          text: `鸡、龟、兔共 ${chickens+turtles+rabbits} 只、${2*chickens+4*(turtles+rabbits)} 条腿，龟是兔的 ${ratio} 倍，三类各几只？`,
          answer: `鸡 ${chickens} 只，龟 ${turtles} 只，兔 ${rabbits} 只`,
        }
      }, ['H25']),
      variant('three-prizes', '三档奖金总额与整数限制', r => {
        const first = r.int(1, 3), second = r.int(7, 14), total = r.int(35, 75)
        return {
          text: `抽奖共 ${total} 人中奖，三等奖每人 50 元，二等奖每人 250 元，一等奖每人 1000 元。奖金合计 ${50*total+950*first+200*second} 元。二等奖有几人？`,
          answer: `${second} 人`,
        }
      }, ['H27']),
      variant('wings', '由总腿数确定蜘蛛，再由翅膀拆分', r => {
        const spiders = r.int(3, 9), dragonflies = r.int(3, 8), cicadas = r.int(4, 12)
        return {
          text: `蜘蛛、蜻蜓、蝉共 ${spiders+dragonflies+cicadas} 只、${8*spiders+6*(dragonflies+cicadas)} 条腿、${2*dragonflies+cicadas} 对翅膀。蜘蛛 8 腿无翅膀，蜻蜓 6 腿 2 对翅膀，蝉 6 腿 1 对翅膀。三类各几只？`,
          answer: `蜘蛛 ${spiders} 只，蜻蜓 ${dragonflies} 只，蝉 ${cicadas} 只`,
        }
      }, ['H28']),
      variant('wings-difference', '按数量差补组，再同时利用腿和翅膀', r => {
        const dragonflies = r.int(3, 8), diff = r.int(2, 7), spiders = dragonflies+diff, cicadas = r.int(4, 12)
        return {
          text: `蜘蛛、蜻蜓、蝉共 ${8*spiders+6*(dragonflies+cicadas)} 条腿、${2*dragonflies+cicadas} 对翅膀。蜘蛛 8 腿无翅膀，蜻蜓 6 腿 2 对翅膀，蝉 6 腿 1 对翅膀。蜘蛛比蜻蜓多 ${diff} 只。三类各几只？`,
          answer: `蜘蛛 ${spiders} 只，蜻蜓 ${dragonflies} 只，蝉 ${cicadas} 只`,
        }
      }, ['H29']),
      variant('change-rate', '已知两种贡献的倍数与总量', r => {
        const n = r.int(3, 9), ratio = r.int(2, 5)
        return {
          text: `每 5 分钟，A 类变色龙每只变色 4 次，B 类变色龙每只变色 7 次。B 类是 A 类的 ${ratio} 倍，一小时共变色 ${12*n*(4+7*ratio)} 次。A 类有几只？`,
          answer: `${n} 只`,
        }
      }, ['H4']),
      variant('four', '四类对象配组后再拆分', r => {
        const b = r.int(3, 12), c = r.int(3, 12)
        return { text: `四组同学分苹果，每人依次得 3、4、5、6 个。第一组人数是第二组的 2 倍，第三、四组人数相等，第二、三组共有 ${b+c} 人。一共分了 ${10*b+11*c} 个苹果，各组有多少人？`, answer: `依次为 ${2*b}、${b}、${c}、${c} 人` }
      }, ['S7']),
    ]),
  ],
} satisfies WorksheetLesson
