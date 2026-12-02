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
    ]),
  ] satisfies CoupletGroup[],
}

export default {
  ...lesson, practices: balancePracticeModes(lesson.groups),
} satisfies WorksheetLesson
