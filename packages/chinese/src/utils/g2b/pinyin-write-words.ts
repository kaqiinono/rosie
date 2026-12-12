import type { PinyinWriteWordEntry } from '../g1b/pinyin-write-words'
import { UNITS } from './units'

// 统编语文二年级下册（修订版）词语表第 120–122 页，26 课共 240 词。保留练习中的课内词序。
// https://www.yeyulingfeng.com/wendang/91710557.html
// 词表未标音。“道理”中“理”通常读轻声，见 GF 0015—2010 第 6.3.7 节。
// https://www.moe.gov.cn/jyb_sjzl/ziliao/A19/201010/W020220124393643101738.pdf#page=9
// Keys distinguish the separately numbered 阅读 and 识字 lessons.
const wordsByLesson: Record<string, string> = {
  'u1-l2': '寻找/xún-zhǎo 春天/chūn-tiān 眉毛/méi-mao 野花/yě-huā 桃花/táo-huā 柳枝/liǔ-zhī',
  'u1-l3': '惊奇/jīng-qí 鲜花/xiān-huā 原来/yuán-lái 太太/tài-tai 正巧/zhèng-qiǎo 大叔/dà-shū 先生/xiān-sheng 做客/zuò-kè 美好/měi-hǎo 礼物/lǐ-wù 快活/kuài-huo',
  'u1-l4': '引人注目/yǐn-rén-zhù-mù 植树/zhí-shù 格外/gé-wài 笔直/bǐ-zhí 碧空如洗/bì-kōng-rú-xǐ 万里无云/wàn-lǐ-wú-yún 小心/xiǎo-xīn 休息/xiū-xi',
  'u2-l5': '温暖/wēn-nuǎn 爱心/ài-xīn 雷锋/léi-fēng 昨天/zuó-tiān 叔叔/shū-shu',
  'u2-l6': '劳动/láo-dòng 农具/nóng-jù 农民/nóng-mín 甜菜/tián-cài 工具/gōng-jù 加工/jiā-gōng 桌子/zhuō-zi 难道/nán-dào 应该/yīng-gāi 经过/jīng-guò 也许/yě-xǔ 平常/píng-cháng 平时/píng-shí 好奇/hào-qí',
  'u2-l7': '弱小/ruò-xiǎo 勇敢/yǒng-gǎn 周末/zhōu-mò 背包/bēi-bāo 父母/fù-mǔ 雨衣/yǔ-yī 芬芳/fēn-fāng 吸引/xī-yǐn 为什么/wèi-shén-me',
  'u3-l1': '民族/mín-zú 神州/shén-zhōu 情谊/qíng-yì 中华/zhōng-huá 长城/cháng-chéng 山川/shān-chuān 长江/cháng-jiāng',
  'u3-l2': '节日/jié-rì 团圆/tuán-yuán 传统/chuán-tǒng 中秋/zhōng-qiū 春节/chūn-jié 先人/xiān-rén 花灯/huā-dēng 清明节/qīng-míng-jié 转眼/zhuǎn-yǎn 龙舟/lóng-zhōu',
  'u3-l3': '钱币/qián-bì 生活/shēng-huó 故事/gù-shi 甲骨文/jiǎ-gǔ-wén 有关/yǒu-guān 钱财/qián-cái 样子/yàng-zi',
  'u3-l4': '美食/měi-shí 烤鸭/kǎo-yā 羊肉/yáng-ròu 水煮鱼/shuǐ-zhǔ-yú 茄子/qié-zi 蛋炒饭/dàn-chǎo-fàn',
  'u4-l8': '森林/sēn-lín 苹果/píng-guǒ 精灵/jīng-líng 雪松/xuě-sōng 铅笔盒/qiān-bǐ-hé 彩色/cǎi-sè 季节/jì-jié 歌声/gē-shēng 流动/liú-dòng',
  'u4-l9': '波纹/bō-wén 柳树/liǔ-shù 恋恋不舍/liàn-liàn-bù-shě 妹妹/mèi-mei 出色/chū-sè 不时/bù-shí 枝条/zhī-tiáo 碧绿/bì-lǜ',
  'u4-l10': '童话/tóng-huà 发明/fā-míng 绿色/lǜ-sè 拼音/pīn-yīn 发现/fā-xiàn 弟弟/dì-di 一直/yì-zhí 字母/zì-mǔ 上升/shàng-shēng 阿姨/ā-yí 说话/shuō-huà',
  'u5-l11': '劝告/quàn-gào 禾苗/hé-miáo 亡羊补牢/wáng-yáng-bǔ-láo 明白/míng-bai 力气/lì-qi',
  'u5-l12': '座位/zuò-wèi 图画/tú-huà 神情/shén-qíng 杨桃/yáng-táo 画纸/huà-zhǐ 教室/jiào-shì 讲桌/jiǎng-zhuō 时候/shí-hou 老老实实/lǎo-lǎo-shí-shí 五角星/wǔ-jiǎo-xīng 哈哈大笑/hā-hā-dà-xiào',
  'u5-l13': '立刻/lì-kè 愿意/yuàn-yì 认真/rèn-zhēn 为难/wéi-nán 伯伯/bó-bo 难为情/nán-wéi-qíng 飞快/fēi-kuài 吃惊/chī-jīng 突然/tū-rán',
  'u6-l15': '闪电/shǎn-diàn 雷雨/léi-yǔ 清新/qīng-xīn 黑沉沉/hēi-chén-chén 雷声/léi-shēng 迎面/yíng-miàn 乌云/wū-yún 窗户/chuāng-hu',
  'u6-l16': '指南针/zhǐ-nán-zhēn 向导/xiàng-dǎo 帮助/bāng-zhù 积雪/jī-xuě 野外/yě-wài 忠实/zhōng-shí 特别/tè-bié 方向/fāng-xiàng 北极星/běi-jí-xīng 帮忙/bāng-máng 黑夜/hēi-yè 指点/zhǐ-diǎn 天然/tiān-rán 永远/yǒng-yuǎn',
  'u6-l17': '宇宙飞船/yǔ-zhòu-fēi-chuán 航天员/háng-tiān-yuán 空间站/kōng-jiān-zhàn 浴桶/yù-tǒng 方便/fāng-biàn 活动/huó-dòng 实在/shí-zài 直接/zhí-jiē 主要/zhǔ-yào 通常/tōng-cháng 清理/qīng-lǐ',
  'u7-l18': '耳朵/ěr-duo 大象/dà-xiàng 睡觉/shuì-jiào 经常/jīng-cháng 扇子/shàn-zi 遇到/yù-dào 慢慢/màn-màn 一定/yí-dìng 似的/shì-de 人家/rén-jia 每天/měi-tiān',
  'u7-l19': '商店/shāng-diàn 工夫/gōng-fu 河马/hé-mǎ 星期/xīng-qī 决定/jué-dìng 终于/zhōng-yú',
  'u7-l20': '泉水/quán-shuǐ 花丛/huā-cóng 青蛙/qīng-wā 游泳/yóu-yǒng 野鸭/yě-yā 尽情/jìn-qíng',
  'u7-l21': '纺织/fǎng-zhī 灵巧/líng-qiǎo 新奇/xīn-qí 任何/rèn-hé 花纹/huā-wén 仿佛/fǎng-fú 周游/zhōu-yóu 事情/shì-qing 目光/mù-guāng 以前/yǐ-qián 色彩/sè-cǎi 到处/dào-chù 怎样/zěn-yàng',
  'u8-l22': '值日/zhí-rì 最后/zuì-hòu 光明/guāng-míng 生机/shēng-jī 开始/kāi-shǐ 欢唱/huān-chàng 从此/cóng-cǐ 决心/jué-xīn',
  'u8-l23': '启发/qǐ-fā 传说/chuán-shuō 首领/shǒu-lǐng 道理/dào-li 忽然/hū-rán 提供/tí-gōng 自由/zì-yóu 号召/hào-zhào 民众/mín-zhòng 根本/gēn-běn 果然/guǒ-rán 便利/biàn-lì 步行/bù-xíng 搬运/bān-yùn',
  'u8-l24': '洪水/hóng-shuǐ 治服/zhì-fú 百姓/bǎi-xìng 奔波/bēn-bō 带领/dài-lǐng 安居乐业/ān-jū-lè-yè 农业/nóng-yè 继续/jì-xù 痛苦/tòng-kǔ 必须/bì-xū 反而/fǎn-ér 仍然/réng-rán 采用/cǎi-yòng',
}

export const PINYIN_WRITE_WORDS: PinyinWriteWordEntry[] = UNITS.flatMap(({ unit, lessons }) =>
  lessons.flatMap(({ lesson, title }) => {
    const lessonKey = `u${unit}-l${lesson}`
    const entries = wordsByLesson[lessonKey]
    if (!entries) return []
    return entries.split(' ').map(entry => {
      const [word, pronunciation] = entry.split('/')
      return { lessonKey, lessonTitle: title, unit, word, pinyin: pronunciation.replaceAll('-', ' ') }
    })
  }),
)
