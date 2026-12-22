import type { WorkbookChoice } from './choices'

// 原图不裁边。用照片上的边界坐标标注，横纵轴分别缩放到题纸坐标。
function rect(left: number, top: number, right: number, bottom: number): WorkbookChoice['box'] {
  const x = (v: number) => Math.round(v * 714 / 1279)
  const y = (v: number) => Math.round(v * 1010 / 1706)
  return [x(left), y(top), x(right) - x(left), y(bottom) - y(top)]
}

type Reading = [word: string, left: number, right: number, first: string, second: string, correct: 1 | 2]

function reading(title: string, y: number, crop: WorkbookChoice['crop'], item: Reading): WorkbookChoice {
  const [word, left, right, first, second, correct] = item
  return {
    title: title + ' · ' + word, crop, box: rect(left, y - 22, right, y + 22),
    options: [first, second], answer: correct === 1 ? first : second,
  }
}

function words(title: string, rows: [start: number, y: number, ...item: Reading][]) {
  return rows.map(([start, y, ...item]) =>
    reading(title, y, rect(start - 14, y - 33, item[2] + 22, y + 33), item))
}

// 同一句的两处读音分别作答。放大时保留整句，只框选当前一处。
function sentence(y: number, end: number, first: Reading, second: Reading) {
  const crop = rect(110, y - 35, end, y + 35)
  return [first, second].map(item => reading('多音字', y, crop, item))
}

const letters = ['A', 'B', 'C', 'D']
const numbers = ['①', '②', '③', '④']
const incorrect = '选出加点字读音有误的一项'

function select(title: string, crop: WorkbookChoice['crop'], x: number, y: number,
  answer: string, options = letters): WorkbookChoice {
  return { title, crop, box: rect(x - 25, y - 22, x + 25, y + 22), options, answer }
}

function spelling(n: number, top: number, bottom: number, x: number, y: number, answer: string) {
  return select('第 ' + n + ' 题 · 选出字形全部正确的一项', rect(98, top, 763, bottom), x, y, answer)
}

const pages: Record<string, WorkbookChoice[]> = {
  'g2a-cn-special-1': [
    ...words('平翘舌音', [
      [169, 326, '晒干', 252, 401, 'sài', 'shài', 2],
      [467, 324, '帐篷', 553, 733, 'zhàng', 'zàng', 1],
      [819, 320, '指针', 901, 1066, 'zēn', 'zhēn', 2],
      [165, 392, '看守', 249, 387, 'shǒu', 'sǒu', 1],
      [444, 389, '形状', 528, 770, 'zuàng', 'zhuàng', 2],
      [867, 387, '光泽', 950, 1087, 'zé', 'zhé', 1],
      [162, 458, '粘住', 247, 384, 'zhān', 'zān', 1],
      [493, 457, '桑叶', 576, 759, 'sāng', 'shāng', 1],
      [867, 453, '停止', 951, 1059, 'zǐ', 'zhǐ', 2],
      [157, 528, '出售', 242, 384, 'sòu', 'shòu', 2],
      [520, 525, '催一催', 645, 796, 'chuī', 'cuī', 2],
      [865, 523, '错误', 948, 1128, 'cuò', 'chuò', 1],
      [153, 596, '长寿', 239, 379, 'shòu', 'sòu', 1],
      [496, 595, '栽树', 581, 707, 'zāi', 'zhāi', 1],
      [813, 593, '扯走', 897, 1026, 'cě', 'chě', 2],
    ]),
    select(incorrect, rect(128, 635, 1120, 788), 728, 675, '④', numbers),
    ...words('前后鼻音', [
      [132, 975, '银杏', 215, 388, 'yín', 'yíng', 1],
      [517, 973, '雄鹰', 609, 792, 'yīn', 'yīng', 2],
      [862, 970, '灵活', 947, 1117, 'lín', 'líng', 2],
      [125, 1054, '等待', 212, 379, 'děn', 'děng', 2],
      [451, 1051, '肯定', 536, 708, 'kěn', 'kěng', 1],
      [784, 1048, '钢琴', 869, 1043, 'qín', 'qíng', 1],
      [123, 1134, '临时', 208, 380, 'lín', 'líng', 1],
      [475, 1132, '寒冷', 565, 734, 'lěn', 'lěng', 2],
      [827, 1129, '乘坐', 914, 1125, 'chén', 'chéng', 2],
      [119, 1218, '景区', 205, 396, 'jǐn', 'jǐng', 2],
      [412, 1215, '甚至', 501, 714, 'shèn', 'shèng', 1],
      [769, 1212, '星辰', 855, 1069, 'chén', 'chéng', 1],
      [116, 1301, '淋湿', 199, 378, 'lín', 'líng', 1],
      [470, 1299, '挺直', 557, 735, 'tǐn', 'tǐng', 2],
      [815, 1296, '心疼', 900, 1074, 'tén', 'téng', 2],
    ]),
    select(incorrect, rect(99, 1347, 815, 1596), 739, 1395, 'C'),
  ],
  'g2a-cn-special-2': [
    ...words('易错音', [
      [180, 255, '追捕', 250, 345, 'bǔ', 'pǔ', 1],
      [434, 258, '耐寒', 503, 628, 'lài', 'nài', 2],
      [718, 262, '产品', 789, 943, 'chán', 'chǎn', 2],
      [176, 321, '松柏', 245, 349, 'bó', 'bǎi', 2],
      [425, 324, '危险', 494, 612, 'wēi', 'wéi', 1],
      [693, 327, '衔来', 761, 914, 'xián', 'xuán', 1],
      [173, 387, '瀑布', 242, 340, 'pù', 'pò', 1],
      [416, 391, '石缝', 485, 643, 'féng', 'fèng', 2],
      [703, 396, '弄错', 773, 924, 'lòng', 'nòng', 2],
      [169, 456, '桦树', 237, 354, 'huá', 'huà', 2],
      [430, 460, '容易', 499, 648, 'nóng', 'róng', 2],
      [712, 463, '呛人', 781, 969, 'qiāng', 'qiàng', 2],
      [165, 525, '环绕', 238, 366, 'rào', 'nào', 1],
      [427, 529, '咱俩', 501, 666, 'liǎ', 'liǎng', 1],
      [733, 533, '仍然', 805, 962, 'réng', 'rēng', 1],
    ]),
    select(incorrect, rect(134, 561, 935, 777), 687, 602, '③', numbers),
    ...sentence(952, 887, ['盛着', 303, 467, 'chéng', 'shèng', 1], ['丰盛', 575, 738, 'chéng', 'shèng', 2]),
    ...sentence(1028, 1155, ['上了场', 475, 642, 'cháng', 'chǎng', 1], ['场面', 820, 959, 'cháng', 'chǎng', 2]),
    ...sentence(1104, 977, ['好客', 268, 380, 'hǎo', 'hào', 2], ['葡萄干', 831, 934, 'gān', 'gàn', 1]),
    ...sentence(1180, 1084, ['发现', 413, 489, 'fā', 'fà', 1], ['团结', 711, 811, 'jiē', 'jié', 2]),
    ...sentence(1257, 996, ['教师', 323, 476, 'jiāo', 'jiào', 2], ['教书', 580, 732, 'jiāo', 'jiào', 1]),
    ...sentence(1335, 879, ['怒号', 269, 416, 'háo', 'hào', 1], ['铜号', 716, 827, 'háo', 'hào', 2]),
    ...sentence(1413, 1100, ['当心', 461, 650, 'dāng', 'dàng', 1], ['上当', 854, 1011, 'dāng', 'dàng', 2]),
    select('选出读音相同的一组 · 朝阳指初升的太阳', rect(96, 1455, 968, 1623), 678, 1496, '②', numbers),
  ],
  'g2a-cn-special-3': [
    ...['B', 'A', 'C', 'A'].map((answer, i) => {
      const y = [211, 281, 351, 421][i]
      return select('第 1 题（' + (i + 1) + '）· 选出有错别字的词语', rect(156, y - 33, 910, y + 33), 864, y, answer)
    }),
    spelling(2, 456, 825, 621, 493, 'C'),
    spelling(3, 827, 1182, 633, 851, 'D'),
    {
      ...spelling(4, 1184, 1547, 634, 1215, '?'),
      reviewOnly: '“纸头”也可以成词，请结合原卷讨论这道题。',
    },
  ],
  'g2a-cn-special-4': [
    spelling(5, 50, 410, 694, 99, 'C'),
    spelling(6, 412, 774, 694, 454, 'C'),
    spelling(7, 777, 1158, 676, 824, 'D'),
    spelling(8, 1160, 1577, 676, 1214, 'B'),
  ],
}

export function chineseChoices(key: string): WorkbookChoice[] | undefined {
  return pages[key]
}
