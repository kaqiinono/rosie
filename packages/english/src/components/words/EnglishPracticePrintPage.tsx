'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { getWordMasteryLevel, type WordEntry } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import {
  buildPracticePrintTitle,
  buildPrintSections,
  buildPrintPapers,
  orderWordsForPrint,
  reorderPrintSections,
  type PrintPaper,
  parsePrintLessons,
  parsePrintMastery,
  parsePrintTypes,
  parsePrintUnits,
  parsePrintVocabTypes,
  parsePrintWords,
  sanitizePrintDocumentTitle,
  nextPrintSeed,
} from '../../utils/english-practice-print-helpers'
import { getFilteredWords, lessonChipTag, letterCount, wordKey } from '../../utils/english-helpers'
import { usePrintHighlights } from '../../hooks/usePrintHighlights'
import { definitionId, sizes, type PrintSettings } from '../../utils/print-highlights'
import { PrintDefinition, type EditDefinition } from './PrintDefinition'
import { PrintToolbar } from './PrintToolbar'
import { LinkButton } from '@rosie/ui'
import { Button, TextField } from '@rosie/ui/themes'

/** Minimum width ≈ three short English words; grows for longer phrases. */
function printFourLineWidthRem(word: string): number {
  const letters = letterCount(word)
  const spaces = (word.match(/\s/g) ?? []).length
  const units = letters + spaces * 0.65
  const fromWord = units * 0.72
  const minThreeWords = 16.5
  return Math.min(32, Math.max(minThreeWords, fromWord))
}

function PrintFourLineGrid() {
  return <div className="en-print-four-line-grid" aria-hidden="true" />
}

function PrintQuestionBlock({
  question, settings, edit, illustrations,
}: {
  settings: PrintSettings
  illustrations: ReturnType<typeof usePrintHighlights>['illustrations']
  edit?: EditDefinition
  question: ReturnType<typeof buildPrintSections>[number]['questions'][number]
}) {
  const isC = question.type === 'C'
  const isPassage = question.type === 'E'
  const lessonTag = lessonChipTag(question.word.unit, question.word.lesson)
  const vocabType = question.word.vocabType

  function definition(word: WordEntry) {
    const id = definitionId(word)
    const marks = settings.marks.get(id) ?? []
    const picture = settings.pictures.get(id)
    return (
      <span className="en-print-definition" style={{ fontSize: `${sizes[settings.size]}pt` }}
        tabIndex={edit ? undefined : 0}
        onPaste={event => illustrations.paste(id, event)}>
        {edit && <span className="en-no-print"><PrintDefinition word={word} marks={marks} edit={edit} /></span>}
        <span className={edit ? 'hidden print:inline' : undefined}><PrintDefinition word={word} marks={marks} /></span>
        {picture && (
          <Image src={picture.image.src} unoptimized alt="释义配图"
            width={picture.image.naturalWidth} height={picture.image.naturalHeight}
            className="mt-2 block max-w-full" style={{ width: `${picture.width}pt`, height: 'auto' }} />
        )}
        {illustrations.adding && (
          <span className="en-no-print mt-2 flex flex-wrap items-center gap-2">
            <TextField.Root size="1" className="max-w-full" aria-label="粘贴释义配图"
              placeholder={picture ? '粘贴新图替换' : '在此粘贴图片'}
              value="" onChange={() => {}} autoComplete="off" />
            {picture && <Button size="1" color="red" variant="soft"
              onClick={() => illustrations.remove(id)}>移除图片</Button>}
          </span>
        )}
      </span>
    )
  }

  if (isC) {
    const gridWidthRem = printFourLineWidthRem(question.word.word)
    return (
      <div className="en-print-question en-print-question-spell">
        <div className="en-print-spell-row">
          <div className="en-print-spell-def">
            <span className="en-print-qnum">{question.num}.</span>
            <span className="en-print-spell-prompt">{definition(question.word)}</span>
            {vocabType && (
              <span
                className={`en-print-vocab-type en-print-vocab-type-${vocabType.toLowerCase()}`}
              >
                {vocabType}
              </span>
            )}
            <span className="en-print-lesson-tag">{lessonTag}</span>
          </div>
          <div
            className="en-print-spell-grid"
            style={{ width: `${gridWidthRem}rem` }}
            aria-hidden="true"
          >
            <PrintFourLineGrid />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="en-print-question">
      <div className="en-print-question-stem">
        <span className="en-print-qnum">{question.num}.</span>
        <span className={`en-print-prompt ${isPassage ? 'en-print-prompt-passage' : ''}`}>
          {question.type === 'A' ? definition(question.word) : isPassage ? `“${question.prompt}”` : question.prompt}
        </span>
        {vocabType && (
          <span className={`en-print-vocab-type en-print-vocab-type-${vocabType.toLowerCase()}`}>
            {vocabType}
          </span>
        )}
        <span className="en-print-lesson-tag">{lessonTag}</span>
      </div>

      {question.ipa && <div className="en-print-ipa">{question.ipa}</div>}

      <div className="en-print-options">
        {question.options.map((opt) => (
          <div key={opt.label} className="en-print-option">
            <span className="en-print-option-label">{opt.label}.</span>
            <span className="en-print-option-text">{opt.definition ? definition(opt.definition) : opt.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function SavePracticePdf({ title, papers, settings, zip = false }: {
  title: string
  papers: PrintPaper[]
  settings: PrintSettings
  zip?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [download, setDownload] = useState<{ url: string; papers: PrintPaper[]; settings: PrintSettings } | null>(null)
  const url = download?.papers === papers && download.settings === settings ? download.url : ''
  const request = useRef(0)
  const filename = `${sanitizePrintDocumentTitle(title)}.${zip ? 'zip' : 'pdf'}`

  useEffect(() => {
    setBusy(false)
    setError(false)
    // request is an invalidation counter, not a DOM ref: bumping it in cleanup
    // cancels in-flight saves when sections change or the page unmounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { request.current++ }
  }, [papers, settings])
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url)
  }, [url])

  async function save() {
    const id = ++request.current
    setBusy(true)
    setError(false)
    try {
      const { createPracticePdf, createPracticeZip } = await import('../../utils/english-practice-pdf')
      const file = await (zip ? createPracticeZip : createPracticePdf)(papers, settings)
      if (request.current !== id) return
      const href = URL.createObjectURL(file)
      setDownload({ url: href, papers, settings })
      // Keep a real download link available if the browser requires a fresh tap.
      const link = document.createElement('a')
      link.href = href
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch {
      if (request.current === id) setError(true)
    } finally {
      if (request.current === id) setBusy(false)
    }
  }

  if (url) return <LinkButton href={url} download={filename}>{zip ? '下载 ZIP' : '下载 PDF'}</LinkButton>
  return (
    <Button type="button" size="1" variant="soft" loading={busy} disabled={busy} onClick={save}>
      {error ? '重试' : zip ? '分卷 ZIP' : papers.length > 1 ? '合并 PDF' : '保存 PDF'}
    </Button>
  )
}

function parseSeed(raw: string | null): number {
  if (!raw) return 42
  const parsed = Number(raw)
  return Number.isSafeInteger(parsed) ? parsed >>> 0 : 42
}

export default function EnglishPracticePrintPage() {
  const { user } = useWordsContext()
  const params = useSearchParams()
  return <PracticePrint key={`${user?.id}-${params.toString()}`} />
}

function PracticePrint() {
  const { vocab, masteryMap, selStage, setSelStage, isVocabLoading } = useWordsContext()
  const searchParams = useSearchParams()
  const requestedSeed = useMemo(() => parseSeed(searchParams.get('seed')), [searchParams])
  const [printSeed, setPrintSeed] = useState(requestedSeed)
  const [count, setCount] = useState(1)

  const stage = searchParams.get('stage') ?? '4A'

  // Vocab is loaded per textbook — make sure the active one matches the print
  // request (the print tab may open with a different stage persisted).
  useEffect(() => {
    if (stage !== selStage) setSelStage(stage)
  }, [stage, selStage, setSelStage])

  const stageReady = stage === selStage && !isVocabLoading

  const selUnits = useMemo(() => parsePrintUnits(searchParams.get('units')), [searchParams])
  const selLessons = useMemo(() => parsePrintLessons(searchParams.get('lessons')), [searchParams])
  const selWords = useMemo(() => parsePrintWords(searchParams.get('words')), [searchParams])
  const types = useMemo(() => parsePrintTypes(searchParams.get('types')), [searchParams])
  const masteryFilter = useMemo(
    () => parsePrintMastery(searchParams.get('mastery')),
    [searchParams],
  )
  const vocabTypes = useMemo(
    () => parsePrintVocabTypes(searchParams.get('vocabTypes')),
    [searchParams],
  )

  const filteredWords = useMemo(() => {
    let base = getFilteredWords(vocab, stage, selUnits, selLessons, selWords)
    if (vocabTypes.size < 3) {
      base = base.filter((v) => v.vocabType && vocabTypes.has(v.vocabType))
    }
    if (masteryFilter !== null) {
      base = base.filter(
        (v) => getWordMasteryLevel(masteryMap[wordKey(v)]?.correct ?? 0) === masteryFilter,
      )
    }
    return base
  }, [vocab, stage, selUnits, selLessons, selWords, vocabTypes, masteryFilter, masteryMap])

  const sections = useMemo(
    () => buildPrintSections(filteredWords, types, vocab, requestedSeed),
    [filteredWords, types, vocab, requestedSeed],
  )

  const title = useMemo(
    () => buildPracticePrintTitle(stage, selUnits, selLessons, filteredWords.length, types),
    [stage, selUnits, selLessons, filteredWords.length, types],
  )

  const tools = usePrintHighlights(sections)
  const papers = useMemo(() => {
    // Keep the original choices (including marked B definitions) when changing order.
    const ordered = printSeed === requestedSeed ? sections
      : reorderPrintSections(sections, orderWordsForPrint(filteredWords, printSeed))
    return buildPrintPapers(title, ordered, count, printSeed)
  }, [title, sections, count, printSeed, requestedSeed, filteredWords])
  const questionCount = sections.reduce((n, s) => n + s.questions.length, 0)
  const hasPrintContent = questionCount > 0

  useEffect(() => {
    if (!hasPrintContent) return
    const prev = document.title
    document.title = sanitizePrintDocumentTitle(title)
    return () => {
      document.title = prev
    }
  }, [title, hasPrintContent])

  if (!stageReady) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-stone-500">
        加载词库中…
      </div>
    )
  }

  if (!hasPrintContent) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-stone-600">当前筛选下没有可打印的练习内容</p>
        <Link
          href="/english/words/practice"
          className="text-sm text-indigo-700 no-underline hover:underline"
        >
          ← 返回练习设置
        </Link>
      </div>
    )
  }

  return (
    <div className="en-print-root min-h-screen bg-stone-100">
      <div className="en-no-print border-kid-line sticky top-0 z-50 border-b bg-white">
        <div className="mx-auto flex min-h-14 max-w-[900px] flex-wrap py-2 items-center gap-2 px-3 sm:px-4">
          <Link
            href="/english/words/practice"
            className="shrink-0 text-sm text-stone-500 no-underline transition hover:text-stone-700"
          >
            ← 返回
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-center text-sm font-bold text-stone-800">
            {papers.length > 1 ? `每份 ${questionCount} 题` : `打印预览 · ${questionCount} 题`}
          </h1>
          <SavePracticePdf title={title} papers={papers} settings={tools.settings} />
          {papers.length > 1 && <SavePracticePdf title={title} papers={papers} settings={tools.settings} zip />}
          <Button
            type="button"
            onClick={() => {
              try {
                window.print()
              } catch {
                window.alert('当前浏览器无法打开打印面板，请点「保存 PDF」后从文件中打印。')
              }
            }}
            variant="solid"
            color="indigo"
            size="1"
            className="shrink-0"
          >
            {papers.length > 1 ? `打印 ${papers.length} 份` : '打印'}
          </Button>
        </div>
        <PrintToolbar tools={tools} count={count} actual={papers.length} setCount={setCount}
          shuffle={() => setPrintSeed(seed => nextPrintSeed(filteredWords, types, vocab, seed))} />
      </div>

      <div className="mx-auto max-w-[900px] px-4 py-6 print:max-w-none print:p-0">
        {papers.map(paper => (
          <div key={paper.title} className="en-print-sheet shadow-sticker-sm rounded-lg bg-white p-8 print:rounded-none print:p-0 print:shadow-none">
            <header className="en-print-doc-header">
              <h1 className="en-print-doc-title">{paper.title}</h1>
              <p className="en-print-doc-meta">姓名：____________　　日期：____________</p>
            </header>

            {paper.sections.map((section) => (
              <section key={section.type} className="en-print-section">
                <h2 className="en-print-section-title">{section.title}</h2>
                {section.questions.map((q) => (
                  <PrintQuestionBlock key={`${section.type}-${q.num}`} question={q} settings={tools.settings}
                    edit={tools.edit} illustrations={tools.illustrations} />
                ))}
              </section>
            ))}
          </div>
        ))}
      </div>

      <style>{`
        .en-print-sheet {
          color: #1c1917;
          font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        }
        .en-print-sheet + .en-print-sheet {
          margin-top: 1.5rem;
          break-before: page;
        }
        .en-print-definition {
          display: block;
          line-height: 1.65;
          overflow-wrap: anywhere;
        }
        @media screen {
          .en-print-definition:focus-visible {
            outline: 2px solid var(--indigo-8);
            outline-offset: 4px;
          }
        }
        .en-print-doc-header {
          margin-bottom: 1.25rem;
          padding-bottom: 0.75rem;
          border-bottom: 2px solid #1c1917;
          text-align: center;
        }
        .en-print-doc-title {
          margin: 0 0 0.5rem;
          font-size: 1.15rem;
          font-weight: 800;
          letter-spacing: 0.02em;
          line-height: 1.35;
        }
        .en-print-doc-meta {
          margin: 0;
          font-size: 0.875rem;
          color: #57534e;
        }
        .en-print-section {
          margin-bottom: 1.75rem;
        }
        .en-print-section-title {
          margin: 0 0 0.85rem;
          padding: 0.35rem 0.5rem;
          font-size: 0.95rem;
          font-weight: 800;
          color: #312e81;
          background: #eef2ff;
          border-radius: 0.25rem;
        }
        .en-print-question {
          page-break-inside: avoid;
          break-inside: avoid;
          margin-bottom: 1.1rem;
          padding-bottom: 0.85rem;
          border-bottom: 1px dashed #d6d3d1;
        }
        .en-print-question:last-child {
          border-bottom: none;
        }
        .en-print-question-stem {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 0.35rem 0.5rem;
          margin-bottom: 0.45rem;
        }
        .en-print-qnum {
          flex-shrink: 0;
          font-size: 0.9rem;
          font-weight: 800;
          color: #44403c;
        }
        .en-print-lesson-tag {
          flex-shrink: 0;
          margin-left: auto;
          font-size: 0.62rem;
          font-weight: 500;
          letter-spacing: 0.02em;
          color: #a8a29e;
        }
        .en-print-vocab-type {
          flex-shrink: 0;
          padding: 0.08rem 0.35rem;
          border: 1px solid currentColor;
          border-radius: 999px;
          font-size: 0.58rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          line-height: 1.35;
          text-transform: uppercase;
        }
        .en-print-vocab-type-target { color: #047857; }
        .en-print-vocab-type-context { color: #a16207; }
        .en-print-vocab-type-extension { color: #6d28d9; }
        .en-print-prompt {
          flex: 1 1 12rem;
          min-width: 0;
          font-size: 1rem;
          font-weight: 700;
          line-height: 1.45;
          color: #1c1917;
        }
        .en-print-prompt-passage {
          font-size: 0.95rem;
          font-weight: 600;
          line-height: 1.55;
        }
        .en-print-ipa {
          margin-bottom: 0.4rem;
          font-size: 0.85rem;
          font-style: italic;
          color: #78716c;
        }
        .en-print-options {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0.35rem 1rem;
        }
        .en-print-option {
          display: flex;
          align-items: flex-start;
          gap: 0.35rem;
          font-size: 0.875rem;
          line-height: 1.4;
        }
        .en-print-option-label {
          flex-shrink: 0;
          font-weight: 800;
          color: #57534e;
        }
        .en-print-option-text {
          min-width: 0;
          word-break: break-word;
        }
        .en-print-spell-row {
          display: flex;
          align-items: center;
          gap: 0.85rem 1.25rem;
        }
        .en-print-spell-def {
          flex: 1 1 58%;
          min-width: 0;
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 0.35rem 0.5rem;
        }
        .en-print-spell-prompt {
          flex: 1 1 10rem;
          min-width: 0;
          font-size: 0.95rem;
          font-weight: 600;
          line-height: 1.45;
          color: #1c1917;
        }
        .en-print-spell-grid {
          flex: 0 0 auto;
          min-width: 16.5rem;
        }
        /* Borders / ::before|after — not background-image — so lines survive
           Chrome print with「背景图形」unchecked. */
        .en-print-four-line-grid {
          display: block;
          position: relative;
          width: 100%;
          height: 2.625rem;
          box-sizing: border-box;
          border-top: 1px solid #b45309;
          border-bottom: 1px solid #b45309;
        }
        .en-print-four-line-grid::before,
        .en-print-four-line-grid::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          border-top: 1px solid #78716c;
        }
        .en-print-four-line-grid::before { top: 33.333%; }
        .en-print-four-line-grid::after { top: 66.666%; }

        @media print {
          @page { size: A4; margin: 14mm 12mm; }
          html, body {
            background: #ffffff !important;
            color: #1c1917 !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
          }
          .en-words-bg-deco,
          .en-no-print {
            display: none !important;
            visibility: hidden !important;
          }
          .en-words-print-layout,
          .en-print-root {
            background: #ffffff !important;
            color: #1c1917 !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
          }
          .en-print-sheet + .en-print-sheet { margin-top: 0; }
          .en-print-sheet {
            box-shadow: none !important;
            padding: 0 !important;
            color: #1c1917 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .en-print-doc-title,
          .en-print-prompt,
          .en-print-spell-prompt,
          .en-print-qnum,
          .en-print-option-text { color: #1c1917 !important; }
          .en-print-doc-meta,
          .en-print-option-label,
          .en-print-ipa { color: #44403c !important; }
          .en-print-section-title {
            color: #312e81 !important;
            background: #eef2ff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .en-print-lesson-tag { color: #78716c !important; }
          .en-print-vocab-type-target { color: #047857 !important; }
          .en-print-vocab-type-context { color: #92400e !important; }
          .en-print-vocab-type-extension { color: #5b21b6 !important; }
        }

        @media screen and (max-width: 640px) {
          .en-print-options { grid-template-columns: 1fr; }
          .en-print-spell-row {
            flex-direction: column;
            align-items: stretch;
          }
          .en-print-spell-grid {
            min-width: 0;
            width: 100% !important;
          }
        }
      `}</style>
    </div>
  )
}
