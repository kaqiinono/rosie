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
  return { text: `班会排座位。每桌坐${capacity - 1}人，还有${people - tables * (capacity - 1)}人没有座位。改为每桌最多坐${capacity}人，${second}，其余桌子坐满。有多少张桌子、多少人？`, answer: `${tables}张桌子，${people}人` }
}

export default {
  seq: 12, title: '盈亏问题初步',
  groups: [
    group('surplus', '盈盈问题', [
      sharing('surplus', '人数', []), sharing('surplus', '物品数', ['H2']),
      sharing('surplus', '两者', [{ id: 'L2', answer: '7只小猴，79个桃子' }, { id: 'L2-1', answer: '101支笔，10位小朋友' }]),
    ]),
    group('mixed', '盈亏问题', [
      sharing('mixed', '人数', ['H1']), sharing('mixed', '物品数', ['L1']),
      sharing('mixed', '两者', [{ id: 'L1-1', answer: '9人，43块砖' }]),
      variant('packages', '统一整袋与散件的单位', r => {
        const perBag = r.int(4, 9), left = r.int(2, 4), short = r.int(1, 3), each = r.int(2, 5)
        const people = (left + short) * perBag
        return { text: `分面包，每袋有${perBag}个。每人分${each}个，余${left}整袋。每人分${each + 1}个，缺${short}整袋。共有多少人、多少袋面包？`, answer: `${people}人，${people * each / perBag + left}袋` }
      }, ['L13', { id: 'H13', answer: '20人，55个面包' }, 'H14']),
    ]),
    group('shortage', '亏亏问题', [
      sharing('shortage', '人数', []), sharing('shortage', '物品数', []),
      sharing('shortage', '两者', [{ id: 'L3', answer: '7天，20个苹果' }, { id: 'L3-1', answer: '3个小朋友，14个草莓' }]),
      variant('short-in-packs', '两次不足，单位不同', r => {
        const pack = r.int(4, 9), sets = r.int(2, 5), each = r.int(2, 5), people = pack * sets
        return { text: `每袋有${pack}枚棋子。每人分${each}枚，还差一整袋；每人分${each + 1}枚，还差${pack + people}枚。现有多少整袋棋子？`, answer: `${each * sets - 1}袋` }
      }, ['L14']),
      variant('missing-recipients', '几人完全没分到', r => {
        const quota = r.int(3, 7), groups = r.int(2, 6), missed = r.int(1, 4)
        const total = quota * (quota + 1) * groups
        return { text: `整份发卡片。每人发${quota}张，最后有${missed}人没领到。每人发${quota + 1}张，最后有${missed + groups}人没领到。两次都没有散张剩下。共有多少人？`, answer: `${total / quota + missed}人` }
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
      variant('empty-tables', '空出整桌', r => seating(r, r.int(1, 2), 0), [{ id: 'H6', answer: '16辆车，975个学生' }, { id: 'H7', answer: '4名导游，30名学生' }]),
      variant('partial-table', '有桌未坐满', r => seating(r, 0, r.int(1, 4))),
      variant('empty-and-partial', '既空整桌又有一桌未满', r => seating(r, r.int(1, 2), r.int(1, 4)), ['L5']),
      variant('compare-empty', '比较空整桌与空座位', r => {
        const large = r.int(6, 12), vacant = r.int(1, 3), desks = large - vacant
        return { text: `每桌坐${large}人，可恰好空出一整桌。若每桌最多坐${large - 1}人，每张桌子都要用，最后一桌还空${vacant}个座位。共有几张桌子、多少人？`, answer: `${desks}张桌子，${large * (desks - 1)}人` }
      }, ['H8', { id: 'H9', answer: '6间宿舍，40名新生' }]),
      variant('third-plan', '由两种情况推算第三种方案', r => {
        const small = r.int(3, 6), large = small + 2, desks = r.int(large, large + 10), missing = r.int(1, 2)
        const people = desks * large - missing, third = large + r.int(3, 6)
        return { text: `每桌坐${small}人，还有${people - desks * small}人站着。每桌可坐${large}人，所有人坐下后有${missing}个空位。如果每桌最多坐${third}人，可以空出多少张整桌？求最多桌数。`, answer: `${desks - Math.ceil(people / third)}张` }
      }, ['H12']),
      variant('added', '增加分配对象', r => {
        const desks = r.int(4, 12), extra = r.int(1, 3), each = r.int(4, 8), missing = r.int(1, 3)
        const pupils = (desks + extra) * each - missing
        return { text: `每桌坐${each - 1}人，剩${pupils - desks * (each - 1)}人站着。又搬来${extra}张桌子，每桌可坐${each}人，大家坐好后共有${missing}个空位。原来有几张桌子？`, answer: `${desks}张` }
      }, ['L11']),
      variant('removed', '减少分配对象', r => {
        const removed = r.int(1, 3), each = r.int(4, 7), desks = r.int(removed * each + 2, removed * each + 12), left = r.int(1, 4)
        const people = (desks - removed) * each + left
        return { text: `每桌坐${each - 1}人，还有${people - desks * (each - 1)}人站着。搬走${removed}张桌子，每桌坐${each}人，还有${left}人站着。原来有多少张桌子？`, answer: `${desks}张` }
      }, ['L8', 'H15']),
      variant('both-changes', '分别增加和减少对象', r => {
        const added = r.int(1, 3), removed = r.int(1, 3), smaller = r.int(3, 7)
        const desks = smaller * (added + removed) + removed
        return { text: `增加${added}张桌子，每桌坐${smaller}人刚好坐满。若从原先的桌数减少${removed}张，每桌坐${smaller + 1}人也刚好坐满。原来有几张桌子？共有多少人？`, answer: `${desks}张桌子，${(desks + added) * smaller}人` }
      }, ['L9']),
      variant('different-share', '部分对象分得不同', r => {
        const pairs = r.int(3, 9), each = r.int(3, 8), spare = r.int(1, pairs)
        return { text: `每人分${each}张纸，还剩${spare}张。若一半的人各分${each + 1}张，另一半各分${each + 3}张，还缺${4 * pairs - spare}张。共有多少人？`, answer: `${2 * pairs}人` }
      }, ['L10', 'L12']),
    ]),
    group('time', '时间与分段', [
      variant('early', '提前完成', r => {
        const fast = r.int(4, 9), early = r.int(1, 3), days = r.int(fast * early + 2, fast * early + 12)
        const pages = fast * (days - early)
        return { text: `按计划天数，每天读${fast - 1}页还剩${pages - (fast - 1) * days}页。若每天读${fast}页，恰好提前${early}天读完。原计划几天？书有多少页？`, answer: `${days}天，${pages}页` }
      }, [{ id: 'L4', answer: '10天，63道题' }, { id: 'H11', answer: '10天，63道题' }]),
      variant('late', '延后完成', r => {
        const slow = r.int(3, 7), late = r.int(1, 3), days = r.int(slow * late + 2, slow * late + 12)
        const pages = slow * (days + late)
        return { text: `每天读${slow}页，要比计划多读${late}天才读完。如果每天安排${slow + 1}页，计划天数的阅读量比全书多${(slow + 1) * days - pages}页。原计划多少天？`, answer: `${days}天` }
      }, ['L7']),
      variant('early-and-late', '同一路程的提前与迟到', r => {
        const unit = r.int(4, 9), slow = unit * 5, fast = unit * 6, early = r.int(1, 4), late = r.int(1, 4)
        const onTime = 5 * late + 6 * early
        return { text: `小禾每天同一时刻出发。每分钟走${slow}米会迟到${late}分钟，每分钟走${fast}米会提前${early}分钟。家到学校有多少米？`, answer: `${slow * (onTime + late)}米` }
      }, ['H10']),
      variant('part-period', '只在部分时段改变用量', r => {
        const normal = r.int(3, 7), last = r.int(2, 4), added = r.int(2, 5), early = r.int(1, 2)
        const days = last * added + early * (normal + 1)
        return { text: `前些天每天折${normal}只纸鹤，最后${last}天每天多折${added}只，正好按期完成。如果从头到尾每天折${normal + 1}只，可提前${early}天完成。要折多少只纸鹤？`, answer: `${normal * days + last * added}只` }
      }, ['L6']),
    ]),
  ],
} satisfies WorksheetLesson
