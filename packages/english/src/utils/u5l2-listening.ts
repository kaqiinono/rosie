import type { AudioMarks } from './reading-audio-types'

// Reviewed cut sheet for the published U5L2 narration. Bounds are recording-relative milliseconds.
export const u5l2Listening: [target: string, chinese: string, startMs: number, endMs: number][] = [
  ['0-0', '2016年，南非遭遇了一场严重的干旱。', 207, 7550],
  ['0-1', '农作物因此遭到破坏，农场里的牲畜也死了。', 7880, 12080],
  ['0-2', '干旱时很难避免这些损失，但有一个办法：给土壤用一种叫作高吸水性聚合物（SAP）的特殊材料。', 12340, 22950],
  ['0-3', 'SAP 的用途是帮助土壤吸收水分，并把水留在地下。', 23520, 29960],
  ['0-4', '干旱时，SAP 可以慢慢释放水分，让作物存活下来。', 30040, 36640],
  ['0-5', '不过，SAP 本身也有问题。', 36860, 40740],
  ['0-6', '有些 SAP 含有对环境有害的化学物质。', 40860, 44590],
  ['0-7', '此外，它们每公吨要价约2,000至3,000美元，十分昂贵，许多农民很难买来使用。', 44780, 54900],
  ['1-0', '南非学生基亚拉·尼尔金了解这些问题，还想出了一个可行的办法。', 55790, 62580],
  ['1-1', '她发现橙皮和牛油果皮可以很好地用作天然 SAP。', 62880, 69420],
  ['1-2', '她用这些果皮制成了一种粉末，和其他 SAP 一样，能吸水并把水留在土壤里。', 69750, 78150],
  ['1-3', '但她的粉末不会带来额外的化学物质，而且原料是果汁工厂丢弃的橙皮，因此成本更低。', 78480, 87320],
  ['1-4', '基亚拉发明的材料每公吨可以卖30至60美元。', 88190, 93420],
  ['1-5', '它不仅更便宜，效果还更好！', 93610, 96910],
  ['1-6', '2016年，16岁的基亚拉凭这项发现获得了谷歌科学挑战赛的最高奖。', 97735, 105240],
  ['2-0', '基亚拉是一位有远大志向的学生。', 106020, 108490],
  ['2-1', '对她来说，谷歌科学挑战赛的奖项只是一个开始。', 108680, 112656],
  ['2-2', '被问到自己的目标时，她说：“我也许会研究健康科学或工程学。”', 113280, 119220],
  ['2-3', '“做些能让世界变得更好的事。”未来，基亚拉可能会从事农业科学研究，帮助农民。', 119590, 129990],
  ['2-4', '她还会测试用橙皮制成的 SAP 是否有其他用途，包括改善水质。', 130220, 138240],
  ['2-5', '基亚拉决心作出改变。', 138805, 142520],
  ['heading-3', '你猜怎么着！', 143580, 144350],
  ['3-0', '13至18岁的学生可以参加谷歌科学挑战赛。', 144713, 150550],
  ['3-1', '比赛的最高奖是50,000美元的奖学金。', 150840, 156720],
]

// Same binding path, file ID and ordered body text as the reviewed recording.
const signature = '1efb9f399aa6909ec9e0dc9d16b30c461cf737b3d430086ba990fa5180ee3715'

export function reviewedListeningMarks(key: string, sourceSignature: string, saved: AudioMarks | null) {
  if (key !== '5a-u5l2' || sourceSignature !== signature) return saved
  const marks: AudioMarks = { ...saved }
  for (const [target, , startMs, endMs] of u5l2Listening) {
    // An existing editor sheet owns the body marks, including omissions. The
    // recorded subheading sits outside the narration editor’s body targets.
    if (!saved || (target.startsWith('heading-') && !saved[target])) {
      marks[target] = { status: 'timed', startMs, endMs }
    }
  }
  return marks
}
