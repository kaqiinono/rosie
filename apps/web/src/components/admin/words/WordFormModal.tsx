'use client'

import { useState } from 'react'
import type { WordEntry, WordVocabType } from '@rosie/core'
import { enrichWord, parseWordFormsCell, type EnrichResult } from '@rosie/english'
import { getWordImagePublicUrl, hilite } from '@rosie/english'
import { KW_COLORS, DEFAULT_KW_COLOR, type StageTree } from './types'
import { AppDialog, FormSelect } from '@rosie/ui'
import { Button, IconButton, TextArea, TextField } from '@rosie/ui/themes'

type Props = {
  /** When provided, modal is in "edit" mode; otherwise "create". */
  initial?: WordEntry
  /** Default stage for new words (the currently active 词库). */
  defaultStage: string
  /** Merged stage→unit→lesson tree (vocab + drafts) for cascading selects. */
  tree: StageTree[]
  onCreateStage: (stage: string) => void
  onCreateUnit: (stage: string, unit: string) => void
  onCreateLesson: (stage: string, unit: string, lesson: string) => void
  onCancel: () => void
  onSubmit: (entry: WordEntry, original?: WordEntry) => Promise<void>
}

const labelCls = 'mb-1 block text-[11px] font-extrabold tracking-wide text-slate-500 uppercase'

const NEW = '__new__'

function saveErrorMessage(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
  switch (code) {
    case '23505': return '这课已有相同的单词，未覆盖原记录。请检查单词或课次。'
    case 'PT409': return '学习计划里已有这个词，无法合并两份进度。请先调整计划。'
    case '40001':
    case 'P0002': return '这条记录已变更，请刷新词库后重新编辑。'
    case '42501': return '没有保存权限，请使用管理员账号登录。'
    case 'CATALOG_RELOAD': return '已保存，但词库刷新失败。请刷新页面查看最新内容。'
    default: return '无法确认保存结果，请检查网络并刷新词库后重试。'
  }
}

// 级联可创建下拉：选已有项，或选「➕ 新建…」切到内联输入
function CreatableSelect({
  value,
  options,
  placeholder,
  createLabel,
  disabled,
  onChange,
  onCreate,
}: {
  value: string
  options: string[]
  placeholder: string
  createLabel: string
  disabled?: boolean
  onChange: (v: string) => void
  onCreate: (v: string) => void
}) {
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')

  if (creating) {
    const confirm = () => {
      const v = draft.trim()
      if (!v) return
      onCreate(v)
      setDraft('')
      setCreating(false)
    }
    return (
      <div className="flex gap-1.5">
        <TextField.Root
          autoFocus
          size="2"
          className="min-w-0 flex-1"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirm()
            if (e.key === 'Escape') setCreating(false)
          }}
          placeholder={placeholder}
        />
        <IconButton
          type="button"
          onClick={confirm}
          variant="solid"
          color="jade"
          size="2"
          className="shrink-0"
        >
          ✓
        </IconButton>
        <IconButton
          type="button"
          onClick={() => setCreating(false)}
          variant="soft"
          color="gray"
          size="2"
          className="shrink-0"
        >
          ✕
        </IconButton>
      </div>
    )
  }

  return (
    <FormSelect
      className="w-full"
      size="2"
      ariaLabel={placeholder}
      placeholder={placeholder}
      value={options.includes(value) ? value : ''}
      disabled={disabled}
      onValueChange={(next) => {
        if (next === NEW) setCreating(true)
        else onChange(next)
      }}
      options={[
        { value: '', label: placeholder },
        ...options.map((o) => ({ value: o, label: o })),
        { value: NEW, label: `➕ ${createLabel}` },
      ]}
    />
  )
}

export default function WordFormModal({
  initial,
  defaultStage,
  tree,
  onCreateStage,
  onCreateUnit,
  onCreateLesson,
  onCancel,
  onSubmit,
}: Props) {
  const [stage, setStage] = useState(initial?.stage ?? defaultStage ?? '')
  const [unit, setUnit] = useState(initial?.unit ?? '')
  const [lesson, setLesson] = useState(initial?.lesson ?? '')
  const [word, setWord] = useState(initial?.word ?? '')
  const [vocabType, setVocabType] = useState<WordVocabType | ''>(initial?.vocabType ?? '')
  const [partOfSpeech, setPartOfSpeech] = useState((initial?.partOfSpeech ?? []).join(', '))
  const [explanation, setExplanation] = useState(initial?.explanation ?? '')
  const [chineseDef, setChineseDef] = useState(initial?.chineseDef ?? '')
  const [ipa, setIpa] = useState(initial?.ipa ?? '')
  const [example, setExample] = useState(initial?.example ?? '')
  const [phonics, setPhonics] = useState(initial?.phonics ?? '')
  const [syllables, setSyllables] = useState((initial?.syllables ?? []).join(', '))
  const [keywords, setKeywords] = useState<[string, string][]>(initial?.keywords ?? [])
  const [wordFormsJson, setWordFormsJson] = useState(
    initial?.wordForms ? JSON.stringify(initial.wordForms, null, 2) : '',
  )
  const [wordFormsError, setWordFormsError] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [enriching, setEnriching] = useState(false)
  const [enrichInfo, setEnrichInfo] = useState<EnrichResult | null>(null)

  // 级联选项
  const stageOptions = tree.map((t) => t.stage)
  const unitOptions = tree.find((t) => t.stage === stage)?.units.map((u) => u.unit) ?? []
  const lessonOptions =
    tree.find((t) => t.stage === stage)?.units.find((u) => u.unit === unit)?.lessons ?? []

  const canSubmit =
    unit.trim().length > 0 &&
    lesson.trim().length > 0 &&
    word.trim().length > 0 &&
    explanation.trim().length > 0 &&
    !submitting

  const canEnrich = word.trim().length > 0 && !enriching && !submitting

  const handleAutoFill = async () => {
    if (!canEnrich) return
    setEnriching(true)
    setEnrichInfo(null)
    try {
      const r = await enrichWord(word.trim(), stage.trim() || undefined)
      if (r.ipa) setIpa(r.ipa)
      if (r.explanation) setExplanation(r.explanation)
      if (r.chineseDef) setChineseDef(r.chineseDef)
      if (r.example) setExample(r.example)
      if (r.wordForms) setWordFormsJson(JSON.stringify(r.wordForms, null, 2))
      setEnrichInfo(r)
    } finally {
      setEnriching(false)
    }
  }

  const handleSave = async () => {
    if (!canSubmit) return
    setSaveError('')
    let wordForms: WordEntry['wordForms']
    try {
      wordForms = parseWordFormsCell(wordFormsJson)
      setWordFormsError('')
    } catch (error) {
      setWordFormsError(error instanceof Error ? error.message : '特殊词形 JSON 无效')
      return
    }
    setSubmitting(true)
    try {
      const cleanedKeywords = keywords
        .map(([t, c]) => [t.trim(), c.trim()] as [string, string])
        .filter(([t, c]) => t.length > 0 && c.length > 0)
      const cleanedSyllables = syllables
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const cleanedPartOfSpeech = partOfSpeech
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
      const entry: WordEntry = {
        stage: stage.trim() || undefined,
        unit: unit.trim(),
        lesson: lesson.trim(),
        word: word.trim(),
        explanation: explanation.trim(),
        chineseDef: chineseDef.trim() || undefined,
        ipa: ipa.trim() || undefined,
        example: example.trim() || undefined,
        phonics: phonics.trim() || undefined,
        syllables: cleanedSyllables.length ? cleanedSyllables : undefined,
        keywords: cleanedKeywords.length ? cleanedKeywords : undefined,
        vocabType: vocabType || undefined,
        partOfSpeech: cleanedPartOfSpeech.length ? cleanedPartOfSpeech : undefined,
        wordForms,
        // Preserve image metadata — toRow nulls omitted optional fields
        imagePath: initial?.imagePath,
        imageMatchScore: initial?.imageMatchScore,
        imageMatchQuery: initial?.imageMatchQuery,
        imageSource: initial?.imageSource,
        imagePexelsId: initial?.imagePexelsId,
      }
      await onSubmit(entry, initial)
    } catch (error) {
      setSaveError(saveErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  const keyChanged =
    !!initial &&
    (initial.unit !== unit.trim() ||
      initial.lesson !== lesson.trim() ||
      initial.word !== word.trim() ||
      (initial.stage ?? '') !== stage.trim())

  const validKeywords = keywords.filter((k) => k[0].trim())
  const previewHtml =
    explanation.trim() && validKeywords.length ? hilite(explanation, validKeywords) : ''

  return (
    <AppDialog
      open
      size="form"
      title={initial ? '编辑单词' : '添加单词'}
      description="必填：词库 / 单元 / 课次 / 单词 / 英文释义"
      closeDisabled={submitting || enriching}
      onOpenChange={(open) => {
        if (!open && !submitting && !enriching) onCancel()
      }}
    >
      <div>
        <div className="space-y-3">
          {/* 级联：词库 → 单元 → 课次 */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={labelCls}>词库 *</label>
              <CreatableSelect
                value={stage}
                options={stageOptions}
                placeholder="选择词库"
                createLabel="新建词库"
                onChange={(v) => {
                  setStage(v)
                  setUnit('')
                  setLesson('')
                }}
                onCreate={(v) => {
                  onCreateStage(v)
                  setStage(v)
                  setUnit('')
                  setLesson('')
                }}
              />
            </div>
            <div>
              <label className={labelCls}>单元 *</label>
              <CreatableSelect
                value={unit}
                options={unitOptions}
                placeholder="选择单元"
                createLabel="新建单元"
                disabled={!stage.trim()}
                onChange={(v) => {
                  setUnit(v)
                  setLesson('')
                }}
                onCreate={(v) => {
                  onCreateUnit(stage, v)
                  setUnit(v)
                  setLesson('')
                }}
              />
            </div>
            <div>
              <label className={labelCls}>课次 *</label>
              <CreatableSelect
                value={lesson}
                options={lessonOptions}
                placeholder="选择课次"
                createLabel="新建课次"
                disabled={!unit.trim()}
                onChange={(v) => setLesson(v)}
                onCreate={(v) => {
                  onCreateLesson(stage, unit, v)
                  setLesson(v)
                }}
              />
            </div>
          </div>

          {/* 单词 + 自动填充 */}
          <div>
            <label className={labelCls}>单词 / 短语 *</label>
            <div className="flex gap-2">
              <TextField.Root
                size="2"
                className="min-w-0 flex-1"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder="apple"
              />
              <Button
                type="button"
                onClick={handleAutoFill}
                disabled={!canEnrich}
                color="indigo"
                variant="solid"
                size="2"
                className="shrink-0"
                title="根据单词自动生成音标 / 中英文释义 / 例句，填入后可修改"
              >
                {enriching ? '生成中…' : '✨ 自动填充'}
              </Button>
            </div>
          </div>

          <div>
            <label className={labelCls}>词汇带 (Target / Context / Extension)</label>
            <FormSelect
              className="w-full"
              size="2"
              ariaLabel="词汇带"
              value={vocabType}
              onValueChange={(next) => setVocabType((next || '') as WordVocabType | '')}
              options={[
                { value: '', label: '（未设置）' },
                { value: 'Target', label: 'Target' },
                { value: 'Context', label: 'Context' },
                { value: 'Extension', label: 'Extension' },
              ]}
            />
          </div>

          {initial?.imagePath && (
            <div className="border-kid-line flex items-center gap-3 rounded-xl border-2 bg-slate-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getWordImagePublicUrl(initial.imagePath)}
                alt=""
                className="h-14 w-14 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
                  配图
                </div>
                <a
                  href={`/admin/word-images`}
                  className="text-[12px] font-bold text-indigo-600 hover:underline"
                >
                  在配图页管理 →
                </a>
              </div>
            </div>
          )}

          {enrichInfo && (
            <div
              className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-[12px]"
              style={
                enrichInfo.source === 'ai'
                  ? {
                      background: 'rgba(99,102,241,0.10)',
                      border: '1px solid rgba(99,102,241,0.30)',
                      color: '#4338ca',
                    }
                  : {
                      background: 'rgba(245,158,11,0.10)',
                      border: '1px solid rgba(245,158,11,0.35)',
                      color: '#92400e',
                    }
              }
            >
              <span className="rounded-full bg-white px-2 py-0.5 font-extrabold">
                {enrichInfo.source === 'ai'
                  ? `🤖 百炼（${enrichInfo.model ?? 'AI'}）`
                  : '📖 免费词典 (dictionaryapi.dev)'}
              </span>
              <span className="font-bold">已填入下方字段，请确认或修改后再添加。</span>
              {enrichInfo.note && <span className="opacity-80">{enrichInfo.note}</span>}
            </div>
          )}

          <div>
            <label className={labelCls}>英文释义 (explanation) *</label>
            <TextField.Root
              size="2"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="a round fruit"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>中文释义</label>
              <TextField.Root
                size="2"
                value={chineseDef}
                onChange={(e) => setChineseDef(e.target.value)}
                placeholder="苹果"
              />
            </div>
            <div>
              <label className={labelCls}>音标 (IPA)</label>
              <TextField.Root
                size="2"
                value={ipa}
                onChange={(e) => setIpa(e.target.value)}
                placeholder="/ˈæpəl/"
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>词性（逗号分隔）</label>
            <TextField.Root
              size="2"
              value={partOfSpeech}
              onChange={(e) => setPartOfSpeech(e.target.value)}
              placeholder="n., v."
            />
          </div>

          <div>
            <label className={labelCls}>例句 (example)</label>
            <TextField.Root
              size="2"
              value={example}
              onChange={(e) => setExample(e.target.value)}
              placeholder="I eat an apple every day."
            />
          </div>

          {/* 高级字段 */}
          <Button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            variant="ghost"
            color="gray"
            size="1"
          >
            {showAdvanced ? '▾' : '▸'} 高级字段（特殊词形 / 音节 / 关键词高亮 / phonics，选填）
          </Button>
          {showAdvanced && (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3">
              <div>
                <label className={labelCls}>特殊词形 word_forms（JSON）</label>
                <TextArea
                  size="2"
                  rows={6}
                  value={wordFormsJson}
                  onChange={(event) => {
                    setWordFormsJson(event.target.value)
                    setWordFormsError('')
                  }}
                  placeholder={'{"past":["thought"],"pastParticiple":["thought"]}'}
                />
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  仅填写规则无法生成的形式；每类使用字符串数组。支持
                  plural、thirdPerson、presentParticiple、past、pastParticiple、comparative、superlative、other
                  和 disableGenerated。
                </p>
                {wordFormsError && (
                  <p className="mt-1 text-[11px] font-bold text-red-600">{wordFormsError}</p>
                )}
              </div>
              <div>
                <label className={labelCls}>phonics</label>
                <TextField.Root
                  size="2"
                  value={phonics}
                  onChange={(e) => setPhonics(e.target.value)}
                  placeholder="a-pp-le"
                />
              </div>
              <div>
                <label className={labelCls}>音节 (syllables，逗号分隔)</label>
                <TextField.Root
                  size="2"
                  value={syllables}
                  onChange={(e) => setSyllables(e.target.value)}
                  placeholder="ap, ple"
                />
              </div>
              <div>
                <label className={labelCls}>关键词高亮</label>
                <p className="mb-2 text-[11px] text-slate-500">
                  从「英文释义」里挑出要强调的词/短语，给它选一个颜色——做题时这些词会以该颜色高亮显示。
                </p>
                <div className="space-y-2">
                  {keywords.map((kw, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <TextField.Root
                        size="2"
                        className="min-w-0 flex-1"
                        value={kw[0]}
                        onChange={(e) =>
                          setKeywords((prev) =>
                            prev.map((p, j) => (j === i ? [e.target.value, p[1]] : p)),
                          )
                        }
                        placeholder="释义里的词/短语"
                      />
                      <div className="flex shrink-0 gap-1">
                        {KW_COLORS.map((c) => {
                          const active = kw[1] === c.cls
                          return (
                            // native-ok: 关键词颜色色板，圆形纯色色块需自定义背景色与选中描边，不是标准按钮
                            <button
                              key={c.cls}
                              type="button"
                              title={c.label}
                              onClick={() =>
                                setKeywords((prev) =>
                                  prev.map((p, j) => (j === i ? [p[0], c.cls] : p)),
                                )
                              }
                              className="h-7 w-7 cursor-pointer rounded-full transition"
                              style={{
                                background: c.hex,
                                outline: active
                                  ? '2px solid #0f172a'
                                  : '1px solid rgba(15,23,42,0.12)',
                                outlineOffset: active ? '2px' : '0',
                                transform: active ? 'scale(1.08)' : undefined,
                              }}
                              aria-pressed={active}
                            />
                          )
                        })}
                      </div>
                      <IconButton
                        type="button"
                        onClick={() => setKeywords((prev) => prev.filter((_, j) => j !== i))}
                        variant="ghost"
                        color="red"
                        size="2"
                        className="shrink-0"
                      >
                        ✕
                      </IconButton>
                    </div>
                  ))}
                  <Button
                    type="button"
                    onClick={() => setKeywords((prev) => [...prev, ['', DEFAULT_KW_COLOR]])}
                    variant="outline"
                    color="gray"
                    size="1"
                  >
                    + 添加关键词
                  </Button>
                </div>
                {previewHtml && (
                  <div className="mt-2 rounded-lg bg-white p-2 text-[13px] text-slate-700">
                    <span className="mr-1 text-[11px] font-bold text-slate-400">预览：</span>
                    <span dangerouslySetInnerHTML={{ __html: previewHtml }} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {keyChanged && (
          <div
            className="mt-3 rounded-lg px-3 py-2 text-[12px] font-bold text-amber-800"
            style={{
              background: 'rgba(245,158,11,0.10)',
              border: '1px solid rgba(245,158,11,0.35)',
            }}
          >
            只修改这条记录，保留历史学习记录。同课已有相同单词时不会覆盖。
            {initial?.word !== word.trim() && ' 请核对音标、释义、例句和高级字段。'}
          </div>
        )}

        {saveError && <p role="alert" className="mt-3 text-sm font-bold text-red-700">{saveError}</p>}

        <div className="mt-5 flex gap-2">
          <Button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            variant="outline"
            color="gray"
            size="2"
            className="flex-1"
          >
            取消
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={!canSubmit}
            size="2"
            className="flex-[2]"
          >
            {submitting ? '保存中…' : initial ? '保存修改' : '添加单词'}
          </Button>
        </div>
      </div>
    </AppDialog>
  )
}
