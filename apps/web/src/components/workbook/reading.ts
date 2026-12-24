import type { Page } from '@rosie/workbook'
import type { Field, Question, ReadingControl, Rect } from '../workbook-preview/sheets'
import { passages } from './reading-passages'

// 一道原卷编号题对应一条进度。文字版不在扫描图上叠格，只有手写画板需要宽高比。
const crop: Rect = [0, 0, 714, 1010]
function field(kind: Field['kind'], count = 1, before?: string): Field {
  return { kind, count, before, box: [0, 0, kind === 'sentence' ? 560 : count * 48, 48] }
}

// 保留每个词原有的格位键，按实际字数展开，空位无需补写。
function wordSlots(count: number, labels: string[]): Field[] {
  return labels.map(label => ({ ...field('hanzi', count, label), variableLength: true }))
}

// 可同时画出飞舞和对话。提示语和后半句须跟随“我在和花儿跳舞呢”。
const butterflyActions = [[5], [5,6], [4,5], [4,5,6], [1], [1,5], [1,5,6], [1,4,5], [1,4,5,6]]
  .flatMap(main => [main, [...main,7], [...main,8], [...main,7,8]])
const willowParagraphs = String(passages[8].length)

function fill(title: string, fields: Field[], reference: string, match?: Question['match']): Question {
  return { title, fields, reference, crop, match: match ?? (parts => parts.join(' ') === reference) }
}

function select(title: string, labels: string[], answer: string, evidence: number[], symbols = 'ABC'): Question {
  const options = Array.from(symbols).slice(0, labels.length)
  return {
    title, crop, fields: [{ ...field('choice'), options }],
    reference: answer + '　' + labels[options.indexOf(answer)],
    readingControl: { kind: 'select', labels, answer, evidence },
    match: ([value]) => value === answer,
  }
}

function inline(title: string, tokens: string[], answers: string[]): Question {
  return {
    ...fill(title, tokens.map(token => ({ ...field('choice'), options: token.slice(1,-1).split(' ') })), answers.join(' ')),
    readingControl: { kind: 'inline', tokens, answers },
  }
}

function judge(statements: string[], answers: string[]): Question {
  const fields = statements.map(() => ({ ...field('choice'), options: ['√', '×'] }))
  return {
    ...fill('根据短文内容判断对错，对的画“√”，错的画“×”。', fields, answers.join(' ')),
    readingControl: { kind: 'judge', statements, answers },
  }
}

// 标记按原文片段的顺序保存。同一处引语允许连同说话人的提示语一起画。
type Line = Extract<ReadingControl, { kind: 'mark' }>['lines'][number]
function underline(page: number, title: string, ...lines: Line[]): Question {
  const text = passages[page - 1].flat()
  return {
    title, crop, fields: lines.map(() => field('choice')),
    readingControl: { kind: 'mark', lines },
    reference: lines.map(line => line.accepted[0].map(i => text[i]).join('')).join('　'),
    match: parts => lines.every((line,i) => line.accepted.some(ids => ids.join(',') === parts[i])),
  }
}

function open(title: string, reference: string, languageTask: string): Question {
  return { title, crop, fields: [field('sentence')], reference, open: true, languageTask }
}

// 原件没有答案页。按正文整理参考答案，开放题保留对照自评。
const questions: Record<number, Question[]> = {
  1: [
    fill('短文共有（　）个自然段，第（　）自然段写了花园里的花儿。', [
      field('digit', 1, '共有'), field('digit', 1, '第'),
    ], '2 1'),
    select('联系上下文，加点字“五颜六色”的意思是（　）。', ['只有五种颜色', '颜色很多，各种各样', '颜色很淡'], 'B', [0]),
    underline(1, '小蝴蝶在花园里做什么？用直线在文中画出相关的句子。',
      { label: '小蝴蝶做的事', style: 'solid', accepted: butterflyActions }),
    open('如果你是小蝴蝶，还想在花园里做什么？如果我是小蝴蝶，我想在花园里＿＿。', '和蜜蜂一起采花蜜。', '阅读小蝴蝶'),
  ],
  2: [
    fill('用部首查字法查“搬”字，先查（　）部，再查（　）画，根据形声字特点，我猜文中加点字“搬饼干”的“搬”读音是（　）。', [
      field('hanzi', 1, '部首'), field('digit', 2, '再查'), { ...field('pinyin', 1, '读音'), syllables: ['bān', 'bán', 'bǎn', 'bàn'] },
    ], '扌 10 bān', ([radical, strokes, sound]) =>
      ['扌','手'].includes(radical) && strokes === '10' && ['bān','ban1'].includes(sound.normalize('NFC').toLowerCase())),
    select('小蚂蚁为什么要在夏天搬食物？', ['夏天食物多', '为冬天储存食物', '喜欢搬东西玩'], 'B', [5]),
    select('读了短文，你觉得小蚂蚁是一群怎样的小动物？', ['懒惰贪玩', '勤劳认真，有规划', '胆小怕热'], 'B', [2,5]),
    select('文中画直线的句子，应该用（　）的语气来读。', ['难过', '骄傲', '认真'], 'C', [4,5]),
  ],
  3: [
    fill('短文把枫叶比作（　）和（　），写出了枫叶的特点。', [
      field('hanzi', 2, '①'), field('hanzi', 2, '②'),
    ], '火焰 小手', parts => parts.includes('火焰') && parts.includes('小手')),
    select('小松鼠用枫叶做了什么？', ['当扇子', '做书签', '装饰房子'], 'B', [1,4]),
    underline(3, '枫叶为什么会卷起来？妈妈教了小松鼠什么办法？请你在文中用直线画出来。',
      { label: '原因和办法', style: 'solid', accepted: [[7,8], [6,7,8]] }),
    open('你还知道秋天有哪些景物会变化吗？写一写。秋天到了，＿＿。', '银杏树的叶子变黄了。', '阅读秋天'),
  ],
  4: [
    select('小鸟一开始为什么不敢高飞？', ['翅膀不够有力', '胆子特别小', '不喜欢高飞'], 'B', [0]),
    underline(4, '大雁对小鸟说了什么？用直线在文中画出相关的句子。小鸟高飞后看到了什么？用波浪线在文中画出相关的句子。',
      { label: '大雁的话', style: 'solid', accepted: [[3], [2,3]] },
      { label: '小鸟看到的景色', style: 'wavy', accepted: [[9]] }),
    select('联系上下文，“羡慕”的意思是（　）。', ['觉得别人的样子很奇怪', '希望自己也能像别人一样好', '讨厌'], 'B', [1,4]),
    select('读了这篇短文，你明白了什么道理？', ['只要勇敢尝试，就能成功', '大雁飞得很高', '森林的景色很美'], 'A', [3,7,8]),
  ],
  5: [
    fill('文章共有（　）个自然段。', [field('digit')], '5'),
    open('小时候的梅兰芳为什么要拜师学艺？', '因为他特别想唱好戏。', '阅读拜师'),
    underline(5, '梅兰芳成为京剧大师，靠的是勤学苦练。请你在文中用波浪线画出能表现他“勤学苦练”的句子。',
      { label: '勤学苦练', style: 'wavy', accepted: [[3]] }),
    open('“人们都说，梅兰芳的眼睛会说话了。”“会说话”指的是＿＿。', '他的眼睛灵活有神，能用眼神表达感情。', '阅读眼神'),
    open('读一读，再用“终于”写一句话。经过勤学苦练，梅兰芳终于成为世界著名的京剧大师。', '经过许多次练习，我终于学会了跳绳。', '造句终于'),
    select('梅兰芳学艺成功的故事告诉我们的道理正确的一项是（　）。', [
      '眼睛没有神儿，就不是唱戏的料子。', '只要不怕吃苦，日子一长，眼睛就会变得有神儿。',
      '做任何事，只要有决心，加上勤学苦练，就能成功。',
    ], 'C', [2,3,6]),
  ],
  6: [
    inline('在文中括号内选出搭配合适的词语打上“√”。', ['（好奇 高兴）'], ['好奇']),
    underline(6, '“我”问了妈妈什么问题，找出来，画上直线。',
      { label: '我的问题', style: 'solid', accepted: [[2], [1,2]] }),
    select('花生的叶子为什么到了傍晚就合上？', ['叶子不喜欢黑夜', '叶子怕虫子咬它们', '叶子为了减少热量的散失和水分的蒸发'], 'C', [7]),
  ],
  7: [
    inline('选出使用正确的字，在（　）里画“√”。', ['（桥 瞧）','（极 急）'], ['瞧','急']),
    underline(7, '用直线画出鸭子说的话。',
      { label: '鸭子的话', style: 'solid', accepted: [[5], [4,5]] }),
    judge([
      '公鸡的脚掌又宽又大，走起路东摇西摆。',
      '鸭子掉到了河里，非常害怕。',
      '听了鸭子的话，公鸡“羞红了脸”的原因是觉得自己不应该看不起别人，笑话别人。',
    ], ['×','×','√']),
  ],
  8: [
    fill('这篇短文讲了＿＿和＿＿之间的故事。', wordSlots(2, ['①','②']),
      '蝉 狐狸', parts => parts.includes('蝉') && parts.includes('狐狸')),
    underline(8, '蝉看穿了狐狸要吃他，想的计策是什么？用直线画出相关的句子。',
      { label: '蝉的计策', style: 'solid', accepted: [[3]] }),
    select('蝉知道狐狸要吃他，是因为（　）。', ['蝉看到过狐狸吃别的蝉', '蝉在狐狸的粪便中看见了别的蝉的翅膀'], 'B', [6]),
    select('这则寓言告诉了我们什么道理？在正确答案后面打“√”。', [
      '不能光听别人的花言巧语，要善于观察、思考，懂得从别人身上吸取教训。', '要学会赞美别人。', '要学会相信别人。',
    ], 'A', [2,3,6]),
  ],
  9: [
    { ...fill('短文共有＿＿个自然段。文中表示颜色的词语有＿＿、＿＿、＿＿。', [
      { ...field('digit', 1, '段数'), fixedAnswer: willowParagraphs }, ...wordSlots(3, ['①','②','③']),
    ], willowParagraphs + '　绿、翠绿、黑油油', ([count, ...colors]) =>
      count === willowParagraphs && new Set(colors).size === 3 && colors.every(word => ['绿','青','翠绿','黑油油'].includes(word))), open: true },
    underline(9, '用直线画出文中的比喻句。',
      { label: '比喻句', style: 'solid', accepted: [[2]] }),
    select('“溪水给映绿了”的意思是＿＿。', ['溪水把柳树映绿了', '溪水被柳树映绿了', '溪水映绿了柳树'], '②', [0,1], '①②③'),
  ],
  10: [
    fill('小老鼠在云朵里看到了许多东西的形状，有＿＿、＿＿、＿＿，还有＿＿。', wordSlots(2, ['①','②','③','④']),
      '城堡 兔子 老鼠 猫', parts => ['城堡','兔子','老鼠','猫'].every(word => parts.includes(word))),
    select('小老鼠觉得害怕的原因是（　）。', ['妈妈不在自己的身边', '云朵变成了一只好大的猫'], 'B', [5,6]),
    select('对文中画线句子的理解，正确的一项是（　）。', ['小老鼠不喜欢云朵了', '小老鼠认真地帮助妈妈采花', '小老鼠害怕云朵会再变成猫'], 'C', [5,12]),
  ],
}

export function readingQuestions(page: Page) {
  return page.key === 'g2a-cn-reading-' + page.page ? questions[page.page] : undefined
}
