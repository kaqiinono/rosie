import { supabase, withAbortTimeout } from '@rosie/core'

export type StoryLookupLanguage = 'en' | 'zh'

export type StoryDefinition = { text: string; partOfSpeech?: string; pronunciation?: string }
export type StoryCardDefinition = { ipa?: string; partOfSpeech?: string; meaningEn?: string; meaningCn?: string; generated?: boolean }
export type StoryDictionaryEntry = {
  definitions: StoryDefinition[]
  pronunciation?: string
  source: string
  sourceUrl: string
}

type EnglishEntry = {
  phonetic?: string
  phonetics?: { text?: string }[]
  meanings?: { partOfSpeech?: string; definitions?: { definition?: string }[] }[]
}

type ChineseEntry = {
  h?: { p?: string; d?: { f?: string; type?: string }[] }[]
}
type VocabularyRow = {
  word: string; case_sensitive: boolean; ipa: string | null
  shared_explanation: string | null; shared_chinese_def: string | null
}

const cache = new Map<string, StoryDictionaryEntry | null>()
const cardCache = new Map<string, StoryCardDefinition>()
const recentEnrichments: number[] = []

// Match the web app's ten requests per minute. Dictionary and catalog hits
// never need to wait behind the AI queue.
async function waitForEnrichment(signal: AbortSignal) {
  while (true) {
    checkCancelled(signal)
    const now = Date.now()
    while (recentEnrichments.length && now - recentEnrichments[0] >= 60_500) recentEnrichments.shift()
    if (recentEnrichments.length < 10) {
      recentEnrichments.push(now)
      return
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', cancel)
        resolve()
      }, recentEnrichments[0] + 60_500 - now)
      function cancel() {
        clearTimeout(timer)
        reject(signal.reason)
      }
      signal.addEventListener('abort', cancel, { once: true })
    })
  }
}

function checkCancelled(signal: AbortSignal) {
  if (signal.aborted) throw signal.reason ?? new DOMException('Lookup cancelled', 'AbortError')
}

async function fetchEntry(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('字典暂时无法访问')
  return response.json()
}

async function englishEntry(term: string, signal: AbortSignal): Promise<StoryDictionaryEntry | null> {
  const data = await fetchEntry(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term)}`, signal)
  if (!Array.isArray(data)) return null
  const entries = data as EnglishEntry[]
  const definitions = entries.flatMap(({ meanings = [] }) => meanings.flatMap(({ partOfSpeech, definitions = [] }) =>
    definitions.flatMap(({ definition }) => definition ? [{ text: definition, partOfSpeech }] : []),
  )).slice(0, 4)
  if (!definitions.length) return null
  const pronunciation = entries.map((entry) => entry.phonetic ?? entry.phonetics?.find(({ text }) => text)?.text)
    .find(Boolean)
  return { definitions, pronunciation, source: 'Free Dictionary API', sourceUrl: 'https://dictionaryapi.dev/' }
}

async function chineseEntry(term: string, signal: AbortSignal): Promise<StoryDictionaryEntry | null> {
  // 萌典的华语词条以繁体字为索引。简繁归一化留在本地。
  // 单字映射由 ICU Hans-Hant 生成，参见 https://www.unicode.org/license.txt。
  const { default: characters } = await import('./story-hans-hant.json')
  const variants: Record<string, string> = characters
  const traditional = [...term].map((character) => variants[character] ?? character).join('')
  for (const candidate of new Set([traditional, term])) {
    checkCancelled(signal)
    const encoded = encodeURIComponent(candidate)
    const data = await fetchEntry(`https://www.moedict.tw/a/${encoded}.json`, signal) as ChineseEntry | null
    const definitions = data?.h?.flatMap(({ p, d = [] }) => d.flatMap(({ f, type }) => f ? [{
      text: f.replace(/[`~]/g, ''),
      partOfSpeech: type?.replace(/[`~]/g, ''),
      pronunciation: p,
    }] : [])).slice(0, 4) ?? []
    if (definitions.length) {
      return { definitions, source: '萌典 · 教育部《重編國語辭典修訂本》', sourceUrl: `https://www.moedict.tw/${encoded}` }
    }
  }
  return null
}

export async function lookupStoryWord(
  language: StoryLookupLanguage,
  term: string,
  signal: AbortSignal,
): Promise<StoryDictionaryEntry | null> {
  const key = `${language}:${term}`
  if (cache.has(key)) return cache.get(key) ?? null
  const entry = await (language === 'zh' ? chineseEntry(term, signal) : englishEntry(term, signal))
  if (cache.size === 64) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, entry)
  return entry
}

function rememberCard(term: string, entry: StoryCardDefinition) {
  if (cardCache.size >= 64) {
    const oldest = cardCache.keys().next().value
    if (oldest !== undefined) cardCache.delete(oldest)
  }
  cardCache.set(term, entry)
  return entry
}

async function catalogCard(term: string, signal: AbortSignal): Promise<StoryCardDefinition | null> {
  const { data } = await supabase.from('vocabulary_search')
    .select('word,case_sensitive,ipa,shared_explanation,shared_chinese_def')
    .ilike('word', term).limit(4).abortSignal(signal).returns<VocabularyRow[]>()
  const row = data?.find((item) => item.shared_explanation && item.shared_chinese_def && (!item.case_sensitive || item.word === term))
  if (!row) return null
  const meaning = row.shared_chinese_def?.trim()
  const partOfSpeech = meaning?.match(/^(?:(?:adj|adv|prep|pron|conj|det|interj|num|aux|phr|vt|vi|n|v)\.[ \t]*(?:[/、][ \t]*)?)+/i)?.[0].trim()
  return { ipa: row.ipa?.trim(), partOfSpeech, meaningEn: row.shared_explanation?.trim(), meaningCn: meaning?.slice(partOfSpeech?.length ?? 0).trim() }
}

export async function lookupStoryCardWord(
  language: StoryLookupLanguage, term: string, signal: AbortSignal, ownerId?: string,
): Promise<StoryCardDefinition | null> {
  if (language === 'zh') {
    const definition = (await lookupStoryWord(language, term, signal))?.definitions[0]
    return definition ? { ipa: definition.pronunciation, partOfSpeech: definition.partOfSpeech, meaningCn: definition.text } : null
  }
  if (!/^[a-z]+(?:[' -][a-z]+)*$/i.test(term)) return null
  const cached = cardCache.get(term)
  if (cached?.ipa && cached.meaningCn && cached.meaningEn) return cached

  const catalog = await withAbortTimeout(signal, 2500, (requestSignal) => catalogCard(term, requestSignal)).catch(() => null)
  checkCancelled(signal)
  if (catalog?.ipa && catalog.meaningCn && catalog.meaningEn) return rememberCard(term, catalog)

  try {
    if (term.length <= 48) await waitForEnrichment(signal)
    const { data } = await supabase.auth.getSession()
    if (ownerId && data.session?.user.id !== ownerId) return null
    const token = data.session?.access_token
    if (token && term.length <= 48) {
      const definition = await withAbortTimeout(signal, 8000, async (requestSignal) => {
        const response = await fetch('/api/word-enrich?purpose=story-dictionary', {
          method: 'POST', signal: requestSignal,
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ word: term }),
        })
        return response.ok ? response.json() : null
      })
      if (definition) {
        const { ipa, partOfSpeech, explanation, chineseDef } = definition
        if (typeof explanation === 'string' && explanation.trim() && typeof chineseDef === 'string' && chineseDef.trim()) {
          const result = {
            ipa: catalog?.ipa || (typeof ipa === 'string' ? ipa.trim() : undefined),
            partOfSpeech: catalog?.partOfSpeech || (typeof partOfSpeech === 'string' ? partOfSpeech.trim() : undefined),
            meaningEn: catalog?.meaningEn || explanation.trim(),
            meaningCn: catalog?.meaningCn || chineseDef.trim(),
            generated: !catalog?.meaningEn || !catalog.meaningCn,
          }
          if (!result.ipa) {
            const fallback = await lookupStoryWord(language, term.toLowerCase(), signal).catch(() => null)
            result.ipa = fallback?.pronunciation
          }
          return rememberCard(term, result)
        }
      }
    }
  } catch {
    checkCancelled(signal)
  }

  const fallback = await lookupStoryWord(language, term.toLowerCase(), signal).catch(() => null)
  if (!catalog && !fallback) return null
  return {
    ipa: catalog?.ipa || fallback?.pronunciation,
    partOfSpeech: catalog?.partOfSpeech || fallback?.definitions[0]?.partOfSpeech,
    meaningEn: catalog?.meaningEn || fallback?.definitions[0]?.text,
    meaningCn: catalog?.meaningCn,
  }
}
