'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import type { User } from '@supabase/supabase-js'
import { supabase, useAuth } from '@rosie/core'
import type { WordEntry } from '@rosie/core'
import { getAllStages, getWordImagePublicUrl, useWordData, wordEntriesStore } from '@rosie/english'
import { Button, IconButton, TextField } from '@rosie/ui/themes'
import { FormSelect, StickerCard } from '@rosie/ui'

type SortMode = 'score-asc' | 'score-desc' | 'word'

const imageErrors: Record<string, string> = {
  no_match: '两轮搜索都没有合格图片，请改词重搜或手动上传',
  upload_protected: '已保留手动上传的图片',
  already_matched: '已有配图，已跳过',
  image_changed: '图片已更改，请刷新后再操作',
  no_zhipu_key: '未配置智谱 API 密钥',
  no_pexels_key: '未配置 Pexels API 密钥',
  no_service_role: '未配置配图保存权限',
  glm_busy: '智谱请求受限，请稍后重试',
  glm_unavailable: '智谱服务暂不可用，请稍后重试',
  glm_invalid: '智谱返回的搜索词或评分无效，请重试',
  pexels_busy: 'Pexels 搜索次数已达上限，请稍后重试',
  pexels_unavailable: 'Pexels 搜索暂不可用',
  too_many_requests: '请求过于频繁，请稍后重试',
}

class ImageRequestError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(imageErrors[code] ?? code)
  }
}

async function authHeaders(): Promise<HeadersInit> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('未登录')
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
}

async function postWordImage(body: Record<string, unknown>) {
  const headers = await authHeaders()
  const res = await fetch('/api/word-image', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  const json = (await res.json()) as Record<string, unknown>
  if (!res.ok) throw new ImageRequestError(typeof json.error === 'string' ? json.error : `HTTP ${res.status}`, res.status)
  return json
}

function scoreColor(score: number | undefined): string {
  if (score == null) return 'bg-slate-200'
  if (score < 50) return 'bg-red-400'
  if (score < 80) return 'bg-amber-400'
  return 'bg-emerald-400'
}

function WordImageUploadButton({
  disabled,
  onUpload,
}: {
  disabled: boolean
  onUpload: (file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <Button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        variant="outline"
        color="gray"
        size="1"
      >
        上传
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        disabled={disabled}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) onUpload(file)
        }}
      />
    </>
  )
}

export default function WordImagesPage() {
  const { user } = useAuth()
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        请先登录
      </div>
    )
  }
  return <WordImagesPageInner user={user} />
}

function WordImagesPageInner({ user }: { user: User }) {
  const { vocab, isLoading } = useWordData(user)
  const stages = useMemo(() => getAllStages(vocab), [vocab])

  const [stage, setStage] = useState('5A')
  const [unit, setUnit] = useState('Unit 1')
  const [lesson, setLesson] = useState('')
  const [sort, setSort] = useState<SortMode>('score-asc')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [messageTone, setMessageTone] = useState<'ok' | 'err'>('ok')
  const [queryEdits, setQueryEdits] = useState<Record<string, string>>({})
  const [needsReview, setNeedsReview] = useState<Record<string, boolean>>({})
  /** Bust browser/CDN cache when Storage path is reused (upsert). */
  const [imageBust, setImageBust] = useState<Record<string, number>>({})
  const [preview, setPreview] = useState<{ src: string; word: string } | null>(null)
  const [batchProgress, setBatchProgress] = useState<{
    done: number
    total: number
    word: string
  } | null>(null)

  const units = useMemo(() => {
    const set = new Set(vocab.filter((w) => (stage ? w.stage === stage : true)).map((w) => w.unit))
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }, [vocab, stage])

  const lessons = useMemo(() => {
    const set = new Set(
      vocab
        .filter((w) => (!stage || w.stage === stage) && (!unit || w.unit === unit))
        .map((w) => w.lesson),
    )
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }, [vocab, stage, unit])

  const rows = useMemo(() => {
    let list = vocab.filter((w) => {
      if (stage && w.stage !== stage) return false
      if (unit && w.unit !== unit) return false
      if (lesson && w.lesson !== lesson) return false
      return true
    })
    list = [...list].sort((a, b) => {
      if (sort === 'word') return a.word.localeCompare(b.word)
      const sa = a.imageMatchScore ?? (a.imagePath ? 50 : -1)
      const sb = b.imageMatchScore ?? (b.imagePath ? 50 : -1)
      return sort === 'score-asc' ? sa - sb : sb - sa
    })
    return list
  }, [vocab, stage, unit, lesson, sort])

  const entryKey = (w: WordEntry) => `${w.stage ?? ''}::${w.unit}::${w.lesson}::${w.word}`

  const showOk = (text: string) => {
    setMessageTone('ok')
    setMessage(text)
  }
  const showErr = (text: string) => {
    setMessageTone('err')
    setMessage(text)
  }

  /** API already wrote DB — only sync local store (avoid a second client update). */
  const patchStore = (original: WordEntry, patch: Partial<WordEntry>) => {
    const key = entryKey(original)
    setNeedsReview((prev) => ({ ...prev, [key]: false }))
    setQueryEdits((prev) => ({ ...prev, [key]: patch.imageMatchQuery ?? '' }))
    wordEntriesStore.patchSessionData(user.id, (prev) =>
      prev.map((x) =>
        x.unit === original.unit &&
        x.lesson === original.lesson &&
        x.word === original.word &&
        (x.stage ?? '') === (original.stage ?? '')
          ? { ...x, ...patch }
          : x,
      ),
    )
  }

  const bustImage = (w: WordEntry) => {
    const k = entryKey(w)
    setImageBust((prev) => ({ ...prev, [k]: Date.now() }))
  }

  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreview(null)
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [preview])

  const runBatch = async () => {
    // Same skip rule as /api/word-image batch: keep uploads & existing paths.
    const targets = rows.filter((w) => !(w.imageSource === 'upload' || w.imagePath))
    if (targets.length === 0) {
      showOk('当前列表均已有配图，无需处理')
      return
    }

    setBusy(true)
    setMessage(null)
    setBatchProgress({ done: 0, total: targets.length, word: targets[0]!.word })
    showOk(`配图中：0/${targets.length}`)

    let ok = 0
    let fail = 0
    let review = 0
    let skipped = rows.length - targets.length
    try {
      for (let i = 0; i < targets.length; i++) {
        const w = targets[i]!
        setBatchProgress({ done: i, total: targets.length, word: w.word })
        showOk(`配图中：${i}/${targets.length} · ${w.word}`)
        try {
          const json = await postWordImage({
            action: 'match',
            stage: w.stage ?? '',
            unit: w.unit,
            lesson: w.lesson,
            word: w.word,
            onlyMissing: true,
          })
          patchStore(w, {
            imagePath: json.imagePath as string,
            imageMatchScore: json.imageMatchScore as number,
            imageMatchQuery: json.imageMatchQuery as string,
            imagePexelsId: json.imagePexelsId as string,
            imageSource: 'pexels',
          })
          bustImage(w)
          ok++
        } catch (error) {
          if (error instanceof ImageRequestError && error.code === 'no_match') {
            setNeedsReview((prev) => ({ ...prev, [entryKey(w)]: true }))
            review++
          } else if (error instanceof ImageRequestError && ['already_matched', 'upload_protected'].includes(error.code)) {
            skipped++
          } else if (error instanceof ImageRequestError && (error.status === 429 || error.status === 503 ||
            error.status === 401 || error.status === 403 || error.code === 'pexels_unavailable')) {
            showErr(`批量中止于 ${w.word}，已成功 ${ok}，待人工处理 ${review}。${error.message}`)
            return
          } else {
            fail++
          }
        }
        setBatchProgress({ done: i + 1, total: targets.length, word: w.word })
        showOk(`配图中：${i + 1}/${targets.length} · ${w.word}`)
      }
      const summary = `批量完成，成功 ${ok}，待人工处理 ${review}，失败 ${fail}，跳过 ${skipped}`
      if (fail) showErr(summary)
      else showOk(summary)
    } catch (e) {
      showErr(`批量失败：${(e as Error).message}`)
    } finally {
      setBatchProgress(null)
      setBusy(false)
    }
  }

  const rematch = async (w: WordEntry, query?: string) => {
    if (w.imageSource === 'upload') return
    setBusy(true)
    setMessage(null)
    try {
      const json = await postWordImage({
        action: 'match',
        stage: w.stage ?? '',
        unit: w.unit,
        lesson: w.lesson,
        word: w.word,
        query,
      })
      patchStore(w, {
        imagePath: json.imagePath as string,
        imageMatchScore: json.imageMatchScore as number,
        imageMatchQuery: json.imageMatchQuery as string,
        imagePexelsId: json.imagePexelsId as string,
        imageSource: 'pexels',
      })
      bustImage(w)
      showOk(`已更新：${w.word}`)
    } catch (e) {
      if (e instanceof ImageRequestError && e.code === 'no_match') {
        setNeedsReview((prev) => ({ ...prev, [entryKey(w)]: true }))
      }
      showErr(`${w.word} 失败：${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const clearImage = async (w: WordEntry) => {
    setBusy(true)
    setMessage(null)
    try {
      await postWordImage({
        action: 'clear',
        stage: w.stage ?? '',
        unit: w.unit,
        lesson: w.lesson,
        word: w.word,
        imagePath: w.imagePath,
      })
      patchStore(w, {
        imagePath: undefined,
        imageMatchScore: undefined,
        imageMatchQuery: undefined,
        imagePexelsId: undefined,
        imageSource: undefined,
      })
      showOk(`已清除：${w.word}`)
    } catch (e) {
      showErr(`清除失败：${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const uploadImage = async (w: WordEntry, file: File) => {
    setBusy(true)
    setMessage(null)
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const dataUrl = String(reader.result ?? '')
          const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1]! : dataUrl
          resolve(b64)
        }
        reader.onerror = () => reject(new Error('读取文件失败'))
        reader.readAsDataURL(file)
      })
      const json = await postWordImage({
        action: 'upload',
        stage: w.stage ?? '',
        unit: w.unit,
        lesson: w.lesson,
        word: w.word,
        contentType: file.type || 'image/jpeg',
        base64,
      })
      // Show feedback immediately — Storage path is stable, so bust cache or <img> stays stale.
      patchStore(w, {
        imagePath: json.imagePath as string,
        imageMatchScore: undefined,
        imageMatchQuery: undefined,
        imagePexelsId: undefined,
        imageSource: 'upload',
      })
      bustImage(w)
      showOk(`已上传：${w.word}`)
    } catch (e) {
      showErr(`上传失败：${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-kid-paper min-h-screen text-slate-800">
      <header className="border-kid-line sticky top-0 z-20 border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/admin" className="text-sm text-slate-500 hover:underline">
            ← Admin
          </Link>
          <h1 className="text-lg font-extrabold">单词配图</h1>
          <span className="text-xs text-slate-400">
            {isLoading ? '加载中…' : `${rows.length} 词`}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <FormSelect
              size="2"
              ariaLabel="词库"
              value={stage}
              onValueChange={(next) => {
                setStage(next)
                setUnit('Unit 1')
                setLesson('')
              }}
              options={(stages.includes('5A') ? stages : ['5A', ...stages]).map((s) => ({
                value: s,
                label: s,
              }))}
            />
            <FormSelect
              size="2"
              ariaLabel="单元"
              value={unit}
              onValueChange={(next) => {
                setUnit(next)
                setLesson('')
              }}
              options={units.map((u) => ({ value: u, label: u }))}
            />
            <FormSelect
              size="2"
              ariaLabel="Lesson"
              value={lesson}
              onValueChange={setLesson}
              options={[
                { value: '', label: '全部 Lesson' },
                ...lessons.map((l) => ({ value: l, label: l })),
              ]}
            />
            <FormSelect
              size="2"
              ariaLabel="排序"
              value={sort}
              onValueChange={(next) => setSort(next as SortMode)}
              options={[
                { value: 'score-asc', label: '分数 ↑（先看差的）' },
                { value: 'score-desc', label: '分数 ↓' },
                { value: 'word', label: '单词 A–Z' },
              ]}
            />
            <Button
              type="button"
              disabled={busy || !unit}
              onClick={() => void runBatch()}
              variant="solid"
              color="jade"
              size="2"
            >
              {batchProgress
                ? `配图中 ${batchProgress.done}/${batchProgress.total}`
                : busy
                  ? '处理中…'
                  : 'AI 补齐缺图'}
            </Button>
          </div>
        </div>
        {message && (
          <div
            className={`border-t px-4 py-2 text-center text-sm font-bold ${
              messageTone === 'ok'
                ? 'border-emerald-100 bg-emerald-50 text-emerald-800'
                : 'border-red-100 bg-red-50 text-red-700'
            }`}
          >
            {message}
          </div>
        )}
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((w) => {
          const k = entryKey(w)
          const uploaded = w.imageSource === 'upload'
          const q = queryEdits[k] ?? w.imageMatchQuery ?? ''
          const bust = imageBust[k]
          const base = w.imagePath ? getWordImagePublicUrl(w.imagePath) : ''
          const src = base ? (bust ? `${base}?v=${bust}` : base) : ''
          return (
            <StickerCard
              as="article"
              size="none"
              elevation="sm"
              radius="md"
              className="flex flex-col overflow-hidden"
              key={k}
            >
              <div className="relative aspect-[4/3] w-full shrink-0 bg-slate-100">
                {src ? (
                  // native-ok: 整个缩略图是预览按钮，需要铺满图片区域并保留透明底色
                  <button
                    type="button"
                    onClick={() => setPreview({ src, word: w.word })}
                    aria-label={`放大预览 ${w.word}`}
                    className="group absolute inset-0 m-0 box-border h-full w-full cursor-zoom-in p-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--focus-8)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      key={src}
                      src={src}
                      alt={w.word}
                      className="h-full w-full object-contain"
                    />
                    <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      点击放大
                    </span>
                  </button>
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                    无配图
                  </span>
                )}
                <div className="pointer-events-none absolute top-2 right-2 z-10 rounded-md bg-black/70 px-2 py-1 text-[12px] font-black text-white tabular-nums shadow">
                  {w.imageMatchScore != null ? `${w.imageMatchScore}` : '—'}
                </div>
              </div>
              <div className="h-1.5 w-full bg-slate-100">
                <div
                  className={`h-full ${scoreColor(w.imageMatchScore)}`}
                  style={{ width: `${Math.max(0, Math.min(100, w.imageMatchScore ?? 0))}%` }}
                />
              </div>
              <div className="@container flex flex-1 flex-col gap-2 p-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h2 className="text-[15px] font-black">{w.word}</h2>
                  <span className="text-[12px] font-extrabold text-slate-600 tabular-nums">
                    匹配度 {w.imageMatchScore != null ? w.imageMatchScore : '—'}
                  </span>
                  {w.vocabType && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-slate-500 uppercase">
                      {w.vocabType}
                    </span>
                  )}
                  <span className="text-[11px] text-slate-400">
                    {w.lesson}
                    {w.imageSource ? ` · ${w.imageSource}` : ''}
                  </span>
                </div>
                <p className="line-clamp-2 text-[12px] leading-relaxed text-slate-600">
                  {w.explanation}
                </p>
                {w.chineseDef && (
                  <p className="line-clamp-1 text-[12px] text-slate-400">{w.chineseDef}</p>
                )}
                {uploaded ? (
                  <p className="text-xs font-bold text-emerald-800">手动上传，AI 配图会跳过。清除后可重新配图。</p>
                ) : needsReview[k] && (
                  <p className="text-xs font-bold text-amber-800">待人工处理，未找到合格图片。请改词重搜或上传。</p>
                )}
                <label className="block text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                  搜索词
                  <TextField.Root
                    disabled={busy || uploaded}
                    value={q}
                    onChange={(e) => setQueryEdits((prev) => ({ ...prev, [k]: e.target.value }))}
                    placeholder="改词后点重搜"
                    size="2"
                    className="mt-1 w-full"
                  />
                </label>
                <div className="mt-auto grid grid-cols-2 gap-1.5 pt-1 @min-[17.5rem]:grid-cols-4">
                  <Button
                    type="button"
                    disabled={busy || uploaded}
                    onClick={() => void rematch(w)}
                    variant="outline"
                    color="gray"
                    size="1"
                  >
                    {w.imagePath ? '换一张' : 'AI 配图'}
                  </Button>
                  <Button
                    type="button"
                    disabled={busy || uploaded || !q.trim()}
                    onClick={() => void rematch(w, q.trim())}
                    variant="soft"
                    color="indigo"
                    size="1"
                  >
                    改词重搜
                  </Button>
                  <WordImageUploadButton
                    disabled={busy}
                    onUpload={(file) => void uploadImage(w, file)}
                  />
                  <Button
                    type="button"
                    disabled={busy || !w.imagePath}
                    onClick={() => void clearImage(w)}
                    variant="outline"
                    color="red"
                    size="1"
                  >
                    清除
                  </Button>
                </div>
              </div>
            </StickerCard>
          )
        })}
      </main>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${preview.word} 配图预览`}
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-[9999] flex cursor-zoom-out items-center justify-center bg-black/85 p-4"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.src}
            alt={preview.word}
            onClick={(e) => e.stopPropagation()}
            className="shadow-sticker-lg max-h-[92vh] max-w-[96vw] cursor-default rounded-lg bg-white object-contain"
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-4 right-4 flex items-center gap-2"
          >
            <span className="shadow-sticker rounded-full bg-white px-3 py-2 text-sm font-bold text-slate-700">
              {preview.word}
            </span>
            <IconButton
              type="button"
              onClick={() => setPreview(null)}
              aria-label="关闭"
              variant="outline"
              color="gray"
              size="3"
              className="w-10"
            >
              ×
            </IconButton>
          </div>
        </div>
      )}
    </div>
  )
}
