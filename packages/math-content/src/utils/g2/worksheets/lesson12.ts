import { balancePracticeModes, coupletLine, coupletVariant, type CoupletGroup } from './lesson12-practice'
import { group, variant, type Original, type WorksheetLesson, type WorksheetRandom } from './model'

type Balance = 'surplus' | 'mixed' | 'shortage'
type Target = '人数' | '物品数' | '两者'

function sharing(balance: Balance, target: Target, originals: Original[]) {
  return variant(`${balance}-${{ 人数: 'people', 物品数: 'items', 两者: 'both' }[target]}`, target === '两者' ? '求人数和物品数' : `求${target}`, r => {
    const people = r.int(4, 18)
    const small = r.int(2, 7)
    const extra = r.int(1, 4)
    const large = small + extra
    const difference = people * extra
    const surplus = { surplus: difference + r.int(1, 7), mixed: r.int(1, difference - 1), shortage: -r.int(1, small) }[balance]
    const total = people * small + surplus
    const [item, unit] = r.pick([['贴纸', '张'], ['彩笔', '支'], ['书签', '枚'], ['跳绳', '根']] as const)
    const describe = (amount: number) => amount === 0 ? '恰好分完' : amount > 0 ? `还剩${amount}${unit}` : `还缺${-amount}${unit}`
    const question = target === '人数' ? '有几位同学？' : target === '物品数' ? `共有多少${unit}${item}？` : `有几位同学？共有多少${unit}${item}？`
    const answer = target === '人数' ? `${people}位` : target === '物品数' ? `${total}${unit}` : `${people}位同学，${total}${unit}${item}`
    return { text: `把一批${item}分给同一组同学。每人分${small}${unit}，${describe(surplus)}。每人分${large}${unit}，${describe(surplus - difference)}。${question}`, answer }
  }, originals)
}

function seating(r: WorksheetRandom, empty: number, missing: number) {
  const capacity = r.int(Math.max(5, missing + 2), 10)
  const tables = r.int(capacity * empty + missing + 2, capacity * empty + missing + 12)
  const people = (tables - empty) * capacity - missing
  const second = [
    empty ? `有${empty}张整桌空着` : '',
    missing ? `有一桌只坐了${capacity - missing}人` : '',
  ].filter(Boolean).join('，')
  const surplus = people - tables * (capacity - 1)
  return {
    context: `班会排座位。每桌坐${capacity - 1}人，还有${surplus}人没有座位。改为每桌最多坐${capacity}人，${second}，其余桌子坐满。`,
    question: '有多少张桌子、多少人？', answer: `${tables}张桌子，${people}人`,
    couplet: [coupletLine(`每桌坐${capacity - 1}人`, surplus, '人'), coupletLine(`每桌坐${capacity}人`, -empty * capacity - missing, '人')] as const,
  }
}

const lesson = {
  seq: 12, title: '盈亏问题初步',
  groups: [
    group('surplus', '盈盈问题', [
      sharing('surplus', '人数', []), sharing('surplus', '物品数', ['H2']),
      sharing('surplus', '两者', [{ id: 'L2', answer: '7只小猴，79个桃子' }, { id: 'L2-1', answer: '101支笔，10位小朋友' }]),
    ]),
    group('mixed', '盈亏问题', [
      sharing('mixed', '人数', ['H1']), sharing('mixed', '物品数', ['L1']),
      sharing('mixed', '两者', [{ id: 'L1-1', answer: '9人，43块砖' }]),
      coupletVariant('packages', '统一整袋与散件的单位', r => {
        const perBag = r.int(4, 9), left = r.int(2, 4), short = r.int(1, 3), each = r.int(2, 5)
        const people = (left + short) * perBag
        return {
          context: `分面包，每袋有${perBag}个。每人分${each}个，余${left}整袋。每人分${each + 1}个，缺${short}整袋。`,
          question: '共有多少人、多少袋面包？', answer: `${people}人，${people * each / perBag + left}袋`,
          couplet: [coupletLine(`每人分${each}个`, left * perBag, '个'), coupletLine(`每人分${each + 1}个`, -short * perBag, '个')],
        }
      }, ['L13', { id: 'H13', answer: '20人，55个面包' }, 'H14']),
    ]),
    group('shortage', '亏亏问题', [
      sharing('shortage', '人数', []), sharing('shortage', '物品数', []),
      sharing('shortage', '两者', [{ id: 'L3', answer: '7天，20个苹果' }, { id: 'L3-1', answer: '3个小朋友，14个草莓' }]),
      coupletVariant('short-in-packs', '两次不足，单位不同', r => {
        const pack = r.int(4, 9), sets = r.int(2, 5), each = r.int(2, 5), people = pack * sets
        return {
          context: `每袋有${pack}枚棋子。每人分${each}枚，还差一整袋；每人分${each + 1}枚，还差${pack + people}枚。`,
          question: '现有多少整袋棋子？', answer: `${each * sets - 1}袋`,
          couplet: [coupletLine(`每人分${each}枚`, -pack, '枚'), coupletLine(`每人分${each + 1}枚`, -pack - people, '枚')],
        }
      }, ['L14']),
      coupletVariant('missing-recipients', '几人完全没分到', r => {
        const quota = r.int(3, 7), groups = r.int(2, 6), missed = r.int(1, 4)
        const total = quota * (quota + 1) * groups
        return {
          context: `整份发卡片。每人发${quota}张，最后有${missed}人没领到。每人发${quota + 1}张，最后有${missed + groups}人没领到。两次都没有散张剩下。`,
          question: '共有多少人？', answer: `${total / quota + missed}人`,
          couplet: [coupletLine(`每人发${quota}张`, -quota * missed, '张'), coupletLine(`每人发${quota + 1}张`, -(quota + 1) * (missed + groups), '张')],
        }
      }, ['L5-1']),
    ]),
    group('exact', '一次恰好分完', [
      variant('remaining', '恰好与剩余', r => {
        const count = r.int(4, 18), each = r.int(4, 9), less = r.int(1, 3)
        return { text: `给小组分书，每组${each}本正好分完。如果每组少分${less}本，就会剩${less * count}本。有几个小组、多少本书？`, answer: `${count}组，${count * each}本` }
      }, [{ id: 'H4', answer: '8只小猫，88条鱼' }]),
      variant('insufficient', '恰好与不足', r => {
        const count = r.int(4, 18), each = r.int(3, 8), more = r.int(1, 3)
        return { text: `每个小队分${each}根跳绳，正好分完。每队改分${each + more}根，还缺${more * count}根。共有几个小队、多少根跳绳？`, answer: `${count}队，${count * each}根` }
      }, [{ id: 'H3', answer: '9位同学，27个玩具' }, { id: 'H5', answer: '33个班，66个足球' }]),
    ]),
    group('changed', '分配方案变化', [
      coupletVariant('empty-tables', '空出整桌', r => seating(r, r.int(1, 2), 0), [{ id: 'H6', answer: '16辆车，975个学生' }, { id: 'H7', answer: '4名导游，30名学生' }]),
      coupletVariant('partial-table', '有桌未坐满', r => seating(r, 0, r.int(1, 4)), []),
      coupletVariant('empty-and-partial', '既空整桌又有一桌未满', r => seating(r, r.int(1, 2), r.int(1, 4)), ['L5']),
      coupletVariant('compare-empty', '比较空整桌与空座位', r => {
        const large = r.int(6, 12), vacant = r.int(1, 3), desks = large - vacant
        return {
          context: `每桌坐${large}人，可恰好空出一整桌。若每桌最多坐${large - 1}人，每张桌子都要用，最后一桌还空${vacant}个座位。`,
          question: '共有几张桌子、多少人？', answer: `${desks}张桌子，${large * (desks - 1)}人`,
          couplet: [coupletLine(`每桌坐${large}人`, -large, '人'), coupletLine(`每桌坐${large - 1}人`, -vacant, '人')],
        }
      }, ['H8', { id: 'H9', answer: '6间宿舍，40名新生' }]),
      coupletVariant('third-plan', '由两种情况推算第三种方案', r => {
        const small = r.int(3, 6), large = small + 2, desks = r.int(large, large + 10), missing = r.int(1, 2)
        const people = desks * large - missing, third = large + r.int(3, 6)
        const surplus = people - desks * small
        const context = `每桌坐${small}人，还有${surplus}人站着。每桌可坐${large}人，所有人坐下后有${missing}个空位。`
        return {
          context, drawContext: `${context}还打算试试每桌最多坐${third}人的方案。把前两种方案画成对联。`,
          question: `如果每桌最多坐${third}人，可以空出多少张整桌？求最多桌数。`, answer: `${desks - Math.ceil(people / third)}张`,
          couplet: [coupletLine(`每桌坐${small}人`, surplus, '人'), coupletLine(`每桌坐${large}人`, -missing, '人')],
        }
      }, ['H12']),
      coupletVariant('added', '增加分配对象', r => {
        const desks = r.int(4, 12), extra = r.int(1, 3), each = r.int(4, 8), missing = r.int(1, 3)
        const pupils = (desks + extra) * each - missing
        const surplus = pupils - desks * (each - 1)
        return {
          context: `每桌坐${each - 1}人，剩${surplus}人站着。又搬来${extra}张桌子，每桌可坐${each}人，大家坐好后共有${missing}个空位。`,
          question: '原来有几张桌子？', answer: `${desks}张`,
          couplet: [coupletLine(`每桌坐${each - 1}人`, surplus, '人'), coupletLine(`每桌坐${each}人`, extra * each - missing, '人')],
        }
      }, ['L11']),
      coupletVariant('removed', '减少分配对象', r => {
        const removed = r.int(1, 3), each = r.int(4, 7), desks = r.int(removed * each + 2, removed * each + 12), left = r.int(1, 4)
        const people = (desks - removed) * each + left
        const surplus = people - desks * (each - 1)
        return {
          context: `每桌坐${each - 1}人，还有${surplus}人站着。搬走${removed}张桌子，每桌坐${each}人，还有${left}人站着。`,
          question: '原来有多少张桌子？', answer: `${desks}张`,
          couplet: [coupletLine(`每桌坐${each - 1}人`, surplus, '人'), coupletLine(`每桌坐${each}人`, left - removed * each, '人')],
        }
      }, ['L8', 'H15']),
      coupletVariant('both-changes', '分别增加和减少对象', r => {
        const added = r.int(1, 3), removed = r.int(1, 3), smaller = r.int(3, 7)
        const desks = smaller * (added + removed) + removed
        return {
          context: `增加${added}张桌子，每桌坐${smaller}人刚好坐满。若从原先的桌数减少${removed}张，每桌坐${smaller + 1}人也刚好坐满。`,
          question: '原来有几张桌子？共有多少人？', answer: `${desks}张桌子，${(desks + added) * smaller}人`,
          couplet: [coupletLine(`每桌坐${smaller}人`, added * smaller, '人'), coupletLine(`每桌坐${smaller + 1}人`, -removed * (smaller + 1), '人')],
        }
      }, ['L9']),
      coupletVariant('different-share', '部分对象分得不同', r => {
        const pairs = r.int(3, 9), each = r.int(3, 8), spare = r.int(1, pairs)
        const shortage = 4 * pairs - spare
        return {
          context: `每人分${each}张纸，还剩${spare}张。若一半的人各分${each + 1}张，另一半各分${each + 3}张，还缺${shortage}张。`,
          question: '共有多少人？', answer: `${2 * pairs}人`,
          couplet: [coupletLine(`每人分${each}张`, spare, '张'), coupletLine(`每人分${each + 2}张`, -shortage, '张')],
        }
      }, ['L10', 'L12']),
    ]),
    group('time', '时间与分段', [
      coupletVariant('early', '提前完成', r => {
        const fast = r.int(4, 9), early = r.int(1, 3), days = r.int(fast * early + 2, fast * early + 12)
        const pages = fast * (days - early)
        const surplus = pages - (fast - 1) * days
        return {
          context: `按计划天数，每天读${fast - 1}页还剩${surplus}页。若每天读${fast}页，恰好提前${early}天读完。`,
          question: '原计划几天？书有多少页？', answer: `${days}天，${pages}页`,
          couplet: [coupletLine(`每天读${fast - 1}页`, surplus, '页'), coupletLine(`每天读${fast}页`, -fast * early, '页')],
        }
      }, [{ id: 'L4', answer: '10天，63道题' }, { id: 'H11', answer: '10天，63道题' }]),
      coupletVariant('late', '延后完成', r => {
        const slow = r.int(3, 7), late = r.int(1, 3), days = r.int(slow * late + 2, slow * late + 12)
        const pages = slow * (days + late)
        const shortage = (slow + 1) * days - pages
        return {
          context: `每天读${slow}页，要比计划多读${late}天才读完。如果每天安排${slow + 1}页，计划天数的阅读量比全书多${shortage}页。`,
          question: '原计划多少天？', answer: `${days}天`,
          couplet: [coupletLine(`每天读${slow}页`, slow * late, '页'), coupletLine(`每天读${slow + 1}页`, -shortage, '页')],
        }
      }, ['L7']),
      coupletVariant('early-and-late', '同一路程的提前与迟到', r => {
        const unit = r.int(4, 9), slow = unit * 5, fast = unit * 6, early = r.int(1, 4), late = r.int(1, 4)
        const onTime = 5 * late + 6 * early
        return {
          context: `小禾每天同一时刻出发。每分钟走${slow}米会迟到${late}分钟，每分钟走${fast}米会提前${early}分钟。`,
          question: '家到学校有多少米？', answer: `${slow * (onTime + late)}米`,
          couplet: [coupletLine(`每分钟走${slow}米`, slow * late, '米'), coupletLine(`每分钟走${fast}米`, -fast * early, '米')],
        }
      }, ['H10']),
      coupletVariant('part-period', '只在部分时段改变用量', r => {
        const normal = r.int(3, 7), last = r.int(2, 4), added = r.int(2, 5), early = r.int(1, 2)
        const days = last * added + early * (normal + 1)
        return {
          context: `前些天每天折${normal}只纸鹤，最后${last}天每天多折${added}只，正好按期完成。如果从头到尾每天折${normal + 1}只，可提前${early}天完成。`,
          question: '要折多少只纸鹤？', answer: `${normal * days + last * added}只`,
          couplet: [coupletLine(`每天折${normal}只`, last * added, '只'), coupletLine(`每天折${normal + 1}只`, -(normal + 1) * early, '只')],
        }
      }, ['L6']),
      variant('two-increases', '两次加快进度求总页数', r => {
        const first = r.int(2, 6), middle = r.int(4, 10), last = r.int(4, 10)
        const increase = r.int(2, 4), early = increase * 2
        const days = first + middle * 2 + last + early
        const daily = middle + last
        return {
          text: `小禾原计划每天读同样多的页数，${days}天读完一本书。按计划读了${first}天，接着每天多读${increase}页。这样读了${middle * 2}天后，每天又多读${increase}页，结果提前${early}天读完。全书有多少页？`,
          answer: `最后一段读了${last}天，两段共多读${middle * 2}×${increase}＋${last}×${increase * 2}＝${daily * early}页。原计划每天读${daily * early}÷${early}＝${daily}页，全书有${days}×${daily}＝${days * daily}页。`,
          gradingAnswer: `${days * daily}页`,
        }
      }, ['S1']),
      variant('school-bell', '根据出发时间求上课时刻', r => {
        const unit = r.int(10, 16), slow = unit * 4, fast = unit * 5
        const late = r.int(2, 6), early = r.int(2, 5), minutes = 4 * late + 5 * early
        const hour = r.int(8, 9)
        return {
          text: `小禾早晨${hour - 1}点${60 - minutes}分从家出发去上学。每分钟走${slow}米会迟到${late}分钟，每分钟走${fast}米会提前${early}分钟到校。学校早晨几点整上课？`,
          answer: `从出发到上课有（${slow}×${late}＋${fast}×${early}）÷${unit}＝${minutes}分钟，所以上课时间是早晨${hour}点整。`,
          gradingAnswer: `钟点 ${hour}`,
        }
      }, [{ id: 'S2', answer: '早晨8点整' }]),
    ]),
    group('range', '范围与最值', [
      variant('partial-maximum', '最后一人没分足，求最多有多少', r => {
        const small = r.int(3, 7), large = small + 2, left = r.int(6, 16)
        // 缺的颗数小于大份，且与剩余颗数的和必须是偶数。
        const missing = large - 1 - (left + large - 1) % 2
        const people = (left + missing) / 2, total = small * people + left
        return {
          text: `给一组小朋友分糖果，每人分${small}颗还剩${left}颗。改成每人分${large}颗，只有最后一个小朋友拿到了糖却没分足。最多有多少颗糖果？`,
          answer: `还缺1到${large - 1}颗，缺的颗数加${left}要能被2整除，所以最多缺${missing}颗。最多有（${left}＋${missing}）÷2＝${people}人，共${people}×${small}＋${left}＝${total}颗。`,
          gradingAnswer: `${total}颗`,
        }
      }, ['S3']),
      variant('room-overlap', '两种寝室安排，求所有可能人数', r => {
        const extra = r.int(3, 12), rooms = 3 * extra + 3
        const least = (rooms - 1) * 8 + 1, most = (rooms + extra) * 6
        return {
          text: `安排新生住宿，每间最多住8人，至少需要${rooms}间寝室。每间少住2人，至少需要的寝室就多${extra}间。新生可能有多少人？请从小到大写出所有可能的人数。`,
          answer: `每间住8人的范围是${least}～${rooms * 8}人，每间住6人的范围是${most - 5}～${most}人。两种安排都符合的有${least}人和${most}人。`,
          gradingAnswer: `较少 ${least}人，较多 ${most}人`,
        }
      }, [{ id: 'S4', answer: '257人或258人' }]),
      variant('group-gap', '两组分书，利用人数差缩小范围', r => {
        const books = 12 * r.int(4, 9)
        const firstMin = Math.floor(books / 5) + 1, secondMax = books / 3 - 1
        const gap = secondMax - firstMin
        return {
          text: `有${books}本书，第二组比第一组多${gap}人。书只分给第一组，每人4本有剩余，每人5本不够。只分给第二组，每人3本有剩余，每人4本不够。第二组有多少人？`,
          answer: `第一组每人5本不够，至少有${firstMin}人。第二组至少有${firstMin}＋${gap}＝${secondMax}人。每人3本还有剩余，第二组最多有${books}÷3－1＝${secondMax}人，所以正好有${secondMax}人。`,
          gradingAnswer: `${secondMax}人`,
        }
      }, ['S5']),
    ]),
  ] satisfies CoupletGroup[],
}

export default {
  ...lesson, practices: balancePracticeModes(lesson.groups),
} satisfies WorksheetLesson
