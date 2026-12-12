function asksAboutCharacter(tail: string): boolean {
  const task = tail.replace(/^(?:这个字|字)?的?/, '').replace(/[呢呀吗吧啊]$/, '')
  return (
    /^(?:怎么|怎样|如何)(?:读|念|写|拼|组词|写拼音|写笔顺)$/.test(task) ||
    /^(?:拼音|读音|组词|笔顺|笔画|笔画顺序|偏旁|部首|偏旁部首|结构)(?:是什么|是啥|有哪些|怎么写|怎么读|怎么拼)?$/.test(task) ||
    /^(?:一共|总共)?有?(?:几|多少)(?:画|笔|笔画)$/.test(task) ||
    /^(?:读什么音?|念什么|读几声|(?:是|属于)什么(?:结构|偏旁|部首)|(?:能|可以)?组(?:什么|哪些)词)$/.test(task)
  )
}

function asksForComparison(tail: string): boolean {
  const task = tail.replace(/^(?:这?两个字|两字)?的?/, '').replace(/[呢呀吗吧啊]$/, '')
  return (
    /^(?:怎么|怎样|如何)(?:分|分辨|区分|分清|区别|比较)$/.test(task) ||
    /^(?:比较一下|哪里不一样|(?:有(?:什么|哪些|啥)?)?(?:区别|不同|差别|不一样|比较)(?:是什么|在哪里|在哪儿)?)$/.test(task) ||
    asksAboutCharacter(task.replace(/^(?:分别|各自)/, ''))
  )
}

function inPhrase(char: string, phrase: string, tail: string) {
  if (phrase.includes(char) && asksAboutCharacter(tail)) return { chars: [char], phrase }
}

export function parseChineseCharacters(
  message: string,
): { chars: string[]; phrase?: string } | undefined {
  const text = message
    .replace(/[\s“”‘’「」『』"']/g, '')
    .replace(/[？?！!。]+$/, '')
    .replace(/^(?:请问|我想知道|不不)[，,]?/, '')
    .replace(/^(?:能不能|可以|能)?请?(?:帮我|给我|教我)/, '')
    .replace(/^(?:请)?(?:展示|出示|打开|查看|看看|查一下)(?:一下)?(?:一张)?/, '')

  // 词境必须包含被问到的字，不能把任意一句话当成读音依据。
  const after = text.match(
    /^([\u4e00-\u9fff])字?在([\u4e00-\u9fff]{2,4})(?:这个词)?[里中]面?的?(.+)$/,
  )
  if (after) return inPhrase(after[1], after[2], after[3])
  const before = text.match(
    /^(?:在|词语)?([\u4e00-\u9fff]{2,4})(?:这个词)?[里中]面?的?([\u4e00-\u9fff])(.+)$/,
  )
  if (before) return inPhrase(before[2], before[1], before[3])

  const pair = text.match(
    /^(?:(比较|对比|区分)(?:一下)?)?([\u4e00-\u9fff])[和与跟、，,]([\u4e00-\u9fff])(.*)$/,
  )
  if (pair) {
    const [, action, first, second, tail] = pair
    if (first === second || !((action && !tail) || asksForComparison(tail))) return
    const ambiguous = /^(?:[我你他她它]{2}|[零一二三四五六七八九十]{2})$/.test(first + second)
    if (ambiguous && !/[字“‘「『"']/.test(message)) return
    return { chars: [first, second] }
  }

  const card =
    text.match(/^(?:生字卡|汉字卡|文字卡|字卡|这个字)[：:]?([\u4e00-\u9fff])$/) ??
    text.match(/^(?:汉字|生字)?([\u4e00-\u9fff])字?的?(?:生字卡|汉字卡|文字卡|字卡)$/)
  if (card) return { chars: [card[1]] }

  const compose = text.match(/^用([\u4e00-\u9fff])字?组词$/)
  if (compose) return { chars: [compose[1]] }
  const single = text.match(/^(?:汉字|生字)?([\u4e00-\u9fff])(.+)$/)
  if (single && asksAboutCharacter(single[2])) return { chars: [single[1]] }
}
