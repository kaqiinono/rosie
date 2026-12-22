import type { ReviewItem } from './types'
import { confusableItems } from './language-confusables'
import { languageGroup } from './language-group'
import { sentenceItems } from './language-sentences'
import { soundItems } from './language-sounds'
import { vocabularyItems } from './language-words'

const method = languageGroup('dictionary', '查字典的步骤', 'core')
const order = languageGroup('dictionary', '音序和音节')
const radical = languageGroup('dictionary', '部首和剩余笔画', 'core')
const lookup = languageGroup('dictionary', '翻字典，读字义')

function count(key: string, char: string, word: string, sound: string, part: string, rest: number, tip: string) {
  return radical(key, char, `${word}（${char}读 ${sound}）　查${part}，再查 ${rest} 画。`, tip,
    `查“${char}”字，除去部首“${part}”，还剩几画？`,
    [`${rest} 画`, `${rest + 1} 画`, `${rest - 1} 画`])
}

const dictionaryItems = [
  method('u2-garden-method', '选查字方法', '知道字音找字形，可以用音序查字法。看见生字不知道读音，可以用部首查字法。',
    '音序要从读音出发，部首可以从字形找。', '在书里看见“漠”，不知道读音，能看出左边是氵。可以怎样查？',
    ['用部首查字法', '先猜一个音序', '直接翻到拼音 m 的那一页']),
  method('u2-garden-steps', '部首查字法', '先确定部首，数部首笔画。查部首目录，翻到检字表。再数剩余笔画，找到这个字，按页码查正文。',
    '部首目录告诉你去哪一页找这一组字。检字表告诉你去哪一页看字义。', '用部首查字法，要按怎样的顺序翻字典？',
    ['部首目录、检字表、正文', '检字表、正文、部首目录', '正文、部首目录、检字表']),
  method('u2-garden-pages', '分清两个页码', '部首后面的页码指向检字表。检字表里单个字后面的页码指向正文。',
    '每本字典的页码可能不同，按自己手里的字典来找。', '在部首目录里找到了“讠”旁边的页码，翻过去要找什么？',
    ['检字表里讠这一组字', '“诚”的解释', '音节表里的 cheng']),
  method('u2-garden-strokes', '数部首的笔画', '讠、亻各 2 画。忄、氵、宀、饣各 3 画。',
    '忄有两个点和一个竖。数饣时，横钩算一画，竖提也算一画。', '哪一组的部首全是 3 画？',
    ['忄、氵、宀、饣', '讠、亻、忄、宀', '亻、氵、宀、饣']),

  order('u1-l3-yin', '音序查字法', '先找音节首字母的大写形式，再找不带声调的音节，翻到正文，按声调和词意找字。',
    '“植”的拼音是 zhí，开头第一个字母是 z。', '要查“植物”的“植”（zhí），先找哪个音序，再找哪个音节？',
    ['Z、zhi', 'ZH、zhi', 'Z、zi']),
  order('u3-l6-shu', '多音字按词选音节', '数星星的数读 shǔ，无数的数读 shù。两次都查 S，再找 shu。',
    '查到 shu 后，看声调，再看哪条意思能放进词里。', '要查“一颗一颗地数”中的“数”，在 shu 下找哪个读音？',
    ['shǔ', 'shù', 'sù']),
  order('u4-l9-yu', '遇到 y 和 w', '云 yún，音序 Y，音节 yun。雾 wù，音序 W，音节 wu。',
    '照着完整的拼音找第一个字母，再把它换成大写。', '“云、雾”的音序依次是什么？',
    ['Y、W', 'U、U', 'W、Y']),
  order('u8-l23-abc', '按音序排列', '爱 ài 查 A，河 hé 查 H，山 shān 查 S。先比较音序在字母表里的位置。',
    '按字母表的顺序，A 在 H 前面，H 在 S 前面。', '把“河、山、爱”按音序从前到后排好。',
    ['爱、河、山', '山、河、爱', '河、爱、山']),

  count('u2-garden-cheng', '诚', '真诚', 'chéng', '讠', 6, '“诚”共 8 画。去掉 2 画的讠，剩下的“成”有 6 画。'),
  count('u2-garden-hen', '恨', '爱恨', 'hèn', '忄', 6, '“恨”共 9 画。去掉 3 画的忄，右边的“艮”有 6 画。'),
  count('u2-garden-jia', '假', '虚假', 'jiǎ', '亻', 9, '“假”共 11 画。去掉单人旁的 2 画，剩下 9 画。'),
  count('u2-garden-mo', '漠', '冷漠', 'mò', '氵', 10, '去掉氵还剩“莫”。上面的艹有 3 画，中间日有 4 画，下面大有 3 画。'),
  count('u2-garden-fu', '富', '富有', 'fù', '宀', 9, '宝盖头下面是一、口、田，分别有 1 画、3 画、5 画。'),
  count('u2-garden-ji', '饥', '饥饿', 'jī', '饣', 2, '去掉饣，右边的“几”只有两画，横折弯钩是一画。'),
  radical('u7-garden-single', '独体字查第一笔', '丸 wán，第一笔是撇。申 shēn，第一笔是竖。丹 dān，第一笔是撇。',
    '许多独体字能按第一笔查。碰到查不到的字，翻看手边字典的查字说明。', '尝试按第一笔查“丸、申、丹”，依次找什么？',
    ['丿、丨、丿', '丨、丿、丨', '丶、丨、一']),
  radical('u7-garden-single-count', '按第一笔查，还剩几画', '丸共 3 画，去掉撇剩 2 画。申共 5 画，去掉竖剩 4 画。丹共 4 画，去掉撇剩 3 画。',
    '先把整个字的笔画数清，再去掉已经查过的第一笔。', '“丸、申、丹”各去掉第一笔后，依次还剩几画？',
    ['2、4、3', '3、5、4', '2、3、4']),
  lookup('u2-garden-real', '自己查“诚”', '用讠找到诚，读 chéng。真诚、诚实、诚心都能用来组词。',
    '边翻字典边说出部首页码和正文页码，两处都要找对。', '拿出字典，查出“诚”。指出两个页码，读出字音，再组一个词。',
    '查 2 画的讠，再查 6 画。按手里的字典指出两处页码，读 chéng，组词“真诚”。'),
  lookup('u7-garden-real', '自己查“丸、申、丹”', '药丸的丸读 wán，申请的申读 shēn，牡丹的丹读 dān。',
    '页码以自己手上的字典为准。找到了字，还要回到正文读音、组词。', '用部首查字法查“丸、申、丹”。找出部首和字的页码，读一读，各组一个词。',
    '按第一笔可以试查丿、丨、丿。指出字典里的页码，再读 wán、shēn、dān，组词“药丸、申请、牡丹”。'),
  lookup('u4-l7-poem', '查到字，再选意思', '“穷”可以表示贫穷，也可以表示尽。“欲穷千里目”是想尽量看得远。',
    '把每种意思放回诗里读一读。诗人在楼上看远处的景色。', '“欲穷千里目”里的“穷”选哪个意思？',
    ['尽，达到尽头', '生活困难', '没有办法']),
  lookup('u5-l11-guan', '一个字有几种意思', '“观”可以表示看，也可以指看到的景象。观天是看天，奇观是难得见到的景象。',
    '先找谁在做什么。青蛙坐在井底，抬头看天。', '“坐井观天”里的“观”是什么意思？',
    ['看', '景象', '看法']),
]

export const languageItems: ReviewItem[] = [
  ...soundItems, ...confusableItems, ...vocabularyItems, ...sentenceItems, ...dictionaryItems,
]
