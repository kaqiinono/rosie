import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { pageByKey, progress } from '@rosie/workbook'
import { sendToParent } from '@rosie/chinese/parent-reviews'
import AnswerEditor from '@/components/workbook-preview/AnswerEditor'
import { buildSheet } from '@/components/workbook/buildSheet'
import { assess, cells, fresh, summarize, supportsParentReview, type Practice } from '@/components/workbook-preview/practice'
import { inkHint } from '@/components/workbook-preview/inkCheck'
import { needsReview } from '@/components/workbook-preview/cloudReview'

vi.mock('@rosie/chinese/parent-reviews', () => ({ sendToParent: vi.fn(), StudentReviews: () => null }))
vi.mock('@rosie/chinese/writing-options', () => ({ useWritingOptions: () => ({}) }))
vi.mock('@rosie/chinese', () => import('../../../packages/chinese/src/special/recognizeInk'))
vi.mock('@rosie/core', () => ({ supabase: {} }))
vi.mock('@/components/workbook-preview/SentenceBoard', () => ({ default: () => null }))
vi.mock('@/components/workbook/ReadingExercise', () => ({}))

const sheet = buildSheet(pageByKey.get('g2a-cn-1')!,'')
const index = 12
const q = sheet.questions[index]
const line = [{x:120,y:300},{x:640,y:440}]
const entry = { strokes:[line], text:'', candidates:['之','亡','立'] }
const practice: Practice = {
  ...fresh(), index, active:2, checked:{[index]:true},
  answers:{ '12-0-0':entry, '12-1-0':entry, '12-1-1':{strokes:[line],text:'上'} },
}

function editor(state: Practice, markParent = vi.fn(), onActivate = vi.fn()) {
  return <AnswerEditor parent={{ owner:'owner', questionKey:'g2a-cn-1:12', busy:false, sending:false,
    setSending:vi.fn(), markParent, synced:true }} sheet={sheet} practice={state}
    status={assess(sheet,index,state.answers,state.reviews[index])}
    navigation={action => action} disabled={false} givenVisible={() => true} onReveal={vi.fn()}
    onActivate={onActivate} onWrite={vi.fn()} onSentence={vi.fn()} onText={vi.fn()} onCheck={vi.fn()} />
}

describe('二上语文练习册原稿送批', () => {
  it('第 13 题无需选错字就可交原稿，失败不丢笔迹，重试沿用同一编号', async () => {
    expect(q.title).toBe('加偏旁再组词 · 上')
    expect(supportsParentReview(q)).toBe(true)
    expect(cells(q,index)).toHaveLength(3)
    const submit = vi.mocked(sendToParent).mockRejectedValueOnce(new Error('稍后重试')).mockResolvedValueOnce({id:'review'})
    const mark = vi.fn()
    const view = render(editor(practice,mark))
    expect(screen.queryByText(/让座/)).toBeNull()
    const button = screen.getByRole('button',{name:'提交家长批改'})
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('稍后重试')
    expect(mark).not.toHaveBeenCalled()
    fireEvent.click(button)
    await waitFor(() => expect(mark).toHaveBeenCalledWith(index,'review'))
    expect(submit.mock.calls[0][1]).toBe(submit.mock.calls[1][1])
    expect(submit.mock.calls[1][2].evidence.cells?.[0].hint).toBe('有几个可能的字，还不能确定。')
    expect(submit.mock.calls[1][2]).toMatchObject({
      source:'workbook',question_key:'g2a-cn-1:12',answer:'□　□上',
      evidence:{cells:[{strokes:[line],text:''},{strokes:[line],text:''},{strokes:[line],text:'上'}]},
    })
    view.rerender(editor({...practice,reviews:{[index]:{manualId:'review',result:'待复核'}}}))
    expect(screen.getByText(/等待家长批改/)).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'提交家长批改'})).toBeNull()
    expect(screen.queryByText('之')).toBeNull()
  })

  it('有空格、整题选写、纯选择和已判对的普通手写题不能重复送批', () => {
    const view = render(editor({...practice,answers:{...practice.answers,'12-1-0':undefined}}))
    expect(screen.queryByRole('button',{name:'提交家长批改'})).toBeNull()
    view.rerender(editor({...practice,answers:{
      '12-0-0':{...entry,text:'让'}, '12-1-0':{...entry,text:'让'}, '12-1-1':{...entry,text:'座'},
    }}))
    expect(screen.queryByRole('button',{name:'提交家长批改'})).toBeNull()
    expect(supportsParentReview(sheet.questions[10])).toBe(false)
    expect(supportsParentReview({...q,region:true})).toBe(false)
    expect(supportsParentReview({...q,daily:{word:'让',given:['让'],mark:''}})).toBe(false)
  })

  it('家长判定优先于未辨认文字，整页重查不再请求 AI，待批不计对错', () => {
    expect(assess(sheet,index,practice.answers)).toBe('请确认')
    for (const result of ['待复核','正确','错误'] as const) {
      const state = {...practice,reviews:{[index]:{manualId:'review',result}}}
      const stats = summarize(sheet,state)
      expect(needsReview(sheet,index,state,true)).toBe(false)
      expect(progress(stats.statuses,state.checked,[index])).toMatchObject({
        assessed:result === '待复核' ? 0 : 1, correct:result === '正确' ? 1 : 0,
        pending:result === '待复核' ? [index] : [], wrong:result === '错误' ? [index] : [],
      })
    }
  })
})

describe('未自动确认的原因', () => {
  it('逐格说明首个疑似错序和逆向，点格号可核对，重写和手动确认后移除旧提示', () => {
    const onActivate = vi.fn()
    const state: Practice = {...practice,answers:{ ...practice.answers,
      '12-0-0':{...entry,inkCheck:'order',inkIssue:{result:'order',stroke:1,expectedStroke:2,reversed:false}},
      '12-1-0':{...entry,inkCheck:'order',inkIssue:{result:'order',stroke:3,expectedStroke:3,reversed:true}},
    }}
    const view = render(editor(state,vi.fn(),onActivate))
    const hints = screen.getByRole('status',{name:'未自动确认的原因'})
    expect(hints).toHaveTextContent('第 1 笔像是标准写法的第 2 笔')
    expect(hints).toHaveTextContent('第 3 笔可能写反了')
    fireEvent.click(screen.getByRole('button',{name:'查看第 1 格笔迹'}))
    expect(onActivate).toHaveBeenCalledWith(0)
    view.rerender(editor({...state,answers:{...state.answers,
      '12-0-0':{...state.answers['12-0-0']!,confirmed:true,text:'让'},
      '12-1-0':{...entry,reading:true},
    }}))
    expect(screen.queryByRole('status',{name:'未自动确认的原因'})).toBeNull()
  })

  it('区分识别冲突、在线识别失败和字库缺失，不给出猜测笔次', () => {
    const first = cells(q,index)[0]
    expect(inkHint(q,first,{...entry,trace:'之',ocr:'立'})).toContain('按笔画和按字形')
    expect(inkHint(q,first,{...entry,visionFailed:true})).toContain('在线识别没成功')
    expect(inkHint(q,first,{...entry,inkIssue:{result:'uncertain',reason:'missing'}})).toContain('字库里缺少')
    expect(inkHint(q,first,{...entry,inkIssue:{result:'uncertain',reason:'unavailable'}})).toContain('没加载成功')
    expect(inkHint(q,first,{...entry,inkIssue:{result:'uncertain',reason:'tiny'}})).toContain('写大一些')
    expect(inkHint(q,first,{...entry,strokes:[]})).toBeUndefined()
    expect(inkHint(q,{...first,given:'上'},entry)).toBeUndefined()
  })
})
