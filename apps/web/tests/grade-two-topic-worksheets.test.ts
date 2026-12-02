import { describe, expect, it, vi } from 'vitest'
import { LESSONS } from '@rosie/math-kit/utils/lesson-registry'
import { loadWorksheetLesson, worksheetSeq } from '@rosie/math-content/utils/g2/worksheets/catalog'
import { loadWorksheetBank } from '@rosie/math-content/utils/g2/worksheets/banks'
import { generateWorksheet } from '@rosie/math-content/utils/g2/worksheets/generate'
import { isWorksheetQuestion, readSettings, settingsQuery } from '@rosie/math-content/utils/g2/worksheets/model'

describe('二年级专题随机卷', () => {
  it.each(LESSONS.filter(l => l.grade === 2).map(l => l.seq))('第 %i 讲普通卷与全变式卷的覆盖一致', async seq => {
    expect(worksheetSeq('g2-' + seq)).toBe(seq)
    const lesson = await loadWorksheetLesson(seq)
    const normal = await generateWorksheet(seq, 'abc00213', '')
    expect(normal.questions.map(q => q.type).sort()).toEqual(lesson.groups.map(g => g.label).sort())
    const all = await generateWorksheet(seq, 'abc00213', 'mode=variants')
    expect(all.questions.map(q => q.type + '/' + q.variant).sort()).toEqual(
      lesson.groups.flatMap(g => g.variants.map(v => g.label + '/' + v.label)).sort())
    expect(all.questions.every(isWorksheetQuestion)).toBe(true)
    const bank = await loadWorksheetBank(seq)
    for (const group of lesson.groups) {
      expect(new Set(group.variants.map(v => v.id)).size).toBe(group.variants.length)
      for (const variant of group.variants) for (const item of variant.originals) {
        const suffix = typeof item === 'string' ? item : item.id
        expect(bank.has('2-' + seq + '-' + suffix), variant.label + ' / ' + suffix).toBe(true)
      }
    }
  })

  it('按所选鸡兔变式抽原题，剩余题量由相同变式补足，卷号可复现', async () => {
    const lesson = await loadWorksheetLesson(10)
    const config = readSettings(lesson, new URLSearchParams('mode=custom&source=bank'))
    for (const group of lesson.groups) config.groups[group.id].variants = []
    config.groups.relations = { variants: ['headsum-legsum'], count: 6 }
    const query = settingsQuery(lesson, config)
    const draft = await generateWorksheet(10, '00000602', query)
    expect(draft.questions).toHaveLength(6)
    expect(draft.questions.every(q => q.variant === '头和＋腿和')).toBe(true)
    const originals = draft.questions.filter(q => q.source === '题库原题')
    expect(originals).toHaveLength(4)
    expect(new Set(originals.map(q => q.originalId)).size).toBe(4)
    expect(await generateWorksheet(10, '00000602', draft.questions[0].settings!)).toEqual(draft)
    expect(await generateWorksheet(10, '00000603', query)).not.toEqual(draft)
  })

  it('原题配图读取失败时补足同一变式', async () => {
    const lesson = await loadWorksheetLesson(15)
    const options = readSettings(lesson, new URLSearchParams('source=bank'))
    for (const group of lesson.groups) options.groups[group.id].variants = []
    options.groups.compose.variants = ['rearrange']
    const fetchImage = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('题图不可用'))
    try {
      const sheet = await generateWorksheet(15, '00000001', settingsQuery(lesson, options))
      expect(sheet.questions).toHaveLength(1)
      expect(sheet.questions[0]).toMatchObject({ type: '图形剪拼', source: '生成新题' })
      expect(sheet.questions[0].figure).toBeDefined()
    } finally {
      fetchImage.mockRestore()
    }
  })

  it('重开保存卷换一套时仍沿用原来勾选的变式', async () => {
    const menu = await loadWorksheetLesson(13)
    const options = readSettings(menu, new URLSearchParams('mode=variants'))
    const frozen = settingsQuery(menu, options, true)
    const extended = { ...menu, groups: [...menu.groups, { id: 'new', label: '新增题型', variants: [{ id: 'new', label: '新变式' }] }] }
    const recovered = readSettings(extended, new URLSearchParams(frozen))
    expect(recovered.groups.new.variants).toEqual([])
    expect(recovered.groups.line).toEqual(options.groups.line)
  })

  it('鸡兔补充条件专项完整覆盖 32 个小问，并保留共享题干', async () => {
    const query = 'mode=supplement-practice'
    const draft = await generateWorksheet(10, '00000602', query)
    expect(draft.questions).toHaveLength(32)
    expect(new Set(draft.questions.map(q => q.variant)).size).toBe(32)
    const counts: Record<string, number> = {}
    for (const q of draft.questions) counts[q.type] = (counts[q.type] ?? 0) + 1
    expect(counts).toEqual({ 总量: 2, 单边数量: 4, 差与相等: 6, 整倍数: 4, 非整倍数的比: 2, 倍数带余量: 8, 数量范围: 6 })

    const savedQuestions: unknown[] = JSON.parse(JSON.stringify(draft.questions))
    expect(savedQuestions.every(isWorksheetQuestion)).toBe(true)
    const stems = draft.questions.map(q => q.sharedStem)
    expect(stems.every(Boolean)).toBe(true)
    expect(new Set(stems).size).toBeLessThan(32)
    expect(stems.filter((stem, i) => stem !== stems[i - 1])).toEqual([...new Set(stems)])
    expect(draft.questions[0].settings).toBe(query)
    expect(await generateWorksheet(10, '00000602', query)).toEqual(draft)
    expect(await generateWorksheet(10, '00000603', query)).not.toEqual(draft)
  })

  it('保存的历史鸡兔题和新图题都可回看', () => {
    const legacy = { type: '鸡兔互换', text: '鸡兔各多少只？', answer: '鸡8只，兔3只' }
    expect(isWorksheetQuestion(legacy)).toBe(true)
    expect(isWorksheetQuestion({ ...legacy, figure: { kind: 'text', lines: ['□ + 2 = 5'] } })).toBe(true)
  })

  it('差倍专项覆盖原有七类变式，画图保留条件，列式保留共享题干', async () => {
    const lesson = await loadWorksheetLesson(4)
    const variants = lesson.groups.flatMap(group => group.variants.map(item => `${group.label}/${item.label}`))
    expect(variants).toHaveLength(30)

    const drawing = await generateWorksheet(4, '00000401', 'mode=relationship-diagram')
    expect(drawing.questions.map(q => `${q.type}/${q.variant}`)).toEqual(variants)
    expect(drawing.questions.every(q => !q.text.includes('？') && q.answer.length > 0)).toBe(true)
    expect(drawing.questions.find(q => q.variant === '还要几年达到指定倍数')?.text).toContain('若干年后')

    const query = 'mode=relationship-calculation'
    const calculation = await generateWorksheet(4, '00000401', query)
    const [sum, difference, oneSide, ...separate] = calculation.questions
    expect([sum.variant, difference.variant, oneSide.variant]).toEqual(['给总和求一份', '给差求一份', '给一边求一份'])
    expect(sum.sharedStem).toBeTruthy()
    expect(difference.sharedStem).toBe(sum.sharedStem)
    expect(oneSide.sharedStem).toBe(sum.sharedStem)
    expect(separate.map(q => `${q.type}/${q.variant}`)).toEqual(variants)
    expect(separate.every(q => q.answer.includes('＝') && !q.sharedStem)).toBe(true)
    expect(calculation.questions.every(isWorksheetQuestion)).toBe(true)
    expect(sum.settings).toBe(query)
    expect(await generateWorksheet(4, '00000401', query)).toEqual(calculation)
  })

  it('盈亏画对联卷覆盖五种标准关系和所有转化，每对条件都能求出正整数', async () => {
    const sheet = await generateWorksheet(12, '00001234', 'mode=balance-couplets')
    expect(sheet.questions.map(question => question.variant)).toEqual([
      '盈盈', '盈恰', '盈亏', '恰亏', '亏亏',
      '统一整袋与散件的单位', '两次不足，单位不同', '几人完全没分到',
      '空出整桌', '有桌未坐满', '既空整桌又有一桌未满', '比较空整桌与空座位', '由两种情况推算第三种方案',
      '增加分配对象', '减少分配对象', '分别增加和减少对象', '部分对象分得不同',
      '提前完成', '延后完成', '同一路程的提前与迟到', '只在部分时段改变用量',
      '个别人少分', '延后完成与最后一天少读', '整袋加散件与整份未领到', '个别超额、减少对象与未坐满',
    ])

    for (const question of sheet.questions) {
      const lines = question.answer.split('\n')
      expect(lines).toHaveLength(2)
      const [first, second] = lines.map(line => {
        const parts = /^[^0-9]+(\d+)[^，]+，(?:恰好|([余缺])(\d+)[^。]+)。$/.exec(line)
        if (!parts) throw new Error('对联格式错误：' + line)
        return { each: Number(parts[1]), balance: Number(parts[3] ?? 0) * (parts[2] === '缺' ? -1 : 1) }
      })
      const objects = (first.balance - second.balance) / (second.each - first.each)
      expect(Number.isInteger(objects), question.variant).toBe(true)
      expect(objects, question.variant).toBeGreaterThan(0)
      expect(first.each * objects + first.balance, question.variant).toBeGreaterThan(0)
    }
  })

  it('盈亏列式卷包含五种关系的三种求法、结果换算和第三种方案，换卷保留模式', async () => {
    const query = 'mode=balance-calculation'
    const sheet = await generateWorksheet(12, '00001234', query)
    expect(sheet.questions).toHaveLength(17)
    for (const type of ['盈盈', '盈恰', '盈亏', '恰亏', '亏亏']) {
      expect(sheet.questions.filter(question => question.type === type).map(question => question.variant))
        .toEqual(['求分配对象数', '求总量', '求分配对象数和总量'])
    }
    expect(sheet.questions.slice(-2).map(question => question.type)).toEqual(['结果换算', '第三种方案'])
    expect(sheet.questions.every(question => Boolean(question.sharedStem))).toBe(true)
    expect(sheet.questions[0].sharedStem).toBe(sheet.questions[1].sharedStem)
    expect(sheet.questions[0].settings).toBe(query)
    expect(await generateWorksheet(12, '00001234', query)).toEqual(sheet)
    expect(await generateWorksheet(12, '00001235', query)).not.toEqual(sheet)
  })
})
