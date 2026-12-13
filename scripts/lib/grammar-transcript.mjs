// 把逐页转录稿转换为 extract-grammar-unit 的两页原始 JSON，不调用 OCR 或外部模型。
const fields = (line) => line.split('|').map((s) => s.trim())
const plain = (s) => s.replace(/\*\*/g, '').trim()

function exerciseGroup(group) {
  const { items, section } = group
  if (!items.length) throw new Error(section + ' 没有题目')
  const shared = items[0].options?.length && items.length > 1 && items.slice(1).every((i) => !i.options)
  for (const item of items) {
    if (!item.prompt) throw new Error(section + ' 缺少题干')
    if (shared || item.options) {
      const options = shared ? items[0].options : item.options
      item.type = shared ? 'matching' : 'multiple_choice'
      item.answer = item.answer.toUpperCase().replaceAll('||', ', ')
      for (const label of item.answer.split(/,\s*/)) {
        if (!/^[A-Z]$/.test(label) || !options[label.charCodeAt(0) - 65]) {
          throw new Error(section + ' 第 ' + item.number + ' 题选项与答案不符')
        }
      }
      continue
    }
    const count = item.prompt.split('______').length - 1
    item.type = count ? 'fill_blank' : 'short_answer'
    if (!item.answer) continue
    const variants = item.answer.split('||').map((value) => value.trim())
    const sets = variants.map((variant) => count > 1
      ? variant.split(variant.includes('; ') ? /;\s+/ : /,\s+/)
      : [variant])
    if (sets.some((set) => set.length !== Math.max(count, 1) || set.some((s) => !s.trim()))) {
      throw new Error(section + ' 第 ' + item.number + ' 题空数与答案不符')
    }
    item.answer = sets[0].join(', ')
    if (sets.length > 1 || count > 1) item.acceptedAnswerSets = sets
  }
  return group
}

export function transcriptPages(text, unitNumber, bookPages) {
  const lines = text.split(/\r?\n/).map((s) => s.trim().replaceAll('\\n', '\n')).filter(Boolean)
  const [title, titleZh, categoryZh, level] = fields(lines.shift() ?? '')
  const difficulty = Number(level)
  if (!title || !titleZh || !categoryZh || !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
    throw new Error('缺少标题、分类或难度')
  }
  const category = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  const meta = { unitNumber, title, titleZh, category, categoryZh, difficulty }
  const sections = []
  const crossReferences = []
  const groups = []
  for (const line of lines) {
    if (line.startsWith('!')) {
      const match = /^!(\d+\.\d+)\s+(.+)$/s.exec(line)
      if (!match || match[1] !== unitNumber + '.' + (groups.length + 1)) throw new Error('题组编号不连续 ' + line)
      groups.push({ section: match[1], instruction: plain(match[2]), items: [] })
    } else if (line.startsWith('~')) {
      const [unit, label] = fields(line.slice(1))
      if (!label || (unit && !/^\d+$/.test(unit))) throw new Error('关联单元格式错误 ' + line)
      crossReferences.push({ text: label, targetUnit: unit ? Number(unit) : null })
    } else if (groups.length) {
      const items = groups.at(-1).items
      const [cue, answer, ...choices] = fields(line.replaceAll('||', '\u0001'))
      if (answer === undefined) throw new Error('缺少答案栏 ' + line)
      const options = choices.map((s, i) => String.fromCharCode(65 + i) + '. ' + s)
      items.push({
        number: items.length + 1, prompt: cue.replace(/\*\*(.+?)\*\*/g, '【$1】').replace(/_+/g, '______'),
        answer: answer.replaceAll('\u0001', '||'), options: options.length ? options : null,
      })
    } else if (line.startsWith('#')) {
      const [, label, heading] = /^#([A-Z])\s*(.*)$/s.exec(line) ?? []
      if (!label || label !== String.fromCharCode(65 + sections.length)) throw new Error('讲解分区不连续 ' + line)
      sections.push({ label, title: plain(heading), blocks: [] })
    } else {
      const blocks = sections.at(-1)?.blocks
      if (!blocks) throw new Error('缺少讲解分区 ' + line)
      const last = blocks.at(-1)
      if (line.startsWith('>')) {
        const [sentence, translation = '', annotation] = fields(line.slice(1))
        const zh = plain(translation)
        const note = annotation ? plain(annotation) : null
        const bold = [...sentence.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1])
        const example = { en: plain(sentence), zh, note, bold }
        if (last?.type === 'examples') last.items.push(example)
        else blocks.push({ type: 'examples', items: [example] })
      } else if (line.startsWith('@')) {
        blocks.push({ type: 'grammar_table', title: '', headers: fields(plain(line.slice(1))), rows: [], merges: [] })
      } else if (line.startsWith('=') && last?.type === 'grammar_table') {
        const cells = fields(plain(line.slice(1)))
        if (cells.length !== last.headers.length) throw new Error('表格列数不符 ' + line)
        last.rows.push(cells)
      } else {
        blocks.push({ type: 'rule_text', text: plain(line) })
      }
    }
  }
  if (!sections.length || !groups.length || sections.some((s) => !s.blocks.length)) {
    throw new Error('讲解或练习内容缺失')
  }
  return [
    { ...meta, pageType: 'lesson', bookPage: bookPages[0], sections, crossReferences, exercises: [] },
    { ...meta, pageType: 'exercise', bookPage: bookPages[1], sections: [], crossReferences: [], exercises: groups.map(exerciseGroup) },
  ]
}
