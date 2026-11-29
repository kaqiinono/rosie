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

  it('保存的历史鸡兔题和新图题都可回看', () => {
    const legacy = { type: '鸡兔互换', text: '鸡兔各多少只？', answer: '鸡8只，兔3只' }
    expect(isWorksheetQuestion(legacy)).toBe(true)
    expect(isWorksheetQuestion({ ...legacy, figure: { kind: 'text', lines: ['□ + 2 = 5'] } })).toBe(true)
  })
})
